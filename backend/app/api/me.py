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

from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import and_, case, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ratelimit import payment_init_limit
from app.core.security import current_user
from app.db import get_db
from app.models import (
    Customer,
    Installment,
    InstallmentItem,
    Notification,
    Payment,
    Tenant,
    User,
)
from app.models.enums import InstallmentStatus, PaymentStatus

router = APIRouter(prefix="/me", tags=["customer"])


@router.get("/notifications")
async def my_notifications(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 30,
) -> dict:
    """The signed-in user's recent in-app notifications (reminders, payment
    approvals, broadcasts) + unread count."""
    rows = (await db.execute(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(min(limit, 100))
    )).scalars().all()
    unread = (await db.execute(
        select(func.count(Notification.id)).where(
            Notification.user_id == user.id, Notification.read_at.is_(None),
        )
    )).scalar_one()
    return {
        "unread": int(unread or 0),
        "items": [
            {
                "id": str(n.id),
                "kind": n.kind,
                "title": n.title,
                "body": n.body,
                "link": n.link,
                "read": n.read_at is not None,
                "created_at": n.created_at.isoformat(),
            }
            for n in rows
        ],
    }


@router.post("/notifications/read")
async def mark_notifications_read(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Mark all of the user's unread notifications as read."""
    await db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(UTC))
    )
    await db.commit()
    return {"ok": True}


async def _my_customer_rows(db: AsyncSession, user: User) -> list[Customer]:
    """All Customer rows linked to this user via Telegram ID. One user may
    appear as a customer at multiple shops — surface them all."""
    if user.telegram_id is None:
        return []
    return list((await db.execute(
        select(Customer).where(Customer.telegram_id == user.telegram_id)
    )).scalars().all())


def _money(d: Decimal | None) -> str:
    return str(d or Decimal("0"))


# ── GET /me/privacy/export · POST /me/privacy/erasure-request (#248) ───────

@router.get("/privacy/export")
async def my_data_export(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """(#248) Right-to-access: the signed-in person's own data across every shop they
    are a customer of. Reuses privacy.export_customer (#167) per record."""
    from app.services.privacy import export_customer
    customers = await _my_customer_rows(db, user)
    return {
        "exported_at": datetime.now(UTC).isoformat(),
        "subject": {
            "telegram_id": user.telegram_id,
            "first_name": user.first_name,
            "phone": user.phone,
        },
        "shops": [await export_customer(db, c) for c in customers],
    }


@router.post("/privacy/erasure-request")
async def my_erasure_request(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """(#248) Right-to-erasure REQUEST. Does NOT erase — erasure is irreversible and the
    shop must keep statutory financial records — so this logs the request + notifies each
    shop's owner(s), who action it via the existing customer-delete flow (which purges
    KYC/receipt media, #172)."""
    from app.models import TenantUser
    from app.models.enums import TenantRole
    from app.services import audit
    customers = await _my_customer_rows(db, user)
    for c in customers:
        await audit.record(
            db, action="customer.erasure_requested", tenant_id=c.tenant_id,
            actor_user_id=user.id, entity_type="customer", entity_id=str(c.id),
            after={"requested_by": "customer_self_service"},
        )
        owner_ids = (await db.execute(
            select(TenantUser.user_id).where(
                TenantUser.tenant_id == c.tenant_id, TenantUser.role == TenantRole.owner,
            )
        )).scalars().all()
        for oid in owner_ids:
            db.add(Notification(
                user_id=oid, kind="erasure_request",
                title="Ma'lumotni o'chirish so'rovi",
                body=f"{c.full_name} o'z shaxsiy ma'lumotlarini o'chirishni so'radi.",
                link=f"/tenant/customers/{c.id}",
            ))
    await db.commit()
    return {"requested": len(customers)}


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

    today = date.today()
    month_end = today + timedelta(days=30)
    active_states = [
        InstallmentStatus.active, InstallmentStatus.overdue, InstallmentStatus.draft,
    ]
    base = (
        Installment.customer_id.in_(customer_ids),
        Installment.status.in_(active_states),
    )

    # (#78) Aggregate in SQL instead of loading every installment into memory —
    # a customer with thousands of contracts across shops would otherwise OOM.
    total_outstanding, overdue_count, due_today, due_this_month, installments_count = (
        await db.execute(
            select(
                func.coalesce(func.sum(
                    func.coalesce(Installment.principal, 0)
                    - func.coalesce(Installment.paid_amount, 0)
                ), 0),
                func.coalesce(func.sum(
                    case((Installment.status == InstallmentStatus.overdue, 1), else_=0)
                ), 0),
                func.coalesce(func.sum(
                    case((Installment.next_due_date == today, Installment.monthly_amount), else_=0)
                ), 0),
                func.coalesce(func.sum(case(
                    (and_(Installment.next_due_date >= today,
                          Installment.next_due_date <= month_end), Installment.monthly_amount),
                    else_=0,
                )), 0),
                func.count(Installment.id),
            ).where(*base)
        )
    ).one()

    nxt = (await db.execute(
        select(Installment.next_due_date, Installment.monthly_amount).where(
            *base,
            Installment.next_due_date.is_not(None),
            Installment.next_due_date >= today,
        ).order_by(Installment.next_due_date.asc()).limit(1)
    )).first()

    return {
        "total_outstanding":  _money(total_outstanding),
        "due_this_month":     _money(due_this_month),
        "due_today":          _money(due_today),
        "overdue_count":      int(overdue_count or 0),
        "installments_count": int(installments_count or 0),
        "next_due_date":      nxt[0].isoformat() if nxt and nxt[0] else None,
        "next_due_amount":    _money(nxt[1]) if nxt else "0",
    }


# ── GET /me/installments ─────────────────────────────────────────────────

@router.get("/installments")
async def list_my_installments(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,  # "open" (default) | "completed" | "all"
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=100_000),
) -> list[dict]:
    """List the user's installments + the shop name + the most-relevant
    next-step. Bounded + batched (#78): page size is capped and the per-row
    tenant/item lookups collapse into two IN queries (was 1+2N)."""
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

    rows = (await db.execute(
        q.order_by(Installment.next_due_date.asc().nulls_last(), Installment.id.asc())
        .offset(offset).limit(limit)
    )).scalars().all()
    if not rows:
        return []

    # (#78) Batch the per-row lookups (was 1+2N): one query for tenants, one for items.
    tenants = {
        t.id: t for t in (await db.execute(
            select(Tenant).where(Tenant.id.in_({inst.tenant_id for inst in rows}))
        )).scalars()
    }
    items_by_inst: dict[UUID, list[InstallmentItem]] = {}
    for it in (await db.execute(
        select(InstallmentItem)
        .where(InstallmentItem.installment_id.in_([inst.id for inst in rows]))
        .order_by(InstallmentItem.installment_id)
    )).scalars():
        items_by_inst.setdefault(it.installment_id, []).append(it)

    out: list[dict] = []
    today = date.today()
    for inst in rows:
        tenant = tenants.get(inst.tenant_id)
        items = items_by_inst.get(inst.id, [])[:3]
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
    settings = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == inst.tenant_id)
    )).scalar_one_or_none()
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
            "address":  settings.address if settings else None,
            "phone":    (settings.contact_phone if settings else None) or tenant.contact_phone,
            "telegram": settings.contact_telegram if settings else None,
            "hours":    (settings.business_hours if settings else None) or None,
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
            and p.method != PaymentMethod.late_fee  # (#121) accrual, not a payment the customer made
        ],
    }


# ╭─────────────────────────────────────────────────────────────────────╮
# │ Round 21.2 — payment initiation + status polling                    │
# ╰─────────────────────────────────────────────────────────────────────╯

from urllib.parse import urlencode

from pydantic import BaseModel, Field

from app.config import settings as app_settings
from app.models import TenantSettings
from app.models.enums import PaymentMethod


class InitiatePaymentIn(BaseModel):
    installment_id: UUID
    amount: Decimal = Field(gt=0, decimal_places=2, max_digits=14)
    method: str = Field(pattern=r"^(click|payme|cash)$")


class InitiatePaymentOut(BaseModel):
    payment_id: str
    method: str
    pay_url: str | None = None
    deep_link: str | None = None
    expires_in_seconds: int = 600


def _build_click_url(*, service_id: str, merchant_id: str, amount: Decimal,
                     payment_id: str, return_url: str) -> str:
    qs = urlencode({
        "service_id":         service_id,
        "merchant_id":        merchant_id,
        "amount":             str(amount.quantize(Decimal("0.01"))),
        "transaction_param":  payment_id,
        "return_url":         return_url,
    })
    return f"https://my.click.uz/services/pay?{qs}"


def _build_payme_url(*, merchant_id: str, amount: Decimal, installment_id: str,
                     return_url: str) -> str:
    """Payme checkout deep-link.

    Payme expects a base64'd `;`-joined param string. We build the canonical
    "ac.installment_id=...;a=<tiyin>;m=<merchant>;c=<return>" payload and
    base64-encode it, then prefix `https://checkout.paycom.uz/`.
    """
    import base64
    amount_tiyin = int((amount * Decimal(100)).to_integral_value())
    payload = (
        f"m={merchant_id};"
        f"ac.installment_id={installment_id};"
        f"a={amount_tiyin};"
        f"c={return_url}"
    )
    return "https://checkout.paycom.uz/" + base64.b64encode(payload.encode()).decode()


@router.post("/payments/initiate", response_model=InitiatePaymentOut, dependencies=[payment_init_limit()])
async def initiate_payment(
    body: InitiatePaymentIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> InitiatePaymentOut:
    """Mint a pending Payment + return the right deep-link for the chosen
    method. Customer's wallet app (Click/Payme) then drives the flow until
    the provider webhook flips the Payment to approved.

    For `cash`, we don't create a Payment row yet — Round 21.3 receipt
    upload is the next step. Returns an empty deep-link so the frontend
    forwards to the upload flow.
    """
    customers = await _my_customer_rows(db, user)
    customer_ids = {c.id for c in customers}

    inst = (await db.execute(
        select(Installment).where(Installment.id == body.installment_id)
    )).scalar_one_or_none()
    if inst is None or inst.customer_id not in customer_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    if inst.status in (InstallmentStatus.completed, InstallmentStatus.cancelled):
        raise HTTPException(status.HTTP_409_CONFLICT, "installment_closed")
    # Don't let a customer charge more than they owe.
    remaining = (inst.principal or Decimal("0")) - (inst.paid_amount or Decimal("0"))
    if body.amount > remaining:
        raise HTTPException(status.HTTP_409_CONFLICT, "amount_exceeds_remaining")

    # For online providers we need the tenant's merchant creds.
    tsettings = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == inst.tenant_id)
    )).scalar_one_or_none()

    if body.method == "cash":
        # No row yet — the receipt-upload endpoint creates the pending row
        # with the file attached. Frontend forwards to upload UI.
        return InitiatePaymentOut(
            payment_id="",
            method="cash",
            pay_url=None,
            deep_link=None,
        )

    customer = next(iter(c for c in customers if c.id == inst.customer_id))
    payment = Payment(
        tenant_id=inst.tenant_id,
        installment_id=inst.id,
        customer_id=customer.id,
        amount=body.amount,
        method=PaymentMethod(body.method),
        status=PaymentStatus.pending,
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)

    return_url = f"{app_settings.frontend_url.rstrip('/')}/uz/me/installments/{inst.id}"
    if body.method == "click":
        if not (tsettings and tsettings.click_service_id and tsettings.click_merchant_id):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "click_not_configured — do'kon Click hisobini sozlamagan",
            )
        pay_url = _build_click_url(
            service_id=tsettings.click_service_id,
            merchant_id=tsettings.click_merchant_id,
            amount=body.amount,
            payment_id=str(payment.id),
            return_url=return_url,
        )
        return InitiatePaymentOut(payment_id=str(payment.id), method="click", pay_url=pay_url, deep_link=pay_url)
    if body.method == "payme":
        if not (tsettings and tsettings.payme_merchant_id):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "payme_not_configured — do'kon Payme hisobini sozlamagan",
            )
        pay_url = _build_payme_url(
            merchant_id=tsettings.payme_merchant_id,
            amount=body.amount,
            installment_id=str(inst.id),
            return_url=return_url,
        )
        return InitiatePaymentOut(payment_id=str(payment.id), method="payme", pay_url=pay_url, deep_link=pay_url)

    raise HTTPException(status.HTTP_400_BAD_REQUEST, "unknown_method")


@router.get("/payments/{payment_id}/status")
async def payment_status(
    payment_id: UUID,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Polling endpoint — the Mini-App calls this every few seconds after
    forwarding the user to the provider. Returns 404 if the user isn't
    the customer on the underlying installment."""
    customers = await _my_customer_rows(db, user)
    customer_ids = {c.id for c in customers}

    pay = (await db.execute(select(Payment).where(Payment.id == payment_id))).scalar_one_or_none()
    if pay is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "payment_not_found")
    if pay.customer_id not in customer_ids:
        # (#89) Uniform 404 (as the docstring says) — don't reveal to a non-owner
        # that the payment exists.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "payment_not_found")
    return {
        "id":          str(pay.id),
        "status":      pay.status.value,
        "method":      pay.method.value,
        "amount":      _money(pay.amount),
        "paid_at":     pay.paid_at.isoformat() if pay.paid_at else None,
        "external_ref": pay.external_ref,
    }


@router.get("/installments/{installment_id}/payment-methods")
async def list_payment_methods(
    installment_id: UUID,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Which methods are available for this customer + installment?
    Driven by tenant_settings.payment_methods + the presence of credentials
    for online providers."""
    customers = await _my_customer_rows(db, user)
    customer_ids = {c.id for c in customers}
    inst = (await db.execute(select(Installment).where(Installment.id == installment_id))).scalar_one_or_none()
    if inst is None or inst.customer_id not in customer_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    s = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == inst.tenant_id)
    )).scalar_one_or_none()
    enabled = (s.payment_methods if s else {}) or {}
    methods = []
    if enabled.get("click") and s and s.click_service_id and s.click_merchant_id:
        methods.append({"method": "click", "label": "Click", "online": True})
    if enabled.get("payme") and s and s.payme_merchant_id:
        methods.append({"method": "payme", "label": "Payme", "online": True})
    # cash is always offered — Round 21.3 receipt upload covers it
    if enabled.get("cash", True):
        methods.append({"method": "cash", "label": "Naqd", "online": False})
    return {"methods": methods, "card_instructions": s.card_payment_instructions if s else None}


# ╭─────────────────────────────────────────────────────────────────────╮
# │ Round 21.3 — receipt photo upload (cash flow)                       │
# ╰─────────────────────────────────────────────────────────────────────╯

from fastapi import File, Form, UploadFile

# Allowlist + 6 MB cap — photos of a printed receipt rarely exceed 2 MB,
# and the cap stops accidental video uploads.
RECEIPT_MAX_BYTES = 6 * 1024 * 1024
RECEIPT_ALLOWED_TYPES = {"image/jpeg", "image/png", "image/heic", "image/webp", "application/pdf"}


@router.post("/payments/upload-receipt", dependencies=[payment_init_limit()])
async def upload_receipt(
    background: BackgroundTasks,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    installment_id: Annotated[UUID, Form()],
    amount: Annotated[Decimal, Form()],
    file: Annotated[UploadFile, File()],
) -> dict:
    """Cash flow: customer uploads a chek photo + amount. We:

    1. Validate access + content type + size
    2. Persist the file via Supabase Storage if configured (env vars
       SUPABASE_* set), else fall back to a data: URL embedded in
       receipt_image_url. The latter is fine for MVP since photos are
       ~few hundred KB and the table is per-tenant scoped.
    3. Create a Payment(pending) row referencing the URL
    4. Notify the tenant owner via Telegram so they can approve

    Tenant approves via the existing `/tenant/payments/{id}/approve`
    endpoint (Round 17.4 — already wired).
    """
    from app.services.notifications import notify_tenant_target_bg

    if file.content_type not in RECEIPT_ALLOWED_TYPES:
        raise HTTPException(
            status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            f"unsupported_type: {file.content_type}",
        )

    customers = await _my_customer_rows(db, user)
    customer_ids = {c.id for c in customers}
    inst = (await db.execute(
        select(Installment).where(Installment.id == installment_id)
    )).scalar_one_or_none()
    if inst is None or inst.customer_id not in customer_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    if amount <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "amount_invalid")
    remaining = (inst.principal or Decimal("0")) - (inst.paid_amount or Decimal("0"))
    if amount > remaining:
        raise HTTPException(status.HTTP_409_CONFLICT, "amount_exceeds_remaining")

    # Read the file bytes — capped read.
    content = await file.read(RECEIPT_MAX_BYTES + 1)
    if len(content) > RECEIPT_MAX_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "file_too_large")

    # Persist the bytes in receipt_blobs and get back a short signed URL.
    receipt_url = await _store_receipt(
        db, content, file.content_type or "image/jpeg", tenant_id=inst.tenant_id,
    )

    customer = next(c for c in customers if c.id == inst.customer_id)
    payment = Payment(
        tenant_id=inst.tenant_id,
        installment_id=inst.id,
        customer_id=customer.id,
        amount=amount,
        method=PaymentMethod.cash,
        status=PaymentStatus.pending,
        receipt_image_url=receipt_url,
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)

    # Notify the tenant owner in the BACKGROUND — the customer gets an instant
    # response instead of waiting on the owner's Telegram round-trip(s).
    approve_url = f"{app_settings.frontend_url.rstrip('/')}/uz/tenant/installments"
    background.add_task(
        notify_tenant_target_bg,
        tenant_id=inst.tenant_id,
        kind="receipt.uploaded",
        title="📸 Yangi chek",
        body=(
            f"{customer.full_name or 'Mijoz'} {amount:,.0f} so'm chek yubordi.\n"
            f"Shartnoma: {inst.contract_number or inst.id}\n"
            f"Tasdiqlash: {approve_url}"
        ),
    )

    return {
        "payment_id":         str(payment.id),
        "status":             payment.status.value,
        "receipt_image_url":  receipt_url,
    }


async def _store_receipt(
    db: AsyncSession, content: bytes, content_type: str, *, tenant_id: UUID,
) -> str:
    """Persist receipt bytes and return a short, signed capability URL
    (``/api/receipts/<id>?s=<hmac>``) that the receipt-serve endpoint authorizes.
    Keeps the bytes off the hot ``payments`` row, so payment lists stay light and
    the image loads lazily only when rendered.

    (#96) When an object store is configured the bytes go to a private bucket and
    only the key is kept in Postgres; otherwise they stay in ``receipt_blobs.data``
    (the default). Upload happens before the row is persisted, so a rolled-back
    payment leaves at most an orphan object (reconcilable), never a broken row."""
    from app.services.media import store_receipt

    # (#114) Receipts are sanitized (image EXIF/GPS stripped, PDFs magic-validated)
    # and stored privately by the shared helper — same path as tenant top-ups (#115).
    return await store_receipt(db, content, content_type, tenant_id=tenant_id)


# ╭─────────────────────────────────────────────────────────────────────╮
# │ Round 21.4 — early payoff quote + execute                            │
# ╰─────────────────────────────────────────────────────────────────────╯


@router.get("/installments/{installment_id}/payoff-quote")
async def payoff_quote(
    installment_id: UUID,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Compute how much the customer would pay to close this installment
    today, including any early-payoff discount the tenant has configured.

    Quote elements:
      remaining_principal      — what's owed
      discount_pct             — tenant's `early_payoff_discount_pct`
      discount_amount          — flat amount knocked off
      payoff_amount            — what customer actually pays
      savings_vs_schedule      — sum of remaining scheduled monthly
                                 amounts minus payoff_amount; helps the
                                 UI render "Siz X so'm tejaysiz"
    """
    customers = await _my_customer_rows(db, user)
    customer_ids = {c.id for c in customers}
    inst = (await db.execute(
        select(Installment).where(Installment.id == installment_id)
    )).scalar_one_or_none()
    if inst is None or inst.customer_id not in customer_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    if inst.status in (InstallmentStatus.completed, InstallmentStatus.cancelled):
        raise HTTPException(status.HTTP_409_CONFLICT, "installment_closed")

    ts = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == inst.tenant_id)
    )).scalar_one_or_none()
    discount_pct = (
        ts.early_payoff_discount_pct if ts and getattr(ts, "early_payoff_discount_pct", None) is not None
        else Decimal("0")
    )

    remaining_principal = (inst.principal or Decimal("0")) - (inst.paid_amount or Decimal("0"))
    discount_amount = (remaining_principal * discount_pct / Decimal(100)).quantize(Decimal("0.01"))
    payoff_amount = (remaining_principal - discount_amount).quantize(Decimal("0.01"))

    months_left = max(0, (inst.months or 0) - (inst.paid_count or 0))
    scheduled_total = ((inst.monthly_amount or Decimal("0")) * Decimal(months_left)).quantize(Decimal("0.01"))
    savings = (scheduled_total - payoff_amount).quantize(Decimal("0.01"))

    return {
        "installment_id":     str(inst.id),
        "remaining_principal": _money(remaining_principal),
        "discount_pct":        str(discount_pct),
        "discount_amount":     _money(discount_amount),
        "payoff_amount":       _money(payoff_amount),
        "scheduled_total":     _money(scheduled_total),
        "savings_vs_schedule": _money(savings if savings > 0 else Decimal("0")),
        "months_left":         months_left,
    }


class PayoffExecuteIn(BaseModel):
    method: str = Field(pattern=r"^(click|payme|cash)$")


@router.post("/installments/{installment_id}/payoff", response_model=InitiatePaymentOut, dependencies=[payment_init_limit()])
async def execute_payoff(
    installment_id: UUID,
    body: PayoffExecuteIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> InitiatePaymentOut:
    """Initiate a payment for the *exact* payoff_amount; on settlement the
    installment closes.

    (#108) Before initiating, persist the early-payoff discount on the
    installment. Otherwise the customer pays ``principal - discount`` and
    ``recompute_state`` — which closes a loan at ``paid >= principal`` — never
    flips it to completed, leaving a residual balance equal to the discount and
    resuming overdue reminders/late fees on a loan they were told they paid off.
    Recording ``payoff_discount_amount`` lowers the settlement threshold so the
    webhook that applies this payment closes the loan.
    """
    quote = await payoff_quote(installment_id, user, db)
    discount = Decimal(quote["discount_amount"])
    if discount > 0:
        inst = (await db.execute(
            select(Installment).where(Installment.id == installment_id)
        )).scalar_one_or_none()
        if inst is not None:
            inst.payoff_discount_amount = discount
            await db.commit()
    return await initiate_payment(
        InitiatePaymentIn(
            installment_id=installment_id,
            amount=Decimal(quote["payoff_amount"]),
            method=body.method,
        ),
        user, db,
    )
