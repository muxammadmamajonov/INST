from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.core.enums import PlatformPaymentStatus
from app.models.platform import PlatformPayment
from app.schemas.common import Page
from app.schemas.payments import PlatformPaymentApprove, PlatformPaymentOut, PlatformPaymentReject
from app.services import notification_service, platform_payment_service

router = APIRouter(prefix="/platform/payments", tags=["platform:payments"])


@router.get("", response_model=Page[PlatformPaymentOut])
async def list_payments(
    status: PlatformPaymentStatus | None = None,
    tenant_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    stmt = select(PlatformPayment)
    if status:
        stmt = stmt.where(PlatformPayment.status == status)
    if tenant_id:
        stmt = stmt.where(PlatformPayment.tenant_id == tenant_id)
    total = await session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = await session.execute(stmt.order_by(PlatformPayment.created_at.desc()).limit(size).offset((page - 1) * size))
    return Page(items=list(rows.scalars()), total=total or 0, page=page, size=size)


async def _get(session: AsyncSession, payment_id: uuid.UUID) -> PlatformPayment:
    p = await session.get(PlatformPayment, payment_id)
    if not p:
        raise HTTPException(status_code=404, detail="payment not found")
    return p


@router.post("/{payment_id}/approve", response_model=PlatformPaymentOut)
async def approve(payment_id: uuid.UUID, body: PlatformPaymentApprove, session: AsyncSession = Depends(db_session),
                  p: Principal = Depends(require_platform)):
    payment = await _get(session, payment_id)
    actor = p.user_id or str(p.telegram_id)
    payment = await platform_payment_service.approve_payment(session, payment, amount=body.amount, actor_id=actor)
    if payment.submitted_by_telegram_id:
        await notification_service.enqueue(
            session, telegram_id=payment.submitted_by_telegram_id, bot_scope="constructor",
            tenant_id=payment.tenant_id, body=f"✅ Payment approved: {body.amount} {payment.currency}",
        )
    return payment


@router.post("/{payment_id}/reject", response_model=PlatformPaymentOut)
async def reject(payment_id: uuid.UUID, body: PlatformPaymentReject, session: AsyncSession = Depends(db_session),
                 p: Principal = Depends(require_platform)):
    payment = await _get(session, payment_id)
    actor = p.user_id or str(p.telegram_id)
    payment = await platform_payment_service.reject_payment(session, payment, reason=body.reason, actor_id=actor)
    if payment.submitted_by_telegram_id:
        await notification_service.enqueue(
            session, telegram_id=payment.submitted_by_telegram_id, bot_scope="constructor",
            tenant_id=payment.tenant_id, body=f"❌ Payment rejected: {body.reason}",
        )
    return payment
