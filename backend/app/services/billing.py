"""Subscription billing — invoice math, generation, and dunning (Round 27).

Pricing model
-------------
* **Fixed plans** (Lite / Pro) bill a flat ``Plan.price_monthly`` per period,
  regardless of usage.
* **Custom plan** bills per active installment:
  ``count(active|overdue Installments) × Plan.price_per_installment``.
  This lets a high-volume shop pay only for what it carries.

Dunning ladder (driven by ``Invoice.due_at`` + status ``overdue``)
------------------------------------------------------------------
* unpaid past ``due_at``         → invoice flips ``open`` → ``overdue``
* overdue + 3 days               → tenant ``active`` → ``suspended``
* overdue + 14 days              → tenant ``suspended`` → ``blocked``

The cron (``app/services/scheduler.py``) calls :func:`run_billing_cycle` and
:func:`run_dunning` daily. All money is ``Decimal``; never float.

[LEGAL_REVIEW] Invoice wording, VAT/QQS handling, and the grace-period
lengths need confirmation with a UZ accountant before public launch.
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Installment, Invoice, Plan, Tenant
from app.models.enums import (
    InstallmentStatus, InvoiceStatus, PlanCode, TenantStatus,
)

log = logging.getLogger("muddato.billing")

# Dunning offsets (days after invoice due date).
SUSPEND_AFTER_DUE_DAYS = 3
BLOCK_AFTER_DUE_DAYS = 14
# Net payment term: invoice issued today is due in this many days.
DUE_NET_DAYS = 7
# Pro→Custom upsell only fires above this many active credits — below it the
# flat Pro price is almost always the cheaper option.
SUGGEST_CUSTOM_MIN_ACTIVE = 150

_ACTIVE_STATES = (InstallmentStatus.active, InstallmentStatus.overdue)


# ── usage ──────────────────────────────────────────────────────────────────

async def active_installment_count(db: AsyncSession, tenant_id: UUID) -> int:
    """Count installments that are live (active or overdue) for a tenant."""
    return int((await db.execute(
        select(func.count(Installment.id)).where(
            Installment.tenant_id == tenant_id,
            Installment.status.in_(_ACTIVE_STATES),
        )
    )).scalar_one())


# ── amount math ──────────────────────────────────────────────────────────────

def compute_amount(
    plan: Plan, active_count: int,
) -> tuple[Decimal, dict]:
    """Return ``(amount, line_items)`` for one billing period.

    Fixed plans → flat ``price_monthly``. Custom → ``active × unit_price``.
    ``line_items`` is a JSON-serialisable breakdown for the PDF / UI.
    """
    if plan.code == PlanCode.custom:
        unit = Decimal(plan.price_per_installment or 0)
        amount = (unit * active_count).quantize(Decimal("0.01"))
        items = [{
            "label": "Faol bo'lib-to'lovlar",
            "qty": active_count,
            "unit_price": str(unit),
            "total": str(amount),
        }]
        return amount, {"lines": items, "model": "per_installment"}

    amount = Decimal(plan.price_monthly or 0).quantize(Decimal("0.01"))
    items = [{
        "label": f"{plan.name_uz} — oylik obuna",
        "qty": 1,
        "unit_price": str(amount),
        "total": str(amount),
    }]
    return amount, {"lines": items, "model": "fixed"}


async def _plan_for(db: AsyncSession, code: PlanCode) -> Plan | None:
    return (await db.execute(
        select(Plan).where(Plan.code == code, Plan.is_active.is_(True))
    )).scalar_one_or_none()


# ── invoice generation ───────────────────────────────────────────────────────

def _period_bounds(today: date) -> tuple[date, date]:
    """First and last day of ``today``'s calendar month."""
    start = today.replace(day=1)
    if start.month == 12:
        nxt = start.replace(year=start.year + 1, month=1)
    else:
        nxt = start.replace(month=start.month + 1)
    return start, nxt - timedelta(days=1)


async def generate_invoice(
    db: AsyncSession,
    tenant: Tenant,
    *,
    period_start: date | None = None,
    period_end: date | None = None,
    issued_at: datetime | None = None,
) -> Invoice | None:
    """Create (and add) one invoice for the tenant's current plan + period.

    Idempotent per (tenant, period_start): returns the existing row if one
    was already issued for that period. Trial tenants are not billed.
    """
    if tenant.plan_code == PlanCode.trial:
        return None

    today = (issued_at or datetime.now(timezone.utc)).date()
    if period_start is None or period_end is None:
        period_start, period_end = _period_bounds(today)

    existing = (await db.execute(
        select(Invoice).where(
            Invoice.tenant_id == tenant.id,
            Invoice.period_start == period_start,
        )
    )).scalar_one_or_none()
    if existing is not None:
        return existing

    plan = await _plan_for(db, tenant.plan_code)
    if plan is None:
        log.warning("billing: no active plan %s for tenant %s",
                    tenant.plan_code, tenant.id)
        return None

    active_count = await active_installment_count(db, tenant.id)
    amount, line_items = compute_amount(plan, active_count)

    issued = issued_at or datetime.now(timezone.utc)
    inv = Invoice(
        tenant_id=tenant.id,
        plan_code=tenant.plan_code,
        period_start=period_start,
        period_end=period_end,
        active_installments_count=(
            active_count if tenant.plan_code == PlanCode.custom else None
        ),
        unit_price=(
            plan.price_per_installment if tenant.plan_code == PlanCode.custom else None
        ),
        amount=amount,
        status=InvoiceStatus.open,
        line_items=line_items,
        issued_at=issued,
        due_at=issued + timedelta(days=DUE_NET_DAYS),
    )
    db.add(inv)
    return inv


# ── plan-change suggestion ───────────────────────────────────────────────────

async def suggest_custom_switch(db: AsyncSession, tenant: Tenant) -> dict | None:
    """If a Pro tenant would pay less on Custom, return a savings nudge.

    Returns ``None`` when no switch is worthwhile (or tenant isn't on Pro).
    """
    if tenant.plan_code != PlanCode.pro:
        return None

    active_count = await active_installment_count(db, tenant.id)
    if active_count < SUGGEST_CUSTOM_MIN_ACTIVE:
        return None

    pro = await _plan_for(db, PlanCode.pro)
    custom = await _plan_for(db, PlanCode.custom)
    if pro is None or custom is None or custom.price_per_installment is None:
        return None

    pro_cost = Decimal(pro.price_monthly or 0)
    custom_cost = Decimal(custom.price_per_installment) * active_count
    if custom_cost >= pro_cost:
        return None

    return {
        "from_plan": PlanCode.pro.value,
        "to_plan": PlanCode.custom.value,
        "active_count": active_count,
        "current_monthly": str(pro_cost.quantize(Decimal("0.01"))),
        "projected_monthly": str(custom_cost.quantize(Decimal("0.01"))),
        "savings": str((pro_cost - custom_cost).quantize(Decimal("0.01"))),
    }


# ── cron entry points ────────────────────────────────────────────────────────

async def run_billing_cycle(db: AsyncSession, *, today: date | None = None) -> int:
    """Issue this month's invoice for every billable tenant. Returns count."""
    today = today or date.today()
    period_start, period_end = _period_bounds(today)
    tenants = (await db.execute(
        select(Tenant).where(
            Tenant.plan_code != PlanCode.trial,
            Tenant.status.in_([TenantStatus.active, TenantStatus.suspended]),
        )
    )).scalars().all()

    issued = 0
    for t in tenants:
        inv = await generate_invoice(
            db, t, period_start=period_start, period_end=period_end,
        )
        if inv is not None:
            issued += 1
    return issued


async def run_dunning(db: AsyncSession, *, now: datetime | None = None) -> dict:
    """Advance overdue invoices and suspend/block delinquent tenants.

    Returns a small summary dict for logging. Idempotent — safe to run daily.
    """
    now = now or datetime.now(timezone.utc)

    # 1. open + past due → overdue
    open_overdue = (await db.execute(
        select(Invoice).where(
            Invoice.status == InvoiceStatus.open,
            Invoice.due_at < now,
        )
    )).scalars().all()
    for inv in open_overdue:
        inv.status = InvoiceStatus.overdue

    # 2. overdue invoices drive tenant status. Find the oldest unpaid due_at
    #    per tenant and apply the ladder.
    overdue_invs = (await db.execute(
        select(Invoice).where(Invoice.status == InvoiceStatus.overdue)
    )).scalars().all()

    oldest_due: dict[UUID, datetime] = {}
    for inv in overdue_invs:
        cur = oldest_due.get(inv.tenant_id)
        if cur is None or inv.due_at < cur:
            oldest_due[inv.tenant_id] = inv.due_at

    suspended = blocked = 0
    for tenant_id, due in oldest_due.items():
        tenant = (await db.execute(
            select(Tenant).where(Tenant.id == tenant_id)
        )).scalar_one_or_none()
        if tenant is None:
            continue
        days_overdue = (now - due).days
        if days_overdue >= BLOCK_AFTER_DUE_DAYS and tenant.status != TenantStatus.blocked:
            tenant.status = TenantStatus.blocked
            blocked += 1
        elif (
            days_overdue >= SUSPEND_AFTER_DUE_DAYS
            and tenant.status == TenantStatus.active
        ):
            tenant.status = TenantStatus.suspended
            tenant.suspended_at = now
            suspended += 1

    return {
        "flipped_overdue": len(open_overdue),
        "suspended": suspended,
        "blocked": blocked,
    }
