"""Installment persistence: schedule materialization + payment application."""
from __future__ import annotations

import uuid
from decimal import Decimal

import pytest

from app.core.enums import Currency, InstallmentStatus, ScheduleStatus
from app.models.platform import Tenant
from app.models.tenant import Client
from app.services import installment_service, payment_service


async def _setup(session):
    t = Tenant(business_name="Biz", billing_currency=Currency.UZS)
    session.add(t)
    await session.flush()
    c = Client(tenant_id=t.id, full_name="Ali")
    session.add(c)
    await session.flush()
    return t, c


@pytest.mark.asyncio
async def test_create_installment_materializes_schedule(session):
    t, c = await _setup(session)
    inst = await installment_service.create_installment(
        session, t.id, client_id=c.id, product_price=1_000_000, annual_percent=0, term_months=4,
    )
    assert inst.total_payable == Decimal("1000000.00")
    assert len(inst.schedule) == 4
    assert sum(r.amount for r in inst.schedule) == Decimal("1000000.00")
    assert inst.remaining_amount == Decimal("1000000.00")


@pytest.mark.asyncio
async def test_apply_payment_allocates_and_closes(session):
    t, c = await _setup(session)
    inst = await installment_service.create_installment(
        session, t.id, client_id=c.id, product_price=400, annual_percent=0, term_months=4,
    )  # 4 x 100
    await installment_service.apply_payment(session, inst, Decimal("250"))
    assert inst.paid_amount == Decimal("250.00")
    assert inst.remaining_amount == Decimal("150.00")
    assert inst.schedule[0].status == ScheduleStatus.PAID
    assert inst.schedule[2].status == ScheduleStatus.PARTIAL

    await installment_service.apply_payment(session, inst, Decimal("150"))
    assert inst.status == InstallmentStatus.CLOSED
    assert inst.remaining_amount == Decimal("0.00")


@pytest.mark.asyncio
async def test_payment_approval_applies_to_installment(session):
    t, c = await _setup(session)
    inst = await installment_service.create_installment(
        session, t.id, client_id=c.id, product_price=1000, annual_percent=0, term_months=2,
    )
    payment = await payment_service.create_payment(
        session, t.id, client_id=c.id, installment_id=inst.id, amount=Decimal("500"),
    )
    _, updated = await payment_service.approve_payment(session, payment, admin_id="admin")
    assert updated.paid_amount == Decimal("500.00")
    assert updated.remaining_amount == Decimal("500.00")
