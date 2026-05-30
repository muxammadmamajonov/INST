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

import logging
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import TenantTopup
from app.services import audit, subscription_checkout as sc

router = APIRouter(prefix="/subscription", tags=["webhooks"])
log = logging.getLogger("muddato.webhooks.subscription")


async def _credit_by_topup_id(
    db: AsyncSession, topup_id: str, *, provider_ref: str | None,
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
    credited = await sc.mark_topup_paid(db, topup, provider_ref=provider_ref)
    if credited:
        await audit.record(
            db, action="subscription.payment", tenant_id=topup.tenant_id,
            entity_type="topup", entity_id=str(topup.id),
            after={"amount": topup.amount, "method": topup.method, "ref": provider_ref},
        )
    await db.commit()
    return credited


@router.post("/payme")
async def payme_subscription(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    """Payme platform-subscription callback.

    Scaffold: when a payment confirmation carries ``account.topup_id`` we credit
    the matching top-up. Replace with the full JSON-RPC contract + Basic-auth
    against the platform ``payme_secret_key`` once credentials are wired.
    """
    body = await request.json()
    params = body.get("params", {}) if isinstance(body, dict) else {}
    account = params.get("account", {}) if isinstance(params, dict) else {}
    topup_id = account.get("topup_id")
    method = body.get("method") if isinstance(body, dict) else None

    # Only a finalised payment should credit. PerformTransaction is Payme's
    # "money captured" signal; everything else is acknowledged without effect.
    if method == "PerformTransaction" and topup_id:
        await _credit_by_topup_id(db, str(topup_id), provider_ref=params.get("id"))
    return {"result": {"ok": True}}


@router.post("/click")
async def click_subscription(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, Any]:
    """Click platform-subscription callback.

    Scaffold: Click sends ``action`` 0 (Prepare) then 1 (Complete). We credit on
    Complete using ``merchant_trans_id`` (= our ``topup_id``). Replace with full
    MD5 ``sign_string`` verification once the platform Click keys are set.
    """
    form = await request.form()
    action = str(form.get("action", ""))
    topup_id = form.get("merchant_trans_id")
    if action == "1" and topup_id:   # Complete
        await _credit_by_topup_id(db, str(topup_id), provider_ref=str(form.get("click_trans_id") or ""))
    # Click expects error/error_note; 0 = success.
    return {"error": 0, "error_note": "Success"}
