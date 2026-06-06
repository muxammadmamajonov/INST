"""Owner-facing analytics (Round 24).

Six read-only aggregations over a single tenant's installments / payments:

* ``aging``             — outstanding balance bucketed by days overdue
* ``cashflow``          — approved payment inflow per period
* ``staff_performance`` — per-seller sales count / volume / commission
* ``products``          — sales broken down by brand & category
* ``ltv``               — top customers by lifetime contract value
* ``margin``            — revenue vs known cost_price → gross profit

Every function returns plain JSON-friendly dicts (Decimals are fine — the
API layer's ``jsonable_encoder`` turns them into numbers). Heavy lifting is
SQL-side; we never pull whole tables into Python.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import String, case, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Customer,
    Installment,
    InstallmentItem,
    Payment,
    Product,
    TenantSettings,
    TenantUser,
    User,
)
from app.models.enums import InstallmentStatus, PaymentMethod, PaymentStatus

ZERO = Decimal("0")
_ACTIVE = (InstallmentStatus.active, InstallmentStatus.overdue)


def _outstanding_col():
    """Remaining financed balance = principal − paid_amount (never < 0)."""
    return func.greatest(Installment.principal - Installment.paid_amount, ZERO)


# ── aging ──────────────────────────────────────────────────────────────────

async def aging(db: AsyncSession, tenant_id: UUID, *, today: date | None = None) -> dict:
    today = today or date.today()
    # Bucket by how far past-due ``next_due_date`` is. A null or future due
    # date counts as current (0-30). Boundaries expressed as dates so the
    # comparison stays index-friendly.
    b1 = today - timedelta(days=30)
    b2 = today - timedelta(days=60)
    b3 = today - timedelta(days=90)
    out = _outstanding_col()
    bucket = case(
        (Installment.next_due_date.is_(None), "b0_30"),
        (Installment.next_due_date >= b1, "b0_30"),
        (Installment.next_due_date >= b2, "b31_60"),
        (Installment.next_due_date >= b3, "b61_90"),
        else_="b90_plus",
    ).label("bucket")
    rows = (await db.execute(
        select(bucket, func.count(Installment.id), func.coalesce(func.sum(out), ZERO))
        .where(Installment.tenant_id == tenant_id, Installment.status.in_(_ACTIVE))
        .group_by(bucket)
    )).all()

    buckets: dict[str, dict[str, Any]] = {
        k: {"count": 0, "outstanding": ZERO}
        for k in ("b0_30", "b31_60", "b61_90", "b90_plus")}
    for key, cnt, amt in rows:
        buckets[key] = {"count": int(cnt), "outstanding": amt or ZERO}
    total_out = sum((b["outstanding"] for b in buckets.values()), ZERO)
    total_cnt = sum(b["count"] for b in buckets.values())
    return {
        "as_of": today.isoformat(),
        "buckets": buckets,
        "total_outstanding": total_out,
        "total_count": total_cnt,
    }


# ── cashflow ─────────────────────────────────────────────────────────────────

_TRUNC = {"day": "day", "week": "week", "month": "month"}


async def cashflow(
    db: AsyncSession, tenant_id: UUID, *,
    date_from: date, date_to: date, granularity: str = "day",
) -> dict:
    gran = _TRUNC.get(granularity, "day")
    when = func.coalesce(Payment.paid_at, Payment.approved_at, Payment.created_at)
    period = func.date_trunc(gran, when).label("period")
    rows = (await db.execute(
        select(period, func.count(Payment.id), func.coalesce(func.sum(Payment.amount), ZERO))
        .where(
            Payment.tenant_id == tenant_id,
            Payment.status == PaymentStatus.approved,
            Payment.method != PaymentMethod.late_fee,  # (#121) accrual, not cash received
            when >= datetime.combine(date_from, datetime.min.time()),
            when < datetime.combine(date_to + timedelta(days=1), datetime.min.time()),
        )
        .group_by(period)
        .order_by(period)
    )).all()
    series = [
        {"period": (p.date().isoformat() if isinstance(p, datetime) else str(p)),
         "count": int(c), "amount": a or ZERO}
        for p, c, a in rows
    ]
    return {
        "from": date_from.isoformat(),
        "to": date_to.isoformat(),
        "granularity": gran,
        "series": series,
        "total": sum((s["amount"] for s in series), ZERO),
    }


# ── staff performance ────────────────────────────────────────────────────────

async def staff_performance(db: AsyncSession, tenant_id: UUID) -> dict:
    settings = (await db.execute(
        select(TenantSettings.commission_rate_pct).where(TenantSettings.tenant_id == tenant_id)
    )).scalar_one_or_none()
    default_rate = settings if settings is not None else ZERO

    rows = (await db.execute(
        select(
            Installment.sold_by_user_id,
            func.count(Installment.id),
            func.coalesce(func.sum(Installment.total_amount), ZERO),
        )
        .where(Installment.tenant_id == tenant_id,
               Installment.status != InstallmentStatus.cancelled)
        .group_by(Installment.sold_by_user_id)
    )).all()

    # Resolve names + per-staff overrides in one pass.
    overrides: dict[UUID, Decimal | None] = {
        user_id: rate
        for user_id, rate in (await db.execute(
            select(TenantUser.user_id, TenantUser.commission_rate_pct)
            .where(TenantUser.tenant_id == tenant_id)
        )).all()
    }
    names: dict[UUID, str] = {
        uid: name
        for uid, name in (await db.execute(
            select(User.id, func.coalesce(User.first_name, User.telegram_username, cast(User.id, String)))
            .join(TenantUser, TenantUser.user_id == User.id)
            .where(TenantUser.tenant_id == tenant_id)
        )).all()
    }

    staff: list[dict[str, Any]] = []
    for uid, cnt, volume in rows:
        rate = (overrides.get(uid) if uid else None)
        rate = rate if rate is not None else default_rate
        commission = (volume or ZERO) * (rate / Decimal("100"))
        staff.append({
            "user_id": str(uid) if uid else None,
            "name": names.get(uid, "—") if uid else "—",
            "sales_count": int(cnt),
            "volume": volume or ZERO,
            "commission_rate_pct": rate,
            "commission": commission,
        })
    staff.sort(key=lambda s: s["volume"], reverse=True)
    return {
        "default_rate_pct": default_rate,
        "staff": staff,
        "total_volume": sum((s["volume"] for s in staff), ZERO),
        "total_commission": sum((s["commission"] for s in staff), ZERO),
    }


# ── products ──────────────────────────────────────────────────────────────────

async def products(db: AsyncSession, tenant_id: UUID) -> dict:
    brand = func.coalesce(Product.brand, "—").label("brand")
    category = func.coalesce(Product.category, "—").label("category")
    rows = (await db.execute(
        select(
            brand, category,
            func.coalesce(func.sum(InstallmentItem.qty), 0),
            func.coalesce(func.sum(InstallmentItem.line_total), ZERO),
        )
        .select_from(InstallmentItem)
        .join(Installment, Installment.id == InstallmentItem.installment_id)
        .outerjoin(Product, Product.id == InstallmentItem.product_id)
        .where(Installment.tenant_id == tenant_id,
               Installment.status != InstallmentStatus.cancelled)
        .group_by(brand, category)
        .order_by(func.sum(InstallmentItem.line_total).desc())
    )).all()
    items = [
        {"brand": b, "category": c, "qty": int(q), "revenue": rev or ZERO}
        for b, c, q, rev in rows
    ]
    return {
        "rows": items,
        "total_revenue": sum((i["revenue"] for i in items), ZERO),
        "total_qty": sum(i["qty"] for i in items),
    }


# ── customer LTV ──────────────────────────────────────────────────────────────

async def ltv(db: AsyncSession, tenant_id: UUID, *, limit: int = 20) -> dict:
    rows = (await db.execute(
        select(
            Customer.id, Customer.full_name, Customer.phone,
            func.count(Installment.id),
            func.coalesce(func.sum(Installment.total_amount), ZERO),
            func.coalesce(func.sum(Installment.paid_amount), ZERO),
        )
        .join(Installment, Installment.customer_id == Customer.id)
        .where(Installment.tenant_id == tenant_id,
               Installment.status != InstallmentStatus.cancelled)
        .group_by(Customer.id, Customer.full_name, Customer.phone)
        .order_by(func.sum(Installment.total_amount).desc())
        .limit(limit)
    )).all()
    return {
        "limit": limit,
        "customers": [
            {"customer_id": str(cid), "name": name, "phone": phone,
             "contracts": int(cnt), "lifetime_value": total or ZERO, "paid": paid or ZERO}
            for cid, name, phone, cnt, total, paid in rows
        ],
    }


# ── margin ──────────────────────────────────────────────────────────────────

async def margin(db: AsyncSession, tenant_id: UUID) -> dict:
    # Revenue across all sold items; cost only where the linked product has a
    # known cost_price (items without a product or cost contribute 0 cost and
    # are counted separately so the owner knows coverage).
    revenue = func.coalesce(func.sum(InstallmentItem.line_total), ZERO)
    cost = func.coalesce(
        func.sum(case((Product.cost_price.isnot(None),
                       Product.cost_price * InstallmentItem.qty), else_=ZERO)), ZERO)
    known = func.coalesce(
        func.sum(case((Product.cost_price.isnot(None), InstallmentItem.qty), else_=0)), 0)
    total_qty = func.coalesce(func.sum(InstallmentItem.qty), 0)
    row = (await db.execute(
        select(revenue, cost, known, total_qty)
        .select_from(InstallmentItem)
        .join(Installment, Installment.id == InstallmentItem.installment_id)
        .outerjoin(Product, Product.id == InstallmentItem.product_id)
        .where(Installment.tenant_id == tenant_id,
               Installment.status != InstallmentStatus.cancelled)
    )).one()
    rev, cst, known_qty, all_qty = row
    rev = rev or ZERO
    cst = cst or ZERO
    profit = rev - cst
    return {
        "revenue": rev,
        "cost_known": cst,
        "gross_profit": profit,
        "margin_pct": (profit / rev * Decimal("100")) if rev else ZERO,
        "qty_with_cost": int(known_qty or 0),
        "qty_total": int(all_qty or 0),
    }
