"""Platform payment approve/reject -> tenant balance top-up."""
from __future__ import annotations

from decimal import Decimal

import pytest

from app.core.enums import Currency, PlatformPaymentStatus, TenantStatus
from app.models.platform import Plan, Tenant
from app.services import platform_payment_service


async def _tenant(session):
    plan = Plan(name="Std", slug="std", price=Decimal(200000), currency=Currency.UZS)
    session.add(plan)
    await session.flush()
    t = Tenant(business_name="Biz", plan_id=plan.id, billing_currency=Currency.UZS, status=TenantStatus.SUSPENDED, balance=0)
    session.add(t)
    await session.flush()
    t.plan = plan
    return t


@pytest.mark.asyncio
async def test_approve_credits_balance(session):
    t = await _tenant(session)
    p = await platform_payment_service.create_payment(session, tenant_id=t.id, submitted_by_telegram_id=42)
    p = await platform_payment_service.approve_payment(session, p, amount=Decimal("500000"), actor_id="owner")
    assert p.status == PlatformPaymentStatus.APPROVED
    assert p.approved_amount == Decimal("500000")
    # topup reactivated + charged one cycle (200000) -> 300000
    assert t.balance == Decimal("300000")
    assert t.status == TenantStatus.ACTIVE


@pytest.mark.asyncio
async def test_reject_sets_reason(session):
    t = await _tenant(session)
    p = await platform_payment_service.create_payment(session, tenant_id=t.id, submitted_by_telegram_id=42)
    p = await platform_payment_service.reject_payment(session, p, reason="blurry receipt", actor_id="owner")
    assert p.status == PlatformPaymentStatus.REJECTED
    assert p.review_reason == "blurry receipt"
    assert t.balance == Decimal("0")
