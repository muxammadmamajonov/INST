"""Click.uz merchant integration.

Click sends two POST callbacks per payment:
  1. action=0 (PREPARE)  — pre-check; we return merchant_prepare_id
  2. action=1 (COMPLETE) — finalize; we credit the tenant balance

Signature: SHA-1 over a concatenation of fields with the secret key inline.

For PREPARE the sign_string is:
    click_trans_id + service_id + secret_key + merchant_trans_id
    + amount + action + sign_time
For COMPLETE the sign_string is:
    click_trans_id + service_id + secret_key + merchant_trans_id
    + merchant_prepare_id + amount + action + sign_time

We use hmac.compare_digest for the comparison so signature checks are
constant-time. Reject anything that doesn't match with error code -1.

Spec: https://docs.click.uz/click-api/
"""
from __future__ import annotations

import hashlib
import hmac
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.models.platform import Tenant
from app.models.provider_txn import ProviderTransaction
from app.services import billing_service, settings_service

log = get_logger("click")

# Click error codes (subset)
OK = 0
E_SIGN = -1
E_AMOUNT = -2
E_ACTION = -3
E_TXN_CANCELLED = -9
E_ORDER_NOT_FOUND = -5
E_TXN_NOT_FOUND = -6
E_TXN_EXISTS = -4
E_USER_NOT_FOUND = -7


def _compute_sign(*parts: str) -> str:
    s = "".join(str(p) for p in parts)
    return hashlib.md5(s.encode("utf-8")).hexdigest()


def _verify(provided: str, expected: str) -> bool:
    return bool(provided) and bool(expected) and hmac.compare_digest(provided.lower(), expected.lower())


async def _settings(session: AsyncSession) -> dict:
    """Read click credentials from platform_settings."""
    return {
        "service_id":  await settings_service.get_setting(session, "click_service_id", ""),
        "merchant_id": await settings_service.get_setting(session, "click_merchant_id", ""),
        "secret_key":  await settings_service.get_setting(session, "click_secret_key", ""),
    }


async def checkout_url(session: AsyncSession, tenant_id, amount_uzs) -> str | None:
    """Build a Click checkout URL (https://my.click.uz/services/pay/...).

    Format per Click docs:
      https://my.click.uz/services/pay?service_id=…&merchant_id=…&amount=…
        &transaction_param=<tenant_id>&return_url=<return_url>
    """
    cfg = await _settings(session)
    if not cfg["service_id"] or not cfg["merchant_id"]:
        return None
    return (
        "https://my.click.uz/services/pay"
        f"?service_id={cfg['service_id']}"
        f"&merchant_id={cfg['merchant_id']}"
        f"&amount={amount_uzs}"
        f"&transaction_param={tenant_id}"
    )


def _err(code: int, note: str) -> dict:
    return {"error": code, "error_note": note}


async def handle(session: AsyncSession, body: dict) -> dict:
    """Top-level dispatcher for Click PREPARE/COMPLETE webhooks.

    `body` is the form-decoded POST body (Click uses form-urlencoded).
    """
    cfg = await _settings(session)
    if not cfg["secret_key"]:
        return _err(E_SIGN, "Provider not configured")

    action = str(body.get("action", "")).strip()
    if action not in ("0", "1"):
        return _err(E_ACTION, "Action not found")

    if action == "0":
        return await _prepare(session, body, cfg)
    return await _complete(session, body, cfg)


async def _prepare(session: AsyncSession, body: dict, cfg: dict) -> dict:
    click_trans_id   = str(body.get("click_trans_id", ""))
    service_id       = str(body.get("service_id", ""))
    merchant_trans_id = str(body.get("merchant_trans_id", ""))  # = our tenant_id
    amount           = body.get("amount", "")
    action           = str(body.get("action", ""))
    sign_time        = str(body.get("sign_time", ""))
    sign_string      = str(body.get("sign_string", "")).lower()

    if service_id != cfg["service_id"]:
        return _err(E_SIGN, "Invalid service_id")

    expected = _compute_sign(
        click_trans_id, service_id, cfg["secret_key"],
        merchant_trans_id, amount, action, sign_time,
    )
    if not _verify(sign_string, expected):
        log.warning("click PREPARE signature failed for click_trans_id=%s", click_trans_id)
        return _err(E_SIGN, "Invalid signature")

    # Resolve tenant by merchant_trans_id (UUID).
    import uuid as _uuid
    try:
        tenant_uuid = _uuid.UUID(merchant_trans_id)
    except ValueError:
        return _err(E_USER_NOT_FOUND, "Bad merchant_trans_id")
    tenant = await session.get(Tenant, tenant_uuid)
    if not tenant:
        return _err(E_USER_NOT_FOUND, "Tenant not found")

    try:
        amount_dec = Decimal(amount)
    except Exception:
        return _err(E_AMOUNT, "Bad amount")
    if amount_dec <= 0:
        return _err(E_AMOUNT, "Bad amount")

    # Idempotent: same click_trans_id → return the existing prepare row.
    existing = await session.scalar(
        select(ProviderTransaction).where(
            ProviderTransaction.provider == "click",
            ProviderTransaction.provider_txn_id == click_trans_id,
        )
    )
    if not existing:
        existing = ProviderTransaction(
            provider="click",
            provider_txn_id=click_trans_id,
            amount=amount_dec,
            currency="UZS",
            state="created",
            kind="subscription",
            tenant_id=tenant.id,
            signature_verified=True,
            raw_request=dict(body),
        )
        session.add(existing)
        await session.flush()

    return {
        "click_trans_id": click_trans_id,
        "merchant_trans_id": merchant_trans_id,
        "merchant_prepare_id": str(existing.id),
        "error": OK,
        "error_note": "Success",
    }


async def _complete(session: AsyncSession, body: dict, cfg: dict) -> dict:
    click_trans_id      = str(body.get("click_trans_id", ""))
    service_id          = str(body.get("service_id", ""))
    merchant_trans_id   = str(body.get("merchant_trans_id", ""))
    merchant_prepare_id = str(body.get("merchant_prepare_id", ""))
    amount              = body.get("amount", "")
    action              = str(body.get("action", ""))
    sign_time           = str(body.get("sign_time", ""))
    sign_string         = str(body.get("sign_string", "")).lower()
    error               = int(body.get("error", 0) or 0)

    if service_id != cfg["service_id"]:
        return _err(E_SIGN, "Invalid service_id")

    expected = _compute_sign(
        click_trans_id, service_id, cfg["secret_key"],
        merchant_trans_id, merchant_prepare_id, amount, action, sign_time,
    )
    if not _verify(sign_string, expected):
        log.warning("click COMPLETE signature failed for click_trans_id=%s", click_trans_id)
        return _err(E_SIGN, "Invalid signature")

    row = await session.scalar(
        select(ProviderTransaction).where(
            ProviderTransaction.provider == "click",
            ProviderTransaction.provider_txn_id == click_trans_id,
        )
    )
    if not row:
        return _err(E_TXN_NOT_FOUND, "Transaction not found")
    if str(row.id) != merchant_prepare_id:
        return _err(E_TXN_NOT_FOUND, "Prepare id mismatch")

    # If Click sent error != 0, treat as cancellation.
    if error < 0:
        if row.state != "cancelled":
            row.state = "cancelled"
            row.cancelled_at = datetime.now(tz=timezone.utc)
            await session.flush()
        return {
            "click_trans_id": click_trans_id,
            "merchant_trans_id": merchant_trans_id,
            "merchant_confirm_id": str(row.id),
            "error": E_TXN_CANCELLED,
            "error_note": "Cancelled",
        }

    # Already paid? Idempotent.
    if row.state == "paid":
        return {
            "click_trans_id": click_trans_id,
            "merchant_trans_id": merchant_trans_id,
            "merchant_confirm_id": str(row.id),
            "error": OK,
            "error_note": "Already paid",
        }

    # Credit the tenant.
    if row.tenant_id:
        tenant = await session.get(Tenant, row.tenant_id)
        if tenant:
            from app.core.enums import ActorType
            await billing_service.record_transaction(
                session, tenant, txn_type=BillingTxnType.TOPUP, amount=Decimal(row.amount),
                plan_id=tenant.plan_id, actor_type=ActorType.SYSTEM,
                note=f"Click transaction {row.provider_txn_id}",
            )
    row.state = "paid"
    row.performed_at = datetime.now(tz=timezone.utc)
    await session.flush()
    return {
        "click_trans_id": click_trans_id,
        "merchant_trans_id": merchant_trans_id,
        "merchant_confirm_id": str(row.id),
        "error": OK,
        "error_note": "Success",
    }
