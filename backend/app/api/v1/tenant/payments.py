from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, tenant_context
from app.core.enums import ClientPaymentStatus
from app.models.installments import Installment
from app.models.payments import ClientPayment
from app.schemas.common import Page
from app.schemas.payments import ClientPaymentOut, ManualPaymentIn, PaymentReject
from app.services import installment_service, notification_service, payment_service
from app.services.errors import DomainError

router = APIRouter(prefix="/tenant/payments", tags=["tenant:payments"])


@router.get("", response_model=Page[ClientPaymentOut])
async def list_payments(
    status: ClientPaymentStatus | None = None,
    client_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    tenant_id, _ = ctx
    stmt = select(ClientPayment).where(ClientPayment.tenant_id == tenant_id)
    if status:
        stmt = stmt.where(ClientPayment.status == status)
    if client_id:
        stmt = stmt.where(ClientPayment.client_id == client_id)
    total = await session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = await session.execute(stmt.order_by(ClientPayment.created_at.desc()).limit(size).offset((page - 1) * size))
    return Page(items=list(rows.scalars()), total=total or 0, page=page, size=size)


@router.post("/manual", response_model=ClientPaymentOut, status_code=201)
async def manual_payment(body: ManualPaymentIn, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                         session: AsyncSession = Depends(db_session)):
    tenant_id, p = ctx
    try:
        payment = await payment_service.create_payment(
            session, tenant_id, client_id=body.client_id, installment_id=body.installment_id,
            amount=body.amount, currency=body.currency, method=body.method,
            receipt_file_id=body.receipt_file_id, submitted_via="admin",
            auto_approve=body.auto_approve, actor_id=p.user_id or str(p.telegram_id),
        )
    except DomainError as exc:
        raise HTTPException(status_code=exc.http_status, detail=exc.message)
    return payment


async def _get(session: AsyncSession, tenant_id: uuid.UUID, payment_id: uuid.UUID) -> ClientPayment:
    payment = await session.get(ClientPayment, payment_id)
    if not payment or payment.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="payment not found")
    return payment


@router.post("/{payment_id}/approve", response_model=ClientPaymentOut)
async def approve(payment_id: uuid.UUID, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                  session: AsyncSession = Depends(db_session)):
    tenant_id, p = ctx
    payment = await _get(session, tenant_id, payment_id)
    try:
        payment, inst = await payment_service.approve_payment(session, payment, admin_id=p.user_id or str(p.telegram_id))
    except DomainError as exc:
        raise HTTPException(status_code=exc.http_status, detail=exc.message)
    # Notify the client.
    if payment.submitted_by_telegram_id:
        remaining = inst.remaining_amount if inst else "-"
        nxt = await installment_service.next_due_row(session, inst) if inst else None
        due = nxt.due_date.isoformat() if nxt else "-"
        await notification_service.enqueue(
            session, telegram_id=payment.submitted_by_telegram_id, bot_scope="tenant", tenant_id=tenant_id,
            body=f"✅ To'lov tasdiqlandi: {payment.amount} {payment.currency}\nQolgan: {remaining}\nKeyingi muddat: {due}",
        )
    return payment


@router.post("/{payment_id}/reject", response_model=ClientPaymentOut)
async def reject(payment_id: uuid.UUID, body: PaymentReject, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                 session: AsyncSession = Depends(db_session)):
    tenant_id, p = ctx
    payment = await _get(session, tenant_id, payment_id)
    try:
        payment = await payment_service.reject_payment(session, payment, reason=body.reason, admin_id=p.user_id or str(p.telegram_id))
    except DomainError as exc:
        raise HTTPException(status_code=exc.http_status, detail=exc.message)
    if payment.submitted_by_telegram_id:
        await notification_service.enqueue(
            session, telegram_id=payment.submitted_by_telegram_id, bot_scope="tenant", tenant_id=tenant_id,
            body=f"❌ To'lov rad etildi. Sabab: {body.reason}",
        )
    return payment
