"""Installment persistence: builds the deterministic computation (calc.py),
materializes the schedule as rows, and applies approved payments."""
from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import (
    ActorType,
    CalcMode,
    Currency,
    InstallmentStatus,
    PaymentFrequency,
    ScheduleStatus,
)
from app.models.installments import Installment, InstallmentSchedule
from app.services import audit_service
from app.services.calc import compute_installment, q
from app.services.errors import NotFoundError, ValidationError


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


async def create_installment(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    *,
    client_id: uuid.UUID,
    product_id: uuid.UUID | None = None,
    product_identity_value_id: uuid.UUID | None = None,
    product_label: str | None = None,
    calc_mode: CalcMode = CalcMode.ANNUAL_SIMPLE,
    currency: Currency = Currency.UZS,
    product_price: Decimal | float | str = 0,
    down_payment: Decimal | float | str = 0,
    annual_percent: Decimal | float | str = 0,
    total_markup_percent: Decimal | float | str = 0,
    term_months: int = 1,
    frequency: PaymentFrequency = PaymentFrequency.MONTHLY,
    first_payment_date: date | None = None,
    periods: int | None = None,
    reminder_days_before: list[int] | None = None,
    notes: str | None = None,
    actor_id: str | None = None,
) -> Installment:
    comp = compute_installment(
        product_price=product_price,
        down_payment=down_payment,
        calc_mode=calc_mode,
        annual_percent=annual_percent,
        total_markup_percent=total_markup_percent,
        term_months=term_months,
        frequency=frequency,
        first_payment_date=first_payment_date or date.today(),
        periods=periods,
    )

    inst = Installment(
        tenant_id=tenant_id,
        client_id=client_id,
        product_id=product_id,
        product_identity_value_id=product_identity_value_id,
        product_label=product_label,
        calc_mode=calc_mode,
        currency=currency,
        product_price=q(product_price),
        down_payment=q(down_payment),
        annual_percent=q(annual_percent),
        total_markup_percent=q(total_markup_percent),
        term_months=term_months,
        periods=comp.periods,
        frequency=frequency,
        first_payment_date=first_payment_date or date.today(),
        principal=comp.principal,
        markup=comp.markup,
        total_payable=comp.total_payable,
        paid_amount=Decimal("0"),
        remaining_amount=comp.total_payable,
        expected_profit=comp.expected_profit,
        received_profit=Decimal("0"),
        status=InstallmentStatus.ACTIVE,
        reminder_days_before=reminder_days_before,
        notes=notes,
    )
    session.add(inst)
    await session.flush()

    # Quest 1 — assign human-readable contract number now that we have a row.
    from app.services import contract_service
    await contract_service.assign_contract_number(session, inst)

    # Quest 2 — snapshot the agreement text for later display + client acceptance.
    inst.agreement_text = contract_service.render_agreement_text(inst, comp)

    for row in comp.schedule:
        session.add(
            InstallmentSchedule(
                tenant_id=tenant_id,
                installment_id=inst.id,
                seq=row.seq,
                due_date=row.due_date,
                amount=row.amount,
                paid_amount=Decimal("0"),
                status=ScheduleStatus.PENDING,
            )
        )
    await session.flush()
    # Eager-load the schedule relationship so callers/serializers don't trigger
    # a lazy load outside the async context.
    await session.refresh(inst, attribute_names=["schedule"])

    await audit_service.log_action(
        session,
        action="installment.created",
        actor_type=ActorType.TENANT_ADMIN,
        actor_id=actor_id,
        tenant_id=tenant_id,
        entity_type="installment",
        entity_id=inst.id,
        new_values={
            "total_payable": str(comp.total_payable),
            "periods": comp.periods,
            "markup": str(comp.markup),
        },
    )
    return inst


async def get_installment(session: AsyncSession, tenant_id: uuid.UUID, installment_id: uuid.UUID) -> Installment:
    inst = await session.get(Installment, installment_id)
    if not inst or inst.tenant_id != tenant_id:
        raise NotFoundError("installment not found")
    return inst


async def apply_payment(
    session: AsyncSession,
    installment: Installment,
    amount: Decimal,
    *,
    when: datetime | None = None,
) -> Installment:
    """Allocate an approved payment across schedule rows (oldest pending first)."""
    amount = Decimal(str(amount))
    if amount <= 0:
        raise ValidationError("payment amount must be positive")
    when = when or _now()

    rows = list(
        (
            await session.execute(
                select(InstallmentSchedule)
                .where(InstallmentSchedule.installment_id == installment.id)
                .order_by(InstallmentSchedule.seq)
            )
        ).scalars()
    )

    remaining_to_apply = amount
    for row in rows:
        if remaining_to_apply <= 0:
            break
        row_due = q(Decimal(str(row.amount)) - Decimal(str(row.paid_amount)))
        if row_due <= 0:
            continue
        applied = min(row_due, remaining_to_apply)
        row.paid_amount = q(Decimal(str(row.paid_amount)) + applied)
        remaining_to_apply = q(remaining_to_apply - applied)
        if q(Decimal(str(row.paid_amount))) >= q(Decimal(str(row.amount))):
            row.status = ScheduleStatus.PAID
            row.paid_at = when
        else:
            row.status = ScheduleStatus.PARTIAL

    # Recompute installment aggregates.
    total_paid = q(Decimal(str(installment.paid_amount)) + (amount - remaining_to_apply))
    installment.paid_amount = total_paid
    installment.remaining_amount = q(Decimal(str(installment.total_payable)) - total_paid)
    total = Decimal(str(installment.total_payable)) or Decimal("1")
    installment.received_profit = q(Decimal(str(installment.markup)) * (total_paid / total))

    if installment.remaining_amount <= 0:
        installment.status = InstallmentStatus.CLOSED
        installment.closed_at = when
    elif installment.status == InstallmentStatus.CLOSED:
        installment.status = InstallmentStatus.ACTIVE

    await session.flush()
    return installment


async def next_due_row(session: AsyncSession, installment: Installment) -> InstallmentSchedule | None:
    return await session.scalar(
        select(InstallmentSchedule)
        .where(
            InstallmentSchedule.installment_id == installment.id,
            InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL, ScheduleStatus.OVERDUE]),
        )
        .order_by(InstallmentSchedule.due_date)
        .limit(1)
    )
