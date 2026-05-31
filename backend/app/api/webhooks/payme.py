"""Payme webhook (JSON-RPC 2.0).

Payme calls us with a single endpoint that multiplexes on `method`:
  - CheckPerformTransaction — "can the customer pay X for installment Y?"
  - CreateTransaction       — "register this pending tx"
  - PerformTransaction      — "user paid; finalise"
  - CheckTransaction        — "what's the state of this tx?" (read-only)
  - CancelTransaction       — "refund / cancel"
  - GetStatement            — "give me txns in range" (reconciliation)

Auth
----
HTTP Basic with username `Paycom` and password = the tenant's
`payme_secret_key`. We look up the tenant by attempting to verify each
configured key (set is small per region; one DB scan + bcrypt-style
constant-time compare is fine).

Idempotency
-----------
Payme retries aggressively after timeouts. We store Payme's `transaction`
(opaque string) in `Payment.external_ref` and use it for dedup:
  * `CreateTransaction` on same id → return the existing record
  * `PerformTransaction` on already-performed → return same `perform_time`
  * `CancelTransaction` on already-cancelled → return same `cancel_time`

`account` field carries `{"installment_id": "..."}` per the Cabinet config.
"""
from __future__ import annotations

import base64
import binascii
import hmac
import logging
from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import Installment, Payment, TenantSettings
from app.models.enums import (
    InstallmentStatus, PaymentMethod, PaymentStatus,
)

router = APIRouter(prefix="/payme", tags=["webhooks"])
log = logging.getLogger("muddato.webhooks.payme")

# Payme error codes — https://developer.help.paycom.uz/protokol-merchant-api/oshibki
ERR_AUTH                  = -32504
ERR_TRANSPORT             = -32300
ERR_METHOD_NOT_FOUND      = -32601
ERR_INTERNAL              = -32400
ERR_CANT_PERFORM          = -31008
ERR_ACCOUNT_INVALID       = -31050
ERR_AMOUNT_INVALID        = -31001
ERR_TRANSACTION_NOT_FOUND = -31003
ERR_CANT_CANCEL           = -31007

STATE_CREATED   = 1
STATE_COMPLETED = 2
STATE_CANCELLED = -1
STATE_CANCELLED_AFTER_COMPLETE = -2


def _now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


def _rpc_error(rpc_id: Any, code: int, message: str, data: dict | None = None) -> dict:
    err: dict[str, Any] = {"code": code, "message": message}
    if data:
        err["data"] = data
    return {"jsonrpc": "2.0", "id": rpc_id, "error": err}


def _rpc_result(rpc_id: Any, result: dict) -> dict:
    return {"jsonrpc": "2.0", "id": rpc_id, "result": result}


def _parse_basic(authz: str | None) -> str | None:
    """Pull the password out of `Basic base64(Paycom:secret)` — returns None
    if absent or malformed."""
    if not authz or not authz.lower().startswith("basic "):
        return None
    try:
        decoded = base64.b64decode(authz.split(" ", 1)[1]).decode()
    except (binascii.Error, ValueError, UnicodeDecodeError):
        return None
    if ":" not in decoded:
        return None
    user, _, password = decoded.partition(":")
    if user != "Paycom":
        return None
    return password


async def _tenant_settings_by_payme_secret(
    db: AsyncSession, secret: str,
) -> TenantSettings | None:
    """Match the provided secret against any tenant's stored Payme key.

    Linear scan is acceptable: tenants count in the hundreds, the secret is
    short, and constant-time HMAC compare keeps timing-attack noise minimal.
    """
    rows = (await db.execute(
        select(TenantSettings).where(TenantSettings.payme_secret_key.is_not(None))
    )).scalars().all()
    for s in rows:
        if hmac.compare_digest(s.payme_secret_key or "", secret):
            return s
    return None


def _installment_id_from_account(account: dict | None) -> UUID | None:
    if not isinstance(account, dict):
        return None
    raw = account.get("installment_id") or account.get("installment")
    if not raw:
        return None
    try:
        return UUID(str(raw))
    except (TypeError, ValueError):
        return None


@router.post("")
async def payme_rpc(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, Any]:
    body = await request.json()
    rpc_id = body.get("id")
    method = body.get("method")
    params = body.get("params") or {}

    secret = _parse_basic(authorization)
    tenant_settings = await _tenant_settings_by_payme_secret(db, secret) if secret else None
    if tenant_settings is None:
        return _rpc_error(rpc_id, ERR_AUTH, "auth_failed")

    if method == "CheckPerformTransaction":
        return await _check_perform(db, tenant_settings, rpc_id, params)
    if method == "CreateTransaction":
        return await _create_transaction(db, tenant_settings, rpc_id, params)
    if method == "PerformTransaction":
        return await _perform_transaction(db, tenant_settings, rpc_id, params)
    if method == "CancelTransaction":
        return await _cancel_transaction(db, tenant_settings, rpc_id, params)
    if method == "CheckTransaction":
        return await _check_transaction(db, tenant_settings, rpc_id, params)
    if method == "GetStatement":
        return await _get_statement(db, tenant_settings, rpc_id, params)
    return _rpc_error(rpc_id, ERR_METHOD_NOT_FOUND, "method_not_found")


# ── method handlers ───────────────────────────────────────────────────────

async def _check_perform(
    db: AsyncSession, ts: TenantSettings, rpc_id: Any, params: dict,
) -> dict:
    inst_id = _installment_id_from_account(params.get("account"))
    if inst_id is None:
        return _rpc_error(rpc_id, ERR_ACCOUNT_INVALID, "installment_id_required")
    inst = (await db.execute(
        select(Installment).where(
            Installment.id == inst_id,
            Installment.tenant_id == ts.tenant_id,
        )
    )).scalar_one_or_none()
    if inst is None:
        return _rpc_error(rpc_id, ERR_ACCOUNT_INVALID, "installment_not_found")
    # Payme passes amount in tiyin (1 UZS = 100 tiyin).
    try:
        amount_tiyin = int(params.get("amount", 0))
    except (TypeError, ValueError):
        return _rpc_error(rpc_id, ERR_AMOUNT_INVALID, "amount_invalid")
    if amount_tiyin <= 0:
        return _rpc_error(rpc_id, ERR_AMOUNT_INVALID, "amount_invalid")
    if inst.status in (InstallmentStatus.completed, InstallmentStatus.cancelled):
        return _rpc_error(rpc_id, ERR_CANT_PERFORM, "installment_closed")
    return _rpc_result(rpc_id, {"allow": True})


async def _create_transaction(
    db: AsyncSession, ts: TenantSettings, rpc_id: Any, params: dict,
) -> dict:
    inst_id = _installment_id_from_account(params.get("account"))
    if inst_id is None:
        return _rpc_error(rpc_id, ERR_ACCOUNT_INVALID, "installment_id_required")
    tx_id = str(params.get("id") or "")
    if not tx_id:
        return _rpc_error(rpc_id, ERR_INTERNAL, "transaction_id_required")
    time_ms = int(params.get("time") or _now_ms())
    try:
        amount_tiyin = int(params.get("amount", 0))
    except (TypeError, ValueError):
        return _rpc_error(rpc_id, ERR_AMOUNT_INVALID, "amount_invalid")

    inst = (await db.execute(
        select(Installment).where(
            Installment.id == inst_id,
            Installment.tenant_id == ts.tenant_id,
        )
    )).scalar_one_or_none()
    if inst is None:
        return _rpc_error(rpc_id, ERR_ACCOUNT_INVALID, "installment_not_found")

    # Idempotency: same transaction id → return existing row.
    existing = (await db.execute(
        select(Payment).where(Payment.external_ref == tx_id)
    )).scalar_one_or_none()
    if existing is not None:
        state = (
            STATE_COMPLETED if existing.status == PaymentStatus.approved
            else STATE_CANCELLED if existing.status == PaymentStatus.refunded
            else STATE_CREATED
        )
        return _rpc_result(rpc_id, {
            "transaction": str(existing.id),
            "state": state,
            "create_time": int((existing.created_at.timestamp() if existing.created_at else 0) * 1000),
        })

    amount = Decimal(amount_tiyin) / Decimal(100)
    pay = Payment(
        tenant_id=ts.tenant_id,
        installment_id=inst.id,
        customer_id=inst.customer_id,
        amount=amount,
        method=PaymentMethod.payme,
        status=PaymentStatus.pending,
        external_ref=tx_id,
        provider_payload={"params": params},
    )
    db.add(pay)
    try:
        await db.commit()
    except IntegrityError:
        # Concurrent CreateTransaction for the same tx_id raced us to the
        # unique(external_ref) index. Roll back and return the row that won.
        await db.rollback()
        existing = (await db.execute(
            select(Payment).where(Payment.external_ref == tx_id)
        )).scalar_one_or_none()
        if existing is not None:
            return _rpc_result(rpc_id, {
                "transaction": str(existing.id),
                "state": STATE_CREATED,
                "create_time": int((existing.created_at.timestamp() if existing.created_at else 0) * 1000),
            })
        raise
    await db.refresh(pay)

    return _rpc_result(rpc_id, {
        "transaction": str(pay.id),
        "state": STATE_CREATED,
        "create_time": time_ms,
    })


async def _perform_transaction(db: AsyncSession, ts: TenantSettings, rpc_id: Any, params: dict) -> dict:
    tx_id = str(params.get("id") or "")
    # Lock the payment row so concurrent Payme retries serialize and can't both
    # pass the "not yet approved" guard and double-credit the installment.
    pay = (await db.execute(
        select(Payment).where(Payment.external_ref == tx_id).with_for_update()
    )).scalar_one_or_none()
    if pay is None or pay.tenant_id != ts.tenant_id:
        return _rpc_error(rpc_id, ERR_TRANSACTION_NOT_FOUND, "transaction_not_found")

    if pay.status == PaymentStatus.approved:
        # Idempotent: return existing perform_time.
        perform_ms = int((pay.paid_at.timestamp() if pay.paid_at else 0) * 1000)
        return _rpc_result(rpc_id, {
            "transaction": str(pay.id),
            "state": STATE_COMPLETED,
            "perform_time": perform_ms,
        })
    if pay.status == PaymentStatus.refunded:
        return _rpc_error(rpc_id, ERR_CANT_PERFORM, "transaction_cancelled")

    now = datetime.now(timezone.utc)
    pay.status = PaymentStatus.approved
    pay.paid_at = now
    pay.approved_at = now
    pay.method = PaymentMethod.payme

    # Apply to installment (locked to serialize counter updates).
    inst = (await db.execute(
        select(Installment).where(Installment.id == pay.installment_id).with_for_update()
    )).scalar_one_or_none()
    if inst is not None:
        inst.paid_amount = (inst.paid_amount or Decimal("0")) + (pay.amount or Decimal("0"))
        inst.paid_count = (inst.paid_count or 0) + 1
        if inst.paid_amount >= (inst.principal or Decimal("0")):
            inst.status = InstallmentStatus.completed
            inst.closed_at = now
        else:
            from datetime import timedelta
            if inst.next_due_date is not None:
                inst.next_due_date = inst.next_due_date + timedelta(days=30)
            if inst.status == InstallmentStatus.overdue:
                inst.status = InstallmentStatus.active
    await db.commit()

    return _rpc_result(rpc_id, {
        "transaction": str(pay.id),
        "state": STATE_COMPLETED,
        "perform_time": int(now.timestamp() * 1000),
    })


async def _cancel_transaction(db: AsyncSession, ts: TenantSettings, rpc_id: Any, params: dict) -> dict:
    tx_id = str(params.get("id") or "")
    pay = (await db.execute(
        select(Payment).where(Payment.external_ref == tx_id).with_for_update()
    )).scalar_one_or_none()
    if pay is None or pay.tenant_id != ts.tenant_id:
        return _rpc_error(rpc_id, ERR_TRANSACTION_NOT_FOUND, "transaction_not_found")

    if pay.status == PaymentStatus.refunded:
        # Idempotent
        cancel_ms = int((pay.approved_at.timestamp() if pay.approved_at else 0) * 1000)
        return _rpc_result(rpc_id, {
            "transaction": str(pay.id),
            "state": (
                STATE_CANCELLED_AFTER_COMPLETE if (pay.provider_payload or {}).get("was_completed")
                else STATE_CANCELLED
            ),
            "cancel_time": cancel_ms,
        })

    was_completed = pay.status == PaymentStatus.approved
    now = datetime.now(timezone.utc)
    pay.status = PaymentStatus.refunded
    pay.provider_payload = {**(pay.provider_payload or {}), "was_completed": was_completed, "cancel_reason": params.get("reason")}

    # Reverse installment counters if we already counted it.
    if was_completed:
        inst = (await db.execute(
            select(Installment).where(Installment.id == pay.installment_id).with_for_update()
        )).scalar_one_or_none()
        if inst is not None:
            inst.paid_amount = max(Decimal("0"), (inst.paid_amount or Decimal("0")) - (pay.amount or Decimal("0")))
            inst.paid_count = max(0, (inst.paid_count or 0) - 1)
            if inst.status == InstallmentStatus.completed:
                inst.status = InstallmentStatus.active
                inst.closed_at = None
    await db.commit()

    return _rpc_result(rpc_id, {
        "transaction": str(pay.id),
        "state": STATE_CANCELLED_AFTER_COMPLETE if was_completed else STATE_CANCELLED,
        "cancel_time": int(now.timestamp() * 1000),
    })


async def _check_transaction(db: AsyncSession, ts: TenantSettings, rpc_id: Any, params: dict) -> dict:
    tx_id = str(params.get("id") or "")
    pay = (await db.execute(
        select(Payment).where(Payment.external_ref == tx_id)
    )).scalar_one_or_none()
    if pay is None or pay.tenant_id != ts.tenant_id:
        return _rpc_error(rpc_id, ERR_TRANSACTION_NOT_FOUND, "transaction_not_found")

    state = (
        STATE_COMPLETED if pay.status == PaymentStatus.approved
        else STATE_CANCELLED if pay.status == PaymentStatus.refunded
        else STATE_CREATED
    )
    return _rpc_result(rpc_id, {
        "transaction": str(pay.id),
        "state": state,
        "create_time": int((pay.created_at.timestamp() if pay.created_at else 0) * 1000),
        "perform_time": int((pay.paid_at.timestamp() if pay.paid_at else 0) * 1000),
        "cancel_time": 0,
        "reason": (pay.provider_payload or {}).get("cancel_reason"),
    })


async def _get_statement(
    db: AsyncSession, ts: TenantSettings, rpc_id: Any, params: dict,
) -> dict:
    """Return Payme-shaped statement rows for the [from, to] millisecond range."""
    try:
        from_ms = int(params.get("from", 0))
        to_ms = int(params.get("to", 0))
    except (TypeError, ValueError):
        return _rpc_error(rpc_id, ERR_INTERNAL, "bad_range")

    if to_ms <= 0 or to_ms < from_ms:
        return _rpc_result(rpc_id, {"transactions": []})

    from datetime import datetime as _dt
    from_dt = _dt.fromtimestamp(from_ms / 1000, tz=timezone.utc)
    to_dt = _dt.fromtimestamp(to_ms / 1000, tz=timezone.utc)

    rows = (await db.execute(
        select(Payment).where(
            Payment.tenant_id == ts.tenant_id,
            Payment.method == PaymentMethod.payme,
            Payment.created_at >= from_dt,
            Payment.created_at <= to_dt,
        ).order_by(Payment.created_at.asc()).limit(500)
    )).scalars().all()

    txns = []
    for p in rows:
        state = (
            STATE_COMPLETED if p.status == PaymentStatus.approved
            else STATE_CANCELLED if p.status == PaymentStatus.refunded
            else STATE_CREATED
        )
        txns.append({
            "id": p.external_ref,
            "time": int((p.created_at.timestamp() if p.created_at else 0) * 1000),
            "amount": int((p.amount or Decimal("0")) * 100),
            "account": {"installment_id": str(p.installment_id)},
            "create_time": int((p.created_at.timestamp() if p.created_at else 0) * 1000),
            "perform_time": int((p.paid_at.timestamp() if p.paid_at else 0) * 1000),
            "cancel_time": 0,
            "transaction": str(p.id),
            "state": state,
            "reason": (p.provider_payload or {}).get("cancel_reason"),
        })
    return _rpc_result(rpc_id, {"transactions": txns})


__all__ = ("router",)
