"""Customer-facing endpoints — `/me/*`.

The Mini-App (mobile + browser) at /me/* talks to this router. Auth is
the same JWT as the rest of the app — minted by /auth/telegram/webapp or
/auth/telegram/callback. The user is identified by `current_user`; we
match them to their `Customer` rows via `customer.telegram_id`.

Round 21.1 endpoints (this file)
--------------------------------
* `GET  /me/summary`             — totals across all installments
* `GET  /me/installments`        — list of the user's active+overdue+completed
                                   installments across **all** tenants
* `GET  /me/installments/{id}`   — single installment detail + schedule +
                                   payment history

Round 21.2-21.4 add: /me/payments/initiate, upload-receipt, payoff-quote.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import current_user
from app.db import get_db
from app.models import (
    Customer, Installment, InstallmentItem, Payment, Tenant, User,
)
from app.models.enums import InstallmentStatus, PaymentStatus

router = APIRouter(prefix="/me", tags=["customer"])


async def _my_customer_rows(db: AsyncSession, user: User) -> list[Customer]:
    """All Customer rows linked to this user via Telegram ID. One user may
    appear as a customer at multiple shops — surface them all."""
    if user.telegram_id is None:
        return []
    return (await db.execute(
        select(Customer).where(Customer.telegram_id == user.telegram_id)
    )).scalars().all()


def _money(d: Decimal | None) -> str:
    return str(d or Decimal("0"))


# ── GET /me/summary ──────────────────────────────────────────────────────

@router.get("/summary")
async def me_summary(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Total outstanding + this month due + overdue count, aggregated across
    every shop the user has bought from."""
    customers = await _my_customer_rows(db, user)
    if not customers:
        return {
            "total_outstanding":   "0",
            "due_this_month":      "0",
            "due_today":           "0",
            "overdue_count":       0,
            "installments_count":  0,
            "next_due_date":       None,
            "next_due_amount":     "0",
        }
    customer_ids = [c.id for c in customers]

    installments = (await db.execute(
        select(Installment).where(
            Installment.customer_id.in_(customer_ids),
            Installment.status.in_([
                InstallmentStatus.active, InstallmentStatus.overdue,
                InstallmentStatus.draft,
            ]),
        )
    )).scalars().all()

    today = date.today()
    month_end = today + timedelta(days=30)

    total_outstanding = sum(
        ((i.principal or Decimal("0")) - (i.paid_amount or Decimal("0"))) for i in installments
    )
    overdue_count = sum(1 for i in installments if i.status == InstallmentStatus.overdue)

    due_today = sum(
        (i.monthly_amount or Decimal("0"))
        for i in installments
        if i.next_due_date == today
    )
    due_this_month = sum(
        (i.monthly_amount or Decimal("0"))
        for i in installments
        if i.next_due_date is not None and today <= i.next_due_date <= month_end
    )

    # Find soonest next_due_date.
    upcoming = [i for i in installments if i.next_due_date is not None and i.next_due_date >= today]
    upcoming.sort(key=lambda i: i.next_due_date or date.max)
    next_due = upcoming[0] if upcoming else None

    return {
        "total_outstanding":  _money(total_outstanding),
        "due_this_month":     _money(due_this_month),
        "due_today":          _money(due_today),
        "overdue_count":      overdue_count,
        "installments_count": len(installments),
        "next_due_date":      next_due.next_due_date.isoformat() if next_due and next_due.next_due_date else None,
        "next_due_amount":    _money(next_due.monthly_amount) if next_due else "0",
    }


# ── GET /me/installments ─────────────────────────────────────────────────

@router.get("/installments")
async def list_my_installments(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,  # "open" (default) | "completed" | "all"
) -> list[dict]:
    """List the user's installments + the shop name + the most-relevant
    next-step (e.g. "Bugun to'lash kerak: 850,000 so'm")."""
    customers = await _my_customer_rows(db, user)
    if not customers:
        return []
    customer_ids = [c.id for c in customers]

    q = select(Installment).where(Installment.customer_id.in_(customer_ids))
    sf = (status_filter or "open").lower()
    if sf == "open":
        q = q.where(Installment.status.in_([
            InstallmentStatus.active, InstallmentStatus.overdue,
        ]))
    elif sf == "completed":
        q = q.where(Installment.status == InstallmentStatus.completed)
    # else "all" — no filter

    rows = (await db.execute(q.order_by(Installment.next_due_date.asc().nulls_last()))).scalars().all()

    out: list[dict] = []
    today = date.today()
    for inst in rows:
        # Look up tenant + items lazily; for the list view we just need name+logo.
        tenant = (await db.execute(select(Tenant).where(Tenant.id == inst.tenant_id))).scalar_one_or_none()
        # 1-line item summary ("iPhone 14 Pro 256GB", or "3 mahsulot" if multi)
        items = (await db.execute(
            select(InstallmentItem).where(InstallmentItem.installment_id == inst.id).limit(3)
        )).scalars().all()
        if len(items) == 0:
            item_summary = "—"
        elif len(items) == 1:
            it = items[0]
            item_summary = f"{it.product_name_snapshot}{' · ' + it.variant_label if it.variant_label else ''}"
        else:
            item_summary = f"{items[0].product_name_snapshot} +{len(items) - 1}"

        # Compute next-step nuance for the UI's "headline" row.
        next_due = inst.next_due_date
        if next_due is None:
            headline = None
        elif next_due < today:
            headline = {"kind": "overdue", "days": (today - next_due).days,
                        "amount": _money(inst.monthly_amount)}
        elif next_due == today:
            headline = {"kind": "due_today", "amount": _money(inst.monthly_amount)}
        else:
            headline = {"kind": "upcoming",
                        "days": (next_due - today).days,
                        "due_date": next_due.isoformat(),
                        "amount": _money(inst.monthly_amount)}

        out.append({
            "id":              str(inst.id),
            "tenant_id":       str(inst.tenant_id),
            "tenant_name":     tenant.name if tenant else "",
            "tenant_logo":     tenant.logo_url if tenant else None,
            "contract_number": inst.contract_number,
            "reference":       inst.reference,
            "item_summary":    item_summary,
            "principal":       _money(inst.principal),
            "paid_amount":     _money(inst.paid_amount),
            "remaining":       _money((inst.principal or Decimal("0")) - (inst.paid_amount or Decimal("0"))),
            "monthly_amount":  _money(inst.monthly_amount),
            "months":          inst.months,
            "paid_count":      inst.paid_count,
            "status":          inst.status.value,
            "next_due_date":   next_due.isoformat() if next_due else None,
            "headline":        headline,
            "start_date":      inst.start_date.isoformat() if inst.start_date else None,
        })
    return out


# ── GET /me/installments/{id} ────────────────────────────────────────────

@router.get("/installments/{installment_id}")
async def my_installment_detail(
    installment_id: UUID,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Detail view + synthesised payment schedule + payment history."""
    customers = await _my_customer_rows(db, user)
    customer_ids = {c.id for c in customers}

    inst = (await db.execute(
        select(Installment).where(Installment.id == installment_id)
    )).scalar_one_or_none()
    if inst is None or inst.customer_id not in customer_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")

    tenant = (await db.execute(select(Tenant).where(Tenant.id == inst.tenant_id))).scalar_one()
    items = (await db.execute(
        select(InstallmentItem).where(InstallmentItem.installment_id == inst.id)
    )).scalars().all()
    payments = (await db.execute(
        select(Payment)
        .where(Payment.installment_id == inst.id)
        .order_by(Payment.created_at.desc())
    )).scalars().all()

    # Build a 12-row schedule projection.
    # Mark each row's status: "paid" (covered by prior payments) / "next" /
    # "future". We use paid_count as the simple watermark.
    schedule: list[dict] = []
    cur = inst.start_date
    for i in range(1, (inst.months or 0) + 1):
        cur = cur + timedelta(days=30) if cur else cur
        if i <= (inst.paid_count or 0):
            row_status = "paid"
        elif i == (inst.paid_count or 0) + 1:
            row_status = "next"
        else:
            row_status = "future"
        schedule.append({
            "n":        i,
            "due_date": cur.isoformat() if cur else None,
            "amount":   _money(inst.monthly_amount),
            "status":   row_status,
        })

    today = date.today()
    next_due = inst.next_due_date
    headline = None
    if next_due is not None:
        if next_due < today:
            headline = {"kind": "overdue", "days": (today - next_due).days}
        elif next_due == today:
            headline = {"kind": "due_today"}
        else:
            headline = {"kind": "upcoming", "days": (next_due - today).days}

    return {
        "id":              str(inst.id),
        "tenant": {
            "id":       str(tenant.id),
            "name":     tenant.name,
            "logo":     tenant.logo_url,
            "slug":     tenant.slug,
        },
        "contract_number": inst.contract_number,
        "reference":       inst.reference,
        "status":          inst.status.value,
        "principal":       _money(inst.principal),
        "paid_amount":     _money(inst.paid_amount),
        "remaining":       _money((inst.principal or Decimal("0")) - (inst.paid_amount or Decimal("0"))),
        "monthly_amount":  _money(inst.monthly_amount),
        "total_amount":    _money(inst.total_amount),
        "down_payment":    _money(inst.down_payment),
        "months":          inst.months,
        "paid_count":      inst.paid_count,
        "start_date":      inst.start_date.isoformat() if inst.start_date else None,
        "next_due_date":   next_due.isoformat() if next_due else None,
        "headline":        headline,
        "items": [
            {
                "name":       it.product_name_snapshot,
                "variant":    it.variant_label,
                "serial":     it.serial_number,
                "qty":        it.qty,
                "unit_price": _money(it.unit_price),
                "line_total": _money(it.line_total),
            }
            for it in items
        ],
        "schedule": schedule,
        "payments": [
            {
                "id":          str(p.id),
                "amount":      _money(p.amount),
                "method":      p.method.value,
                "status":      p.status.value,
                "paid_at":     p.paid_at.isoformat() if p.paid_at else None,
                "external_ref": p.external_ref,
                "receipt_image_url": p.receipt_image_url,
            }
            for p in payments
            if p.status in (PaymentStatus.approved, PaymentStatus.pending)
        ],
    }
