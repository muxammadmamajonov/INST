"""Tenant-scoped endpoints.

Every list / create call is scoped to the *active* tenant. The tenant is
resolved from the ``X-Tenant-Id`` header; if the header is absent we fall
back to the first tenant the user is a member of.
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import current_user
from app.db import get_db
from app.models import (
    Customer, Installment, InstallmentItem, Payment, Product, Tenant, TenantUser, User,
)
from app.models.enums import (
    CustomerStatus, InstallmentStatus, PaymentMethod, PaymentStatus, TenantRole,
)

router = APIRouter(prefix="/tenant", tags=["tenant"])


# ── tenant resolution ──────────────────────────────────────────────────────

async def resolve_tenant(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-Id"),
) -> tuple[Tenant, TenantUser]:
    """Return ``(tenant, membership)`` for the user; 404 if no access."""
    q = select(TenantUser).where(TenantUser.user_id == user.id, TenantUser.is_active.is_(True))
    if x_tenant_id:
        try:
            q = q.where(TenantUser.tenant_id == UUID(x_tenant_id))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
    membership = (await db.execute(q.limit(1))).scalar_one_or_none()
    if membership is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no_tenant_membership")
    tenant = (await db.execute(select(Tenant).where(Tenant.id == membership.tenant_id))).scalar_one()
    return tenant, membership


def _require_owner_or_manager(membership: TenantUser) -> None:
    if membership.role not in (TenantRole.owner, TenantRole.manager):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "owner_or_manager_only")


# ── overview ───────────────────────────────────────────────────────────────

@router.get("/overview")
async def tenant_overview(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    debt_total = (await db.execute(
        select(func.coalesce(func.sum(Installment.principal - Installment.paid_amount), 0))
        .where(Installment.tenant_id == tenant.id, Installment.status.in_([
            InstallmentStatus.active, InstallmentStatus.overdue,
        ]))
    )).scalar_one()
    overdue = (await db.execute(
        select(func.coalesce(func.sum(Installment.principal - Installment.paid_amount), 0))
        .where(Installment.tenant_id == tenant.id, Installment.status == InstallmentStatus.overdue)
    )).scalar_one()
    due_today = (await db.execute(
        select(func.coalesce(func.sum(Installment.monthly_amount), 0))
        .where(Installment.tenant_id == tenant.id, Installment.next_due_date == date.today())
    )).scalar_one()
    pending_receipts = (await db.execute(
        select(func.count(Payment.id))
        .where(Payment.tenant_id == tenant.id, Payment.status == PaymentStatus.pending)
    )).scalar_one()

    status_counts_raw = (await db.execute(
        select(Installment.status, func.count(Installment.id))
        .where(Installment.tenant_id == tenant.id)
        .group_by(Installment.status)
    )).all()
    by_status = {row[0].value: row[1] for row in status_counts_raw}

    return {
        "tenant": {"id": str(tenant.id), "name": tenant.name, "status": tenant.status.value},
        "debt_total_uzs": int(debt_total or 0),
        "overdue_uzs": int(overdue or 0),
        "due_today_uzs": int(due_today or 0),
        "pending_receipts": pending_receipts,
        "installments_by_status": by_status,
    }


# ── customers ──────────────────────────────────────────────────────────────

class CustomerIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=4, max_length=32)
    secondary_phone: str | None = Field(default=None, max_length=32)
    passport_id: str | None = Field(default=None, max_length=32)
    address: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=1000)


def _customer_dict(c: Customer) -> dict:
    return {
        "id": str(c.id),
        "full_name": c.full_name,
        "phone": c.phone,
        "secondary_phone": c.secondary_phone,
        "passport_id": c.passport_id,
        "address": c.address,
        "status": c.status.value,
        "telegram_id": c.telegram_id,
        "created_at": c.created_at.isoformat(),
    }


@router.get("/customers")
async def list_customers(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 50, offset: int = 0,
) -> dict:
    tenant, _ = ctx
    rows = (await db.execute(
        select(Customer).where(Customer.tenant_id == tenant.id)
        .order_by(Customer.created_at.desc()).offset(offset).limit(min(limit, 200))
    )).scalars().all()
    total = (await db.execute(
        select(func.count(Customer.id)).where(Customer.tenant_id == tenant.id)
    )).scalar_one()
    return {"items": [_customer_dict(c) for c in rows], "total": total, "limit": limit, "offset": offset}


@router.post("/customers", status_code=status.HTTP_201_CREATED)
async def create_customer(
    body: CustomerIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    customer = Customer(
        tenant_id=tenant.id, status=CustomerStatus.active,
        **body.model_dump(exclude_unset=True),
    )
    db.add(customer)
    await db.commit()
    await db.refresh(customer)
    return _customer_dict(customer)


# ── products ───────────────────────────────────────────────────────────────

class ProductIn(BaseModel):
    name_uz: str = Field(min_length=1, max_length=120)
    name_ru: str | None = Field(default=None, max_length=120)
    sku: str | None = Field(default=None, max_length=64)
    category: str | None = Field(default=None, max_length=64)
    brand: str | None = Field(default=None, max_length=64)
    base_price: Decimal
    cost_price: Decimal | None = None
    stock: int | None = None


def _product_dict(p: Product) -> dict:
    return {
        "id": str(p.id), "sku": p.sku,
        "name_uz": p.name_uz, "name_ru": p.name_ru,
        "category": p.category, "brand": p.brand,
        "base_price": int(p.base_price or 0),
        "cost_price": int(p.cost_price or 0) if p.cost_price else None,
        "stock": p.stock, "is_active": p.is_active,
        "created_at": p.created_at.isoformat(),
    }


@router.get("/products")
async def list_products(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 50, offset: int = 0,
) -> dict:
    tenant, _ = ctx
    rows = (await db.execute(
        select(Product).where(Product.tenant_id == tenant.id)
        .order_by(Product.created_at.desc()).offset(offset).limit(min(limit, 200))
    )).scalars().all()
    total = (await db.execute(
        select(func.count(Product.id)).where(Product.tenant_id == tenant.id)
    )).scalar_one()
    return {"items": [_product_dict(p) for p in rows], "total": total}


@router.post("/products", status_code=status.HTTP_201_CREATED)
async def create_product(
    body: ProductIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    product = Product(tenant_id=tenant.id, **body.model_dump(exclude_unset=True))
    db.add(product)
    await db.commit()
    await db.refresh(product)
    return _product_dict(product)


# ── installments ───────────────────────────────────────────────────────────

class InstallmentItemIn(BaseModel):
    product_id: UUID | None = None
    product_name_snapshot: str = Field(min_length=1, max_length=160)
    serial_number: str | None = None
    qty: int = 1
    unit_price: Decimal


class InstallmentIn(BaseModel):
    customer_id: UUID
    months: int = Field(ge=1, le=60)
    down_payment: Decimal = Decimal("0")
    interest_rate: Decimal | None = None
    start_date: date | None = None
    items: list[InstallmentItemIn] = Field(min_length=1)
    notes: str | None = None


def _installment_dict(ins: Installment) -> dict:
    return {
        "id": str(ins.id),
        "reference": ins.reference,
        "customer_id": str(ins.customer_id),
        "status": ins.status.value,
        "total_amount": int(ins.total_amount or 0),
        "down_payment": int(ins.down_payment or 0),
        "principal": int(ins.principal or 0),
        "months": ins.months,
        "monthly_amount": int(ins.monthly_amount or 0),
        "paid_count": ins.paid_count,
        "paid_amount": int(ins.paid_amount or 0),
        "start_date": ins.start_date.isoformat() if ins.start_date else None,
        "next_due_date": ins.next_due_date.isoformat() if ins.next_due_date else None,
        "created_at": ins.created_at.isoformat(),
    }


@router.get("/installments")
async def list_installments(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,
    limit: int = 50, offset: int = 0,
) -> dict:
    tenant, _ = ctx
    q = select(Installment).where(Installment.tenant_id == tenant.id).order_by(Installment.created_at.desc())
    if status_filter:
        try:
            q = q.where(Installment.status == InstallmentStatus(status_filter))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_status") from None
    rows = (await db.execute(q.offset(offset).limit(min(limit, 200)))).scalars().all()
    total = (await db.execute(
        select(func.count(Installment.id)).where(Installment.tenant_id == tenant.id)
    )).scalar_one()
    return {"items": [_installment_dict(i) for i in rows], "total": total}


@router.post("/installments", status_code=status.HTTP_201_CREATED)
async def create_installment(
    body: InstallmentIn,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    # Sanity: customer belongs to this tenant.
    customer = (await db.execute(
        select(Customer).where(Customer.id == body.customer_id, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if customer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")

    total = sum((it.unit_price * it.qty for it in body.items), Decimal("0"))
    principal = total - body.down_payment
    if principal <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "down_payment_too_high")
    monthly = (principal / body.months).quantize(Decimal("1"))
    start = body.start_date or date.today()

    ins = Installment(
        tenant_id=tenant.id, customer_id=customer.id, sold_by_user_id=user.id,
        status=InstallmentStatus.active,
        total_amount=total, down_payment=body.down_payment, principal=principal,
        months=body.months, monthly_amount=monthly, interest_rate=body.interest_rate,
        start_date=start,
        next_due_date=date(start.year + ((start.month) // 12), ((start.month) % 12) + 1, min(start.day, 28)),
        paid_count=0, paid_amount=Decimal("0"), notes=body.notes,
    )
    db.add(ins)
    await db.flush()

    for it in body.items:
        db.add(InstallmentItem(
            installment_id=ins.id,
            product_id=it.product_id,
            product_name_snapshot=it.product_name_snapshot,
            serial_number=it.serial_number,
            qty=it.qty, unit_price=it.unit_price,
            line_total=it.unit_price * it.qty,
        ))
    await db.commit()
    await db.refresh(ins)
    return _installment_dict(ins)


# ── payments ───────────────────────────────────────────────────────────────

class PaymentIn(BaseModel):
    installment_id: UUID
    amount: Decimal
    method: PaymentMethod
    receipt_image_url: str | None = None
    notes: str | None = None


def _payment_dict(p: Payment) -> dict:
    return {
        "id": str(p.id),
        "installment_id": str(p.installment_id),
        "customer_id": str(p.customer_id),
        "amount": int(p.amount or 0),
        "method": p.method.value,
        "status": p.status.value,
        "receipt_image_url": p.receipt_image_url,
        "paid_at": p.paid_at.isoformat() if p.paid_at else None,
        "created_at": p.created_at.isoformat(),
    }


@router.get("/payments")
async def list_payments(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,
    limit: int = 50, offset: int = 0,
) -> dict:
    tenant, _ = ctx
    q = select(Payment).where(Payment.tenant_id == tenant.id).order_by(Payment.created_at.desc())
    if status_filter:
        try:
            q = q.where(Payment.status == PaymentStatus(status_filter))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_status") from None
    rows = (await db.execute(q.offset(offset).limit(min(limit, 200)))).scalars().all()
    total = (await db.execute(
        select(func.count(Payment.id)).where(Payment.tenant_id == tenant.id)
    )).scalar_one()
    return {"items": [_payment_dict(p) for p in rows], "total": total}


@router.post("/payments", status_code=status.HTTP_201_CREATED)
async def create_payment(
    body: PaymentIn,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    ins = (await db.execute(
        select(Installment).where(Installment.id == body.installment_id, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    payment = Payment(
        tenant_id=tenant.id, installment_id=ins.id, customer_id=ins.customer_id,
        amount=body.amount, method=body.method, status=PaymentStatus.pending,
        receipt_image_url=body.receipt_image_url, notes=body.notes,
        submitted_by_user_id=user.id, paid_at=datetime.now(timezone.utc),
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)
    return _payment_dict(payment)


@router.post("/payments/{payment_id}/approve")
async def approve_payment(
    payment_id: UUID,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    payment = (await db.execute(
        select(Payment).where(Payment.id == payment_id, Payment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if payment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "payment_not_found")
    if payment.status != PaymentStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "not_pending")
    payment.status = PaymentStatus.approved
    payment.approved_by_user_id = user.id
    payment.approved_at = datetime.now(timezone.utc)

    ins = (await db.execute(
        select(Installment).where(Installment.id == payment.installment_id)
    )).scalar_one()
    ins.paid_amount = (ins.paid_amount or Decimal("0")) + payment.amount
    ins.paid_count = (ins.paid_count or 0) + 1
    if ins.paid_amount >= ins.principal:
        ins.status = InstallmentStatus.completed
        ins.closed_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(payment)
    return _payment_dict(payment)
