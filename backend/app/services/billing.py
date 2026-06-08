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
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Installment, Invoice, Plan, Tenant, TenantBalanceTxn
from app.models.enums import (
    InstallmentStatus,
    InvoiceStatus,
    TenantStatus,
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
    plan: Plan, active_count: int, *,
    price_monthly: int | None = None,
    contract_overage: dict | None = None,
    included_contracts: int | None = "__plan__",  # type: ignore[assignment]
) -> tuple[Decimal, dict]:
    """Subscription + overage math for one period.

    ``amount = base monthly + (active contracts above the included quota) ×
    per-contract overage``. Flex (included = 0) bills every active contract;
    unlimited plans (included = None) never add contract overage. No plan-name
    hardcoding — behaviour comes from the limit + overage config. Per-tenant
    overrides may pass ``price_monthly`` / ``contract_overage`` / ``included``.
    """
    base = Decimal(price_monthly if price_monthly is not None else (plan.price_monthly or 0))
    lines = [{
        "label": f"{plan.name_uz} — oylik obuna",
        "qty": 1, "unit_price": str(base), "total": str(base),
    }]
    total = base

    included = plan.max_active_installments if included_contracts == "__plan__" else included_contracts
    ov = contract_overage if contract_overage is not None else (plan.overage or {}).get("contract")
    ov = ov or {}
    if ov.get("enabled") and str(ov.get("mode")) == "soft" and included is not None:
        extra = max(0, active_count - int(included))
        if extra:
            unit = Decimal(ov.get("price") or 0)
            amt = (unit * extra).quantize(Decimal("0.01"))
            lines.append({
                "label": "Qo'shimcha faol shartnomalar",
                "qty": extra, "unit_price": str(unit), "total": str(amt),
            })
            total += amt

    return total.quantize(Decimal("0.01")), {"lines": lines, "model": "subscription_overage"}


async def _plan_for(db: AsyncSession, code: str) -> Plan | None:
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


async def next_invoice_number(db: AsyncSession, year: int) -> str:
    """Gapless sequential invoice number for ``year`` (e.g. "2026-000001").

    Bumped by an atomic upsert-increment inside the caller's transaction, so it
    serializes concurrent issuers and a rollback leaves no gap (see
    SequenceCounter). The human format is subject to the [LEGAL_REVIEW] sign-off.
    """
    seq = (await db.execute(
        text(
            "INSERT INTO sequence_counters (name, value) VALUES (:n, 1) "
            "ON CONFLICT (name) DO UPDATE SET value = sequence_counters.value + 1 "
            "RETURNING value"
        ),
        {"n": f"invoice:{year}"},
    )).scalar_one()
    return f"{year}-{int(seq):06d}"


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
    if tenant.plan_code == "trial":
        return None

    today = (issued_at or datetime.now(UTC)).date()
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

    from app.services.plan_limits import effective_config
    cfg = await effective_config(db, tenant)
    if cfg.plan is None:
        log.warning("billing: no active plan %s for tenant %s",
                    tenant.plan_code, tenant.id)
        return None

    active_count = await active_installment_count(db, tenant.id)
    c_ov = cfg.overage.get("contract") or {}
    amount, line_items = compute_amount(
        cfg.plan, active_count,
        price_monthly=cfg.price_monthly,
        contract_overage=c_ov,
        included_contracts=cfg.limits.get("contract"),
    )

    issued = issued_at or datetime.now(UTC)
    inv = Invoice(
        tenant_id=tenant.id,
        plan_code=tenant.plan_code,
        invoice_number=await next_invoice_number(db, issued.year),
        period_start=period_start,
        period_end=period_end,
        active_installments_count=active_count,
        unit_price=(c_ov.get("price") if c_ov.get("enabled") else None),
        amount=amount,
        status=InvoiceStatus.open,
        line_items=line_items,
        issued_at=issued,
        due_at=issued + timedelta(days=DUE_NET_DAYS),
    )
    db.add(inv)
    # (#196) The tenant now has a billed (paid) subscription — award any pending
    # referral to whoever referred this owner. Idempotent + gated (dormant unless the
    # referral programme is enabled), so it's a cheap early-return that moves no money
    # otherwise, and never double-pays (at most one Referral per referee tenant).
    from app.services.referral import maybe_award_referral_conversion
    await maybe_award_referral_conversion(db, tenant)
    # (#246) Apply any prepaid balance to this + prior open invoices, so a tenant who
    # paid (the R37 Click/Payme top-up) isn't dunned. Flush so the new invoice is
    # visible to the settle query.
    await db.flush()
    await settle_invoices_from_balance(db, tenant)
    return inv


async def settle_invoices_from_balance(db: AsyncSession, tenant: Tenant) -> int:
    """(#246) Apply the tenant's prepaid balance to its OPEN/OVERDUE invoices, oldest
    first — marking each ``paid`` and deducting the amount — so paying via Click/Payme
    (the R37 balance top-up) actually clears invoices and stops the dunning ladder.
    Returns the count settled. Whole-invoice only (no partial payments): settles while
    the balance fully covers the next invoice. The caller commits."""
    bal = tenant.balance or Decimal("0")
    if bal <= 0:
        return 0
    invoices = (await db.execute(
        select(Invoice).where(
            Invoice.tenant_id == tenant.id,
            Invoice.status.in_([InvoiceStatus.open, InvoiceStatus.overdue]),
        ).order_by(Invoice.period_start.asc())
    )).scalars().all()
    settled = 0
    now = datetime.now(UTC)
    for inv in invoices:
        if bal < inv.amount:
            break
        bal -= inv.amount
        inv.status = InvoiceStatus.paid
        inv.paid_at = now
        inv.payment_method = inv.payment_method or "balance"
        db.add(TenantBalanceTxn(
            tenant_id=tenant.id, amount=-inv.amount, kind="invoice_settlement",
            note=f"Invoice {inv.invoice_number}", balance_after=bal,
            created_by_user_id=None,
        ))
        settled += 1
    tenant.balance = bal
    return settled


# ── plan-change suggestion ───────────────────────────────────────────────────

async def projected_monthly(db: AsyncSession, tenant: Tenant) -> dict | None:
    """Current projected monthly charge (base + contract overage) for the tenant,
    plus a per-contract breakdown. ``None`` for trial tenants."""
    from app.services.plan_limits import effective_config
    cfg = await effective_config(db, tenant)
    if cfg.plan is None:
        return None
    active_count = await active_installment_count(db, tenant.id)
    c_ov = cfg.overage.get("contract") or {}
    amount, line_items = compute_amount(
        cfg.plan, active_count,
        price_monthly=cfg.price_monthly,
        contract_overage=c_ov,
        included_contracts=cfg.limits.get("contract"),
    )
    return {
        "amount": str(amount),
        "active_count": active_count,
        "included_contracts": cfg.limits.get("contract"),
        "contract_overage_price": int(c_ov.get("price") or 0) if c_ov.get("enabled") else None,
        "line_items": line_items,
    }


async def suggest_upgrade(db: AsyncSession, tenant: Tenant) -> dict | None:
    """If the tenant's projected monthly cost (with overage) exceeds a higher,
    public, fixed-price plan that would cover their current usage, recommend it.

    Generic — no plan-name hardcoding. Returns the cheapest qualifying plan.
    """
    proj = await projected_monthly(db, tenant)
    if proj is None:
        return None
    projected = Decimal(proj["amount"])
    active_count = int(proj["active_count"])

    plans = (await db.execute(
        select(Plan).where(
            Plan.is_active.is_(True), Plan.is_public.is_(True),
            Plan.is_contact_sales.is_(False),
        ).order_by(Plan.price_monthly)
    )).scalars().all()

    best: Plan | None = None
    for p in plans:
        if p.code == tenant.plan_code:
            continue
        price = Decimal(p.price_monthly or 0)
        # Only recommend a plan that is cheaper than the current projection and
        # whose included contract quota covers current usage (no overage needed).
        covers = p.max_active_installments is None or active_count <= p.max_active_installments
        if price < projected and covers and (best is None or price < Decimal(best.price_monthly or 0)):
            best = p
    if best is None:
        return None
    return {
        "to_plan": best.code,
        "to_plan_name": best.name_uz,
        "current_projected": str(projected.quantize(Decimal("0.01"))),
        "plan_price": str(Decimal(best.price_monthly or 0).quantize(Decimal("0.01"))),
        "message": "Siz uchun Business yoki Pro tarifiga o'tish foydaliroq bo'lishi mumkin.",
    }


# Back-compat alias (the tenant billing endpoint historically imported this).
suggest_custom_switch = suggest_upgrade


# ── cron entry points ────────────────────────────────────────────────────────

async def run_billing_cycle(db: AsyncSession, *, today: date | None = None) -> int:
    """Issue this month's invoice for every billable tenant. Returns count."""
    today = today or date.today()
    period_start, period_end = _period_bounds(today)
    tenants = (await db.execute(
        select(Tenant).where(
            Tenant.plan_code != "trial",
            Tenant.status.in_([TenantStatus.active, TenantStatus.suspended]),
        )
    )).scalars().all()

    issued = 0
    for t in tenants:
        try:
            inv = await generate_invoice(
                db, t, period_start=period_start, period_end=period_end,
            )
            if inv is not None:
                # Commit per tenant so the unique(tenant, period) constraint
                # only rolls back this one tenant on a duplicate, not the cycle.
                await db.commit()
                issued += 1
        except IntegrityError:
            # Another run already issued this tenant's invoice for the period.
            await db.rollback()
    return issued


async def run_dunning(db: AsyncSession, *, now: datetime | None = None) -> dict:
    """Advance overdue invoices and suspend/block delinquent tenants.

    Returns a small summary dict for logging. Idempotent — safe to run daily.
    """
    now = now or datetime.now(UTC)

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
