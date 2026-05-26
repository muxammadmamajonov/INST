"""Billing: top-up, monthly charge, suspension, reactivation, demo conversion."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest

from app.core.enums import BillingTxnType, Currency, TenantStatus
from app.models.platform import Plan, Tenant
from app.services import billing_service


async def _plan(session, price=200000):
    plan = Plan(name="Standard", slug=f"std-{price}", price=Decimal(price), currency=Currency.UZS, billing_period_days=30)
    session.add(plan)
    await session.flush()
    return plan


async def _tenant(session, plan, *, status=TenantStatus.ACTIVE, balance=0, next_billing=None):
    t = Tenant(business_name="Biz", plan_id=plan.id, status=status, balance=Decimal(balance),
               billing_currency=Currency.UZS, next_billing_at=next_billing)
    session.add(t)
    await session.flush()
    t.plan = plan
    return t


@pytest.mark.asyncio
async def test_topup_increases_balance_and_records_transaction(session):
    plan = await _plan(session)
    t = await _tenant(session, plan, balance=0)
    await billing_service.topup(session, t, Decimal("500000"), actor_id="owner")
    assert t.balance == Decimal("500000")
    from sqlalchemy import select
    from app.models.platform import TenantBillingTransaction
    txns = list((await session.execute(select(TenantBillingTransaction))).scalars())
    assert len(txns) == 1
    assert txns[0].type == BillingTxnType.TOPUP
    assert txns[0].balance_after == Decimal("500000")


@pytest.mark.asyncio
async def test_monthly_charge_deducts_until_insufficient(session):
    plan = await _plan(session, price=200000)
    past = datetime.now(tz=timezone.utc) - timedelta(days=1)
    t = await _tenant(session, plan, balance=500000, next_billing=past)

    # First charge -> 300000
    assert await billing_service.charge_due(session, t) == "charged"
    assert t.balance == Decimal("300000")
    # Force a second charge -> 100000
    assert await billing_service.charge_due(session, t, force=True) == "charged"
    assert t.balance == Decimal("100000")
    # Third charge -> insufficient -> suspended
    assert await billing_service.charge_due(session, t, force=True) == "suspended"
    assert t.status == TenantStatus.SUSPENDED


@pytest.mark.asyncio
async def test_topup_reactivates_suspended_tenant(session):
    plan = await _plan(session, price=200000)
    past = datetime.now(tz=timezone.utc) - timedelta(days=1)
    t = await _tenant(session, plan, status=TenantStatus.SUSPENDED, balance=0, next_billing=past)
    await billing_service.topup(session, t, Decimal("250000"), actor_id="owner")
    # topup triggers charge_due -> reactivates + charges one cycle
    assert t.status == TenantStatus.ACTIVE
    assert t.balance == Decimal("50000")


@pytest.mark.asyncio
async def test_demo_conversion_suspends_when_unfunded(session):
    plan = await _plan(session, price=200000)
    t = await _tenant(session, plan, status=TenantStatus.DEMO_ACTIVE, balance=0)
    result = await billing_service.convert_demo(session, t)
    assert result == "suspended"
    assert t.status == TenantStatus.SUSPENDED


@pytest.mark.asyncio
async def test_unlimited_tenant_not_charged(session):
    plan = await _plan(session, price=200000)
    t = await _tenant(session, plan, status=TenantStatus.UNLIMITED, balance=0)
    assert await billing_service.charge_due(session, t, force=True) == "unlimited"
    assert t.balance == Decimal("0")
