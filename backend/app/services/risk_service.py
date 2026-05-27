"""Client risk scoring (Low / Medium / High).

Pure computation — recomputed on read, never persisted. Inputs:
  * count of OVERDUE schedule rows for active installments
  * max days late among those rows
  * total unpaid amount
  * tenant's explicit client.status (blacklisted → always High)

The thresholds are intentionally conservative — designed to surface the worst
~10–15% of clients as High Risk, not to slap a scarlet letter on anyone with
a single missed payment.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ClientStatus, ScheduleStatus
from app.models.installments import Installment, InstallmentSchedule
from app.models.tenant import Client


@dataclass
class RiskScore:
    level: str  # "low" | "medium" | "high"
    overdue_count: int
    max_days_late: int
    unpaid_amount: Decimal
    reason: str  # short human label


async def compute(session: AsyncSession, client_id: uuid.UUID) -> RiskScore:
    today = date.today()
    client = await session.get(Client, client_id)
    if not client:
        return RiskScore(level="low", overdue_count=0, max_days_late=0,
                         unpaid_amount=Decimal("0"), reason="unknown")

    if client.status == ClientStatus.BLACKLISTED:
        return RiskScore(level="high", overdue_count=0, max_days_late=0,
                         unpaid_amount=Decimal("0"), reason="blacklisted")

    rows = (await session.execute(
        select(InstallmentSchedule.due_date,
               (InstallmentSchedule.amount - InstallmentSchedule.paid_amount).label("owed"))
        .join(Installment, Installment.id == InstallmentSchedule.installment_id)
        .where(
            Installment.client_id == client_id,
            InstallmentSchedule.status.in_([ScheduleStatus.OVERDUE, ScheduleStatus.PARTIAL, ScheduleStatus.PENDING]),
            InstallmentSchedule.due_date < today,
        )
    )).all()

    overdue_count = len(rows)
    max_days_late = max(((today - r[0]).days for r in rows), default=0)
    unpaid_amount = sum((Decimal(str(r[1])) for r in rows), Decimal("0"))

    # Tiers — start conservative.
    if overdue_count >= 3 or max_days_late >= 14:
        return RiskScore("high", overdue_count, max_days_late, unpaid_amount, "many overdue")
    if overdue_count >= 1 or max_days_late >= 3:
        return RiskScore("medium", overdue_count, max_days_late, unpaid_amount, "some overdue")
    return RiskScore("low", overdue_count, max_days_late, unpaid_amount, "ok")


async def compute_bulk(session: AsyncSession, tenant_id: uuid.UUID, client_ids: list[uuid.UUID]) -> dict[uuid.UUID, RiskScore]:
    """Batch-compute risk for many clients in one query.

    Returns a dict keyed by client_id. Missing clients default to low.
    """
    if not client_ids:
        return {}
    today = date.today()
    rows = (await session.execute(
        select(
            Installment.client_id,
            func.count(InstallmentSchedule.id).label("cnt"),
            func.max(today - InstallmentSchedule.due_date).label("max_late"),
            func.coalesce(func.sum(InstallmentSchedule.amount - InstallmentSchedule.paid_amount), 0).label("unpaid"),
        )
        .join(Installment, Installment.id == InstallmentSchedule.installment_id)
        .where(
            Installment.tenant_id == tenant_id,
            Installment.client_id.in_(client_ids),
            InstallmentSchedule.status.in_([ScheduleStatus.OVERDUE, ScheduleStatus.PARTIAL, ScheduleStatus.PENDING]),
            InstallmentSchedule.due_date < today,
        )
        .group_by(Installment.client_id)
    )).all()
    by_client: dict[uuid.UUID, RiskScore] = {}
    for cid, cnt, max_late, unpaid in rows:
        days = int(max_late.days if hasattr(max_late, "days") else max_late or 0)
        if cnt >= 3 or days >= 14:
            level, reason = "high", "many overdue"
        elif cnt >= 1 or days >= 3:
            level, reason = "medium", "some overdue"
        else:
            level, reason = "low", "ok"
        by_client[cid] = RiskScore(level, int(cnt), days, Decimal(str(unpaid or 0)), reason)
    # Default low for missing
    for cid in client_ids:
        by_client.setdefault(cid, RiskScore("low", 0, 0, Decimal("0"), "no overdue"))
    return by_client
