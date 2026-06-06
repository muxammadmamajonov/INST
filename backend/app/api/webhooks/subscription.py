"""Platform subscription-payment webhooks (Round 37).

These are distinct from the per-tenant installment webhooks (``payme.py`` /
``click.py``), which settle a *customer's* payment to a *tenant*. Here a
*tenant* pays the *platform* to top up its prepaid subscription balance, so the
money lands in the PLATFORM's Payme/Click merchant account and the callback is
authenticated with the platform credentials stored in the ``billing_providers``
setting (not a tenant's keys).

Status: creds-pluggable scaffold. The endpoints map a confirmed payment back to
its ``TenantTopup`` via the ``topup_id`` carried in the provider's account
field and credit the balance idempotently. The full provider handshake (Payme
JSON-RPC CheckPerform/Create/Perform; Click Prepare/Complete with MD5 signing)
must be completed once the operator supplies the platform merchant credentials
and confirms the exact account-field mapping in their Cabinet.
"""
from __future__ import annotations

import hmac
import logging
from decimal import Decimal, InvalidOperation
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.webhooks.click import _click_sign
from app.api.webhooks.payme import _parse_basic
from app.core.metrics import record_webhook
from app.core.ratelimit import webhook_limit
from app.db import get_db
from app.models import TenantTopup
from app.services import audit
from app.services import subscription_checkout as sc

router = APIRouter(prefix="/subscription", tags=["webhooks"])
log = logging.getLogger("muddato.webhooks.subscription")

# Payme JSON-RPC auth-error envelope (matches per-tenant payme.py).
ERR_AUTH = -32504


def _provider_secret(providers: dict[str, Any], name: str) -> str | None:
    """Pull the platform merchant secret for ``name`` out of the
    ``billing_providers`` setting, tolerating a few key spellings. Returns None
    when the provider is missing/disabled or no secret is configured — callers
    treat that as "route not wired" and return 503 so an unconfigured webhook
    can never credit a balance (#64)."""
    p = providers.get(name)
    if not isinstance(p, dict) or not p.get("enabled"):
        return None
    secret = p.get("secret_key") or p.get(f"{name}_secret_key") or p.get("key")
    return str(secret) if secret else None


def _payme_captured_soum(raw: Any) -> Decimal | None:
    """Payme reports the captured amount in tiyin (so'm × 100). Returns so'm, or
    None when absent (nothing to validate), or a forced-mismatch sentinel when
    present-but-unparseable so a garbage amount can never credit a balance."""
    if raw is None:
        return None
    try:
        return Decimal(str(raw)) / Decimal(100)
    except (InvalidOperation, ValueError, TypeError):
        return Decimal("-1")


def _amount_or_mismatch(raw: Any) -> Decimal | None:
    """Click reports the captured amount in so'm. Returns it, None when absent, or
    a forced-mismatch sentinel when present-but-unparseable."""
    if raw in (None, ""):
        return None
    try:
        return Decimal(str(raw))
    except (InvalidOperation, ValueError, TypeError):
        return Decimal("-1")


async def _credit_by_topup_id(
    db: AsyncSession, topup_id: str, *, provider_ref: str | None,
    captured_amount: Decimal | None = None,
) -> bool:
    try:
        tid = UUID(topup_id)
    except (ValueError, TypeError):
        return False
    topup = (await db.execute(
        select(TenantTopup).where(TenantTopup.id == tid)
    )).scalar_one_or_none()
    if topup is None:
        return False
    credited = await sc.mark_topup_paid(
        db, topup, provider_ref=provider_ref, captured_amount=captured_amount,
    )
    if credited:
        await audit.record(
            db, action="subscription.payment", tenant_id=topup.tenant_id,
            entity_type="topup", entity_id=str(topup.id),
            after={"amount": int(topup.amount), "method": topup.method, "ref": provider_ref},
        )
    try:
        await db.commit()
    except IntegrityError:
        # (#116) Duplicate provider_ref the row lock didn't serialize → already
        # credited by the winning delivery. Idempotent no-op, not an error.
        await db.rollback()
        return False
    return credited


@router.post("/payme", dependencies=[webhook_limit()])
async def payme_subscription(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, Any]:
    """Payme platform-subscription callback.

    AUTH (#64): HTTP Basic ``Paycom:<platform_payme_secret>`` is verified with a
    constant-time compare against the secret in the ``billing_providers`` setting
    — exactly as the per-tenant ``payme.py`` authenticates a tenant's secret.
    If no platform secret is configured the route is effectively unmounted (503),
    so an unconfigured webhook can never credit a balance. On a finalised payment
    (PerformTransaction) carrying ``account.topup_id`` we credit the matching
    top-up idempotently.
    """
    providers = await sc.get_providers(db)
    secret = _provider_secret(providers, "payme")
    if not secret:
        # Not wired → behave as if the route does not exist.
        return _payme_err(None, "subscription_payme_not_configured", http=503)

    supplied = _parse_basic(authorization)
    if not supplied or not hmac.compare_digest(supplied, secret):
        log.warning("subscription.payme.auth_failed")
        record_webhook("subscription", "auth_failed")
        return _payme_err(_rpc_id(await _safe_json(request)), "auth_failed")

    body = await _safe_json(request)
    params = body.get("params", {}) if isinstance(body, dict) else {}
    account = params.get("account", {}) if isinstance(params, dict) else {}
    topup_id = account.get("topup_id")
    method = body.get("method") if isinstance(body, dict) else None

    # Only a finalised payment should credit. PerformTransaction is Payme's
    # "money captured" signal; everything else is acknowledged without effect.
    if method == "PerformTransaction" and topup_id:
        await _credit_by_topup_id(
            db, str(topup_id), provider_ref=params.get("id"),
            captured_amount=_payme_captured_soum(params.get("amount")),
        )
    return {"result": {"ok": True}}


@router.post("/click", dependencies=[webhook_limit()])
async def click_subscription(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    """Click platform-subscription callback.

    AUTH (#64): the MD5 ``sign_string`` is recomputed from the request fields +
    the platform Click ``secret_key`` (from ``billing_providers``) and compared
    constant-time, exactly as per-tenant ``click.py`` does. No secret configured
    → 503. Click sends ``action`` 0 (Prepare) then 1 (Complete); we credit on
    Complete using ``merchant_trans_id`` (= our ``topup_id``).
    """
    providers = await sc.get_providers(db)
    secret = _provider_secret(providers, "click")
    if not secret:
        return {"error": -8, "error_note": "subscription_click_not_configured"}

    form = await request.form()
    action = str(form.get("action", ""))
    service_id = str(form.get("service_id", ""))
    merchant_trans_id = str(form.get("merchant_trans_id", ""))
    expected = _click_sign(
        click_trans_id=str(form.get("click_trans_id", "")),
        service_id=service_id,
        secret_key=secret,
        merchant_trans_id=merchant_trans_id,
        # merchant_prepare_id is part of the signature only on Complete (action 1).
        merchant_prepare_id=str(form.get("merchant_prepare_id", "")) if action == "1" else None,
        amount=str(form.get("amount", "")),
        action=action,
        sign_time=str(form.get("sign_time", "")),
    )
    supplied_sign = str(form.get("sign_string", ""))
    if not supplied_sign or not hmac.compare_digest(supplied_sign, expected):
        log.warning("subscription.click.sign_check_failed")
        return {"error": -1, "error_note": "SIGN CHECK FAILED"}

    if action == "1" and merchant_trans_id:   # Complete
        await _credit_by_topup_id(
            db, merchant_trans_id, provider_ref=str(form.get("click_trans_id") or ""),
            captured_amount=_amount_or_mismatch(form.get("amount")),
        )
    # Click expects error/error_note; 0 = success.
    return {"error": 0, "error_note": "Success"}


async def _safe_json(request: Request) -> dict[str, Any]:
    try:
        body = await request.json()
    except Exception:
        return {}
    return body if isinstance(body, dict) else {}


def _rpc_id(body: dict[str, Any]) -> Any:
    return body.get("id") if isinstance(body, dict) else None


def _payme_err(rpc_id: Any, message: str, *, http: int = 200) -> Any:
    from fastapi.responses import ORJSONResponse
    return ORJSONResponse(
        status_code=http,
        content={"jsonrpc": "2.0", "id": rpc_id, "error": {"code": ERR_AUTH, "message": message}},
    )
