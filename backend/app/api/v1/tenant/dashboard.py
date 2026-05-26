from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, tenant_context
from app.core.enums import ClientPaymentStatus, InstallmentStatus, ScheduleStatus
from app.models.installments import Installment, InstallmentSchedule
from app.models.payments import ClientPayment

router = APIRouter(prefix="/tenant/dashboard", tags=["tenant:dashboard"])


@router.get("")
async def dashboard(ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                    session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    today = date.today()
    month_start = today.replace(day=1)

    async def sum_amount(stmt) -> float:
        return float(await session.scalar(stmt) or 0)

    async def count(stmt) -> int:
        return await session.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    # Expected (scheduled) payments
    sched = select(InstallmentSchedule).where(InstallmentSchedule.tenant_id == tenant_id)
    today_expected = await sum_amount(
        select(func.coalesce(func.sum(InstallmentSchedule.amount - InstallmentSchedule.paid_amount), 0))
        .where(InstallmentSchedule.tenant_id == tenant_id, InstallmentSchedule.due_date == today,
               InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL, ScheduleStatus.OVERDUE]))
    )
    month_expected = await sum_amount(
        select(func.coalesce(func.sum(InstallmentSchedule.amount), 0))
        .where(InstallmentSchedule.tenant_id == tenant_id,
               InstallmentSchedule.due_date >= month_start, InstallmentSchedule.due_date <= today.replace(day=28))
    )
    overdue_amount = await sum_amount(
        select(func.coalesce(func.sum(InstallmentSchedule.amount - InstallmentSchedule.paid_amount), 0))
        .where(InstallmentSchedule.tenant_id == tenant_id, InstallmentSchedule.due_date < today,
               InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL, ScheduleStatus.OVERDUE]))
    )

    # Received payments (approved)
    now = datetime.now(tz=timezone.utc)
    day_start = datetime.combine(today, datetime.min.time(), tzinfo=timezone.utc)
    m_start = datetime.combine(month_start, datetime.min.time(), tzinfo=timezone.utc)
    today_received = await sum_amount(
        select(func.coalesce(func.sum(ClientPayment.amount), 0)).where(
            ClientPayment.tenant_id == tenant_id, ClientPayment.status == ClientPaymentStatus.APPROVED,
            ClientPayment.reviewed_at >= day_start)
    )
    month_received = await sum_amount(
        select(func.coalesce(func.sum(ClientPayment.amount), 0)).where(
            ClientPayment.tenant_id == tenant_id, ClientPayment.status == ClientPaymentStatus.APPROVED,
            ClientPayment.reviewed_at >= m_start)
    )

    active = await count(select(Installment).where(Installment.tenant_id == tenant_id, Installment.status == InstallmentStatus.ACTIVE))
    closed = await count(select(Installment).where(Installment.tenant_id == tenant_id, Installment.status == InstallmentStatus.CLOSED))
    pending_confirm = await count(select(ClientPayment).where(ClientPayment.tenant_id == tenant_id, ClientPayment.status == ClientPaymentStatus.PENDING))

    outstanding = await sum_amount(
        select(func.coalesce(func.sum(Installment.remaining_amount), 0))
        .where(Installment.tenant_id == tenant_id, Installment.status.in_([InstallmentStatus.ACTIVE, InstallmentStatus.OVERDUE]))
    )
    expected_profit = await sum_amount(
        select(func.coalesce(func.sum(Installment.expected_profit), 0)).where(Installment.tenant_id == tenant_id))
    received_profit = await sum_amount(
        select(func.coalesce(func.sum(Installment.received_profit), 0)).where(Installment.tenant_id == tenant_id))

    # 6-month collection series (approved client payments per month).
    from app.api.v1.platform.dashboard import last_months
    collection_series = []
    for label, m0, m1 in last_months(6):
        amt = await sum_amount(
            select(func.coalesce(func.sum(ClientPayment.amount), 0)).where(
                ClientPayment.tenant_id == tenant_id, ClientPayment.status == ClientPaymentStatus.APPROVED,
                ClientPayment.reviewed_at >= m0, ClientPayment.reviewed_at < m1))
        collection_series.append({"month": label, "amount": amt})

    return {
        "today_expected": today_expected,
        "today_received": today_received,
        "month_expected": month_expected,
        "month_received": month_received,
        "overdue_amount": overdue_amount,
        "active_installments": active,
        "closed_installments": closed,
        "total_outstanding": outstanding,
        "expected_profit": expected_profit,
        "received_profit": received_profit,
        "pending_confirmations": pending_confirm,
        "collection_series": collection_series,
    }
