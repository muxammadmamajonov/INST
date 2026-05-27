"""Payme (Paycom) merchant integration.

Payme uses a single JSON-RPC 2.0 webhook endpoint that the merchant exposes.
Payme calls us; we don't call them.

Auth: `Authorization: Basic base64(Paycom:<MERCHANT_KEY>)`. Reject anything
else with JSON-RPC error -32504 (authentication).

Methods we implement (per Payme spec):
    CheckPerformTransaction  — pre-check the order (amount + account)
    CreateTransaction        — record an in-progress txn
    PerformTransaction       — finalize, credit the platform
    CancelTransaction        — refund / cancel
    CheckTransaction         — read txn state
    GetStatement             — list transactions over a time range

Spec: https://developer.help.paycom.uz/

CRITICAL SECURITY:
  - secrets.compare_digest for auth comparison (constant-time)
  - replay-safe via UNIQUE(provider, provider_txn_id)
  - amounts are in TIYIN (UZS × 100) — convert carefully
"""
from __future__ import annotations

import base64
import secrets
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings as core_settings
from app.core.logging import get_logger
from app.models.platform import PlatformPayment, Tenant
from app.models.provider_txn import ProviderTransaction
from app.services import billing_service, settings_service

log = get_logger("payme")

# JSON-RPC error codes (Payme-specific)
E_AUTH = -32504
E_METHOD = -32601
E_PARAMS = -32602
E_ORDER_NOT_FOUND = -31050
E_AMOUNT_WRONG = -31001
E_TXN_NOT_FOUND = -31003
E_TXN_CANT_PERFORM = -31008
E_FORBIDDEN = -31099


def _err(code: int, message: str, data: Any = None) -> dict:
    """Format a JSON-RPC error response per Payme spec."""
    out: dict[str, Any] = {"code": code, "message": message}
    if data is not None:
        out["data"] = data
    return out


def _ok(result: dict, *, request_id: Any = None) -> dict:
    return {"jsonrpc": "2.0", "id": request_id, "result": result}


def _bad(error: dict, *, request_id: Any = None) -> dict:
    return {"jsonrpc": "2.0", "id": request_id, "error": error}


def verify_auth_header(header: str | None, merchant_key: str) -> bool:
    """Constant-time comparison of the Basic-auth password."""
    if not header or not header.startswith("Basic "):
        return False
    try:
        raw = base64.b64decode(header[6:]).decode("utf-8", errors="ignore")
    except Exception:
        return False
    if ":" not in raw:
        return False
    user, password = raw.split(":", 1)
    if user != "Paycom":
        return False
    return secrets.compare_digest(password, merchant_key or "")


async def _merchant_key(session: AsyncSession) -> str:
    """Read the merchant key from platform_settings (set via admin panel)."""
    return await settings_service.get_setting(session, "payme_merchant_key", "") or ""


# ── method handlers ──────────────────────────────────────────────────────
async def handle(session: AsyncSession, body: dict, auth_header: str | None) -> dict:
    """Top-level webhook dispatcher.

    `body` is the parsed JSON-RPC request. Returns the JSON-RPC response dict.
    Auth is checked here so individual handlers don't have to.
    """
    request_id = body.get("id")
    method = body.get("method")
    params = body.get("params") or {}

    merchant_key = await _merchant_key(session)
    if not merchant_key:
        log.error("payme webhook arrived but merchant key is not set in platform settings")
        return _bad(_err(E_AUTH, "Auth not configured"), request_id=request_id)
    if not verify_auth_header(auth_header, merchant_key):
        log.warning("payme auth failed: header=%r", auth_header)
        return _bad(_err(E_AUTH, "Authentication required"), request_id=request_id)

    if method == "CheckPerformTransaction":
        return await _check_perform(session, params, request_id)
    if method == "CreateTransaction":
        return await _create(session, params, request_id)
    if method == "PerformTransaction":
        return await _perform(session, params, request_id)
    if method == "CancelTransaction":
        return await _cancel(session, params, request_id)
    if method == "CheckTransaction":
        return await _check(session, params, request_id)
    if method == "GetStatement":
        return await _statement(session, params, request_id)
    return _bad(_err(E_METHOD, f"Unknown method: {method}"), request_id=request_id)


async def _resolve_tenant(session: AsyncSession, account: dict) -> Tenant | None:
    """Map Payme's `account` object → tenant.

    Configuration in the Payme cabinet should set the account field to
    something like `tenant_id`. We accept either a UUID string or a numeric
    bot owner telegram id (less safe — UUID preferred).
    """
    tid = account.get("tenant_id") if account else None
    if not tid:
        return None
    import uuid as _uuid
    try:
        return await session.get(Tenant, _uuid.UUID(str(tid)))
    except (ValueError, AttributeError):
        return None


async def _check_perform(session: AsyncSession, params: dict, request_id) -> dict:
    """Validate that a payment is acceptable BEFORE creating a txn."""
    amount = params.get("amount")
    account = params.get("account") or {}
    if not isinstance(amount, int) or amount <= 0:
        return _bad(_err(E_AMOUNT_WRONG, "Invalid amount"), request_id=request_id)
    tenant = await _resolve_tenant(session, account)
    if not tenant:
        return _bad(_err(E_ORDER_NOT_FOUND, "Order not found",
                         {"uz": "Buyurtma topilmadi", "ru": "Заказ не найден", "en": "Not found"}),
                    request_id=request_id)
    return _ok({"allow": True}, request_id=request_id)


async def _create(session: AsyncSession, params: dict, request_id) -> dict:
    """Open a transaction. Idempotent: same Payme id → return the existing row."""
    pid = params.get("id")
    time_ms = params.get("time")
    amount = params.get("amount")
    account = params.get("account") or {}
    if not all([pid, time_ms, isinstance(amount, int)]):
        return _bad(_err(E_PARAMS, "Bad params"), request_id=request_id)
    tenant = await _resolve_tenant(session, account)
    if not tenant:
        return _bad(_err(E_ORDER_NOT_FOUND, "Order not found"), request_id=request_id)

    existing = await session.scalar(
        select(ProviderTransaction).where(
            ProviderTransaction.provider == "payme",
            ProviderTransaction.provider_txn_id == str(pid),
        )
    )
    if existing:
        return _ok({
            "create_time": int(existing.created_at.timestamp() * 1000),
            "transaction": str(existing.id),
            "state": _state_int(existing.state),
        }, request_id=request_id)

    row = ProviderTransaction(
        provider="payme",
        provider_txn_id=str(pid),
        amount=Decimal(amount) / Decimal(100),   # Payme amounts are tiyin
        currency="UZS",
        state="created",
        kind="subscription",
        tenant_id=tenant.id,
        signature_verified=True,
        raw_request=params,
    )
    session.add(row)
    await session.flush()
    return _ok({
        "create_time": int(row.created_at.timestamp() * 1000),
        "transaction": str(row.id),
        "state": 1,
    }, request_id=request_id)


async def _perform(session: AsyncSession, params: dict, request_id) -> dict:
    """Finalize: credit the tenant balance."""
    pid = params.get("id")
    row = await session.scalar(
        select(ProviderTransaction).where(
            ProviderTransaction.provider == "payme",
            ProviderTransaction.provider_txn_id == str(pid),
        )
    )
    if not row:
        return _bad(_err(E_TXN_NOT_FOUND, "Transaction not found"), request_id=request_id)
    if row.state == "paid":
        return _ok({
            "perform_time": int((row.performed_at or row.created_at).timestamp() * 1000),
            "transaction": str(row.id),
            "state": 2,
        }, request_id=request_id)
    if row.state != "created":
        return _bad(_err(E_TXN_CANT_PERFORM, "Cannot perform"), request_id=request_id)

    # Credit the tenant's balance (idempotent via state check above).
    tenant = await session.get(Tenant, row.tenant_id) if row.tenant_id else None
    if not tenant:
        return _bad(_err(E_ORDER_NOT_FOUND, "Order not found"), request_id=request_id)
    from app.core.enums import ActorType, BillingTxnType
    await billing_service.record_transaction(
        session, tenant, txn_type=BillingTxnType.TOPUP, amount=Decimal(row.amount),
        plan_id=tenant.plan_id, actor_type=ActorType.SYSTEM,
        note=f"Payme transaction {row.provider_txn_id}",
    )
    row.state = "paid"
    row.performed_at = datetime.now(tz=timezone.utc)
    await session.flush()
    return _ok({
        "perform_time": int(row.performed_at.timestamp() * 1000),
        "transaction": str(row.id),
        "state": 2,
    }, request_id=request_id)


async def _cancel(session: AsyncSession, params: dict, request_id) -> dict:
    """Cancel/refund a transaction. Reverses the credit if already paid."""
    pid = params.get("id")
    row = await session.scalar(
        select(ProviderTransaction).where(
            ProviderTransaction.provider == "payme",
            ProviderTransaction.provider_txn_id == str(pid),
        )
    )
    if not row:
        return _bad(_err(E_TXN_NOT_FOUND, "Transaction not found"), request_id=request_id)
    if row.state in ("cancelled", "cancelled_after_pay"):
        return _ok({
            "cancel_time": int((row.cancelled_at or row.created_at).timestamp() * 1000),
            "transaction": str(row.id),
            "state": _state_int(row.state),
        }, request_id=request_id)
    was_paid = row.state == "paid"
    if was_paid and row.tenant_id:
        tenant = await session.get(Tenant, row.tenant_id)
        if tenant:
            from app.core.enums import ActorType
            await billing_service.record_transaction(
                session, tenant, txn_type=BillingTxnType.REFUND, amount=-Decimal(row.amount),
                plan_id=tenant.plan_id, actor_type=ActorType.SYSTEM,
                note=f"Payme cancel {row.provider_txn_id}",
            )
    row.state = "cancelled_after_pay" if was_paid else "cancelled"
    row.cancelled_at = datetime.now(tz=timezone.utc)
    await session.flush()
    return _ok({
        "cancel_time": int(row.cancelled_at.timestamp() * 1000),
        "transaction": str(row.id),
        "state": _state_int(row.state),
    }, request_id=request_id)


async def _check(session: AsyncSession, params: dict, request_id) -> dict:
    pid = params.get("id")
    row = await session.scalar(
        select(ProviderTransaction).where(
            ProviderTransaction.provider == "payme",
            ProviderTransaction.provider_txn_id == str(pid),
        )
    )
    if not row:
        return _bad(_err(E_TXN_NOT_FOUND, "Transaction not found"), request_id=request_id)
    return _ok({
        "create_time": int(row.created_at.timestamp() * 1000),
        "perform_time": int(row.performed_at.timestamp() * 1000) if row.performed_at else 0,
        "cancel_time": int(row.cancelled_at.timestamp() * 1000) if row.cancelled_at else 0,
        "transaction": str(row.id),
        "state": _state_int(row.state),
        "reason": None,
    }, request_id=request_id)


async def _statement(session: AsyncSession, params: dict, request_id) -> dict:
    """Return all txns in [from, to] (epoch ms). Used for reconciliation."""
    frm = int(params.get("from") or 0) / 1000
    to = int(params.get("to") or 0) / 1000
    rows = (await session.execute(
        select(ProviderTransaction).where(
            ProviderTransaction.provider == "payme",
            ProviderTransaction.created_at >= datetime.fromtimestamp(frm, tz=timezone.utc),
            ProviderTransaction.created_at <= datetime.fromtimestamp(to, tz=timezone.utc),
        )
    )).scalars().all()
    out = []
    for r in rows:
        out.append({
            "id": r.provider_txn_id,
            "time": int(r.created_at.timestamp() * 1000),
            "amount": int(r.amount * 100),
            "account": {"tenant_id": str(r.tenant_id) if r.tenant_id else None},
            "create_time": int(r.created_at.timestamp() * 1000),
            "perform_time": int(r.performed_at.timestamp() * 1000) if r.performed_at else 0,
            "cancel_time": int(r.cancelled_at.timestamp() * 1000) if r.cancelled_at else 0,
            "transaction": str(r.id),
            "state": _state_int(r.state),
            "reason": None,
        })
    return _ok({"transactions": out}, request_id=request_id)


_STATE_MAP = {"created": 1, "paid": 2, "cancelled": -1, "cancelled_after_pay": -2}


def _state_int(s: str) -> int:
    return _STATE_MAP.get(s, 1)


async def checkout_url(session: AsyncSession, tenant_id, amount_uzs: Decimal) -> str | None:
    """Build a Payme checkout URL (https://checkout.paycom.uz/<base64>)."""
    import base64 as _b64
    merchant_id = await settings_service.get_setting(session, "payme_merchant_id", "")
    if not merchant_id:
        return None
    tiyin = int(amount_uzs * 100)
    params = f"m={merchant_id};ac.tenant_id={tenant_id};a={tiyin};l=uz"
    return f"https://checkout.paycom.uz/{_b64.b64encode(params.encode()).decode()}"
