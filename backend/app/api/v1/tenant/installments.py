from __future__ import annotations

import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import Principal, db_session, tenant_context
from app.core.enums import InstallmentStatus
from app.models.installments import Installment
from app.schemas.common import Page
from app.schemas.installments import (
    InstallmentDetailOut,
    InstallmentIn,
    InstallmentOut,
    QuoteIn,
    QuoteOut,
)
from app.services import installment_service
from app.services.calc import compute_installment
from app.services.errors import DomainError

router = APIRouter(prefix="/tenant/installments", tags=["tenant:installments"])


@router.post("/quote", response_model=QuoteOut)
async def quote(body: QuoteIn, _ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context)):
    """Preview the schedule without persisting."""
    try:
        c = compute_installment(
            product_price=body.product_price, down_payment=body.down_payment, calc_mode=body.calc_mode,
            annual_percent=body.annual_percent, total_markup_percent=body.total_markup_percent,
            term_months=body.term_months, frequency=body.frequency,
            first_payment_date=body.first_payment_date or date.today(), periods=body.periods,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return QuoteOut(
        principal=c.principal, markup=c.markup, total_payable=c.total_payable,
        periodic_payment=c.periodic_payment, periods=c.periods, expected_profit=c.expected_profit,
        schedule=[{"seq": r.seq, "due_date": r.due_date.isoformat(), "amount": str(r.amount)} for r in c.schedule],
    )


@router.get("", response_model=Page[InstallmentOut])
async def list_installments(
    status: InstallmentStatus | None = None,
    client_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    tenant_id, _ = ctx
    stmt = select(Installment).where(Installment.tenant_id == tenant_id)
    if status:
        stmt = stmt.where(Installment.status == status)
    if client_id:
        stmt = stmt.where(Installment.client_id == client_id)
    total = await session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = await session.execute(stmt.order_by(Installment.created_at.desc()).limit(size).offset((page - 1) * size))
    return Page(items=list(rows.scalars()), total=total or 0, page=page, size=size)


@router.post("", response_model=InstallmentDetailOut, status_code=201)
async def create_installment(body: InstallmentIn, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                             session: AsyncSession = Depends(db_session)):
    tenant_id, p = ctx
    # Plan limit gate (server-side authoritative).
    from app.models.platform import Tenant
    from app.services import plan_service
    tenant_obj = await session.get(Tenant, tenant_id)
    try:
        await plan_service.enforce_limit(session, tenant_obj, "installment")
    except plan_service.LimitError as e:
        raise HTTPException(status_code=402, detail={"code": "plan_limit_reached", "kind": e.kind, "limit": e.limit})
    try:
        inst = await installment_service.create_installment(
            session, tenant_id,
            client_id=body.client_id, product_id=body.product_id,
            product_identity_value_id=body.product_identity_value_id, product_label=body.product_label,
            calc_mode=body.calc_mode, currency=body.currency, product_price=body.product_price,
            down_payment=body.down_payment, annual_percent=body.annual_percent,
            total_markup_percent=body.total_markup_percent, term_months=body.term_months,
            frequency=body.frequency, first_payment_date=body.first_payment_date, periods=body.periods,
            reminder_days_before=body.reminder_days_before, notes=body.notes,
            actor_id=p.user_id or str(p.telegram_id),
        )
    except DomainError as exc:
        raise HTTPException(status_code=exc.http_status, detail=exc.message)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return inst


@router.get("/{installment_id}", response_model=InstallmentDetailOut)
async def get_installment(installment_id: uuid.UUID, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                          session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    inst = await session.scalar(
        select(Installment).options(selectinload(Installment.schedule)).where(Installment.id == installment_id)
    )
    if not inst or inst.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="installment not found")
    return inst
