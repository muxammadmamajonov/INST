from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.core.enums import TenantStatus
from app.models.platform import Plan, Tenant, TenantBillingTransaction
from app.schemas.common import Message, Page
from app.schemas.tenants import (
    BalanceAdjustIn,
    BillingTxnOut,
    DirectMessageIn,
    TenantOut,
    TenantPlanIn,
    TenantStatusIn,
)
from app.services import billing_service, notification_service, tenant_service

router = APIRouter(prefix="/platform/tenants", tags=["platform:tenants"])


@router.get("", response_model=Page[TenantOut])
async def list_tenants(
    q: str | None = None,
    status: TenantStatus | None = None,
    low_balance: bool = False,
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    stmt = select(Tenant).where(Tenant.status != TenantStatus.DELETED)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Tenant.business_name).like(like),
                func.lower(Tenant.bot_username).like(like),
                func.lower(Tenant.owner_phone).like(like),
            )
        )
    if status:
        stmt = stmt.where(Tenant.status == status)

    total = await session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = await session.execute(
        stmt.order_by(Tenant.created_at.desc()).limit(size).offset((page - 1) * size)
    )
    items = list(rows.scalars())
    if low_balance:
        items = [t for t in items if t.plan and t.balance < t.plan.price]
    return Page(items=items, total=total or 0, page=page, size=size)


async def _get(session: AsyncSession, tenant_id: uuid.UUID) -> Tenant:
    tenant = await session.get(Tenant, tenant_id)
    if not tenant or tenant.status == TenantStatus.DELETED:
        raise HTTPException(status_code=404, detail="tenant not found")
    return tenant


@router.get("/{tenant_id}", response_model=TenantOut)
async def get_tenant(tenant_id: uuid.UUID, session: AsyncSession = Depends(db_session),
                     _: Principal = Depends(require_platform)):
    return await _get(session, tenant_id)


@router.post("/{tenant_id}/status", response_model=TenantOut)
async def set_status(tenant_id: uuid.UUID, body: TenantStatusIn, session: AsyncSession = Depends(db_session),
                     p: Principal = Depends(require_platform)):
    tenant = await _get(session, tenant_id)
    await tenant_service.set_status(session, tenant, body.status, actor_id=p.user_id or str(p.telegram_id), reason=body.reason)
    return tenant


@router.delete("/{tenant_id}", response_model=Message)
async def delete_tenant(tenant_id: uuid.UUID, session: AsyncSession = Depends(db_session),
                        p: Principal = Depends(require_platform)):
    """Soft-delete (status=deleted, bot disabled, hidden from lists). Attempts to
    drop the Telegram webhook so the bot stops serving."""
    tenant = await _get(session, tenant_id)
    await tenant_service.set_status(session, tenant, TenantStatus.DELETED, actor_id=p.user_id or str(p.telegram_id))
    try:
        from app.services.tenant_service import get_bot_token
        from app.services import telegram_service
        await telegram_service.delete_webhook(get_bot_token(tenant))
    except Exception:
        pass
    return Message(message="tenant deleted")


@router.post("/{tenant_id}/plan", response_model=TenantOut)
async def change_plan(tenant_id: uuid.UUID, body: TenantPlanIn, session: AsyncSession = Depends(db_session),
                      p: Principal = Depends(require_platform)):
    tenant = await _get(session, tenant_id)
    plan = await session.get(Plan, body.plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="plan not found")
    await tenant_service.change_plan(session, tenant, plan, actor_id=p.user_id or str(p.telegram_id))
    return tenant


@router.post("/{tenant_id}/credit", response_model=TenantOut)
async def add_credit(tenant_id: uuid.UUID, body: BalanceAdjustIn, session: AsyncSession = Depends(db_session),
                     p: Principal = Depends(require_platform)):
    tenant = await _get(session, tenant_id)
    await billing_service.manual_credit(session, tenant, body.amount, actor_id=p.user_id or str(p.telegram_id), note=body.note)
    return tenant


@router.post("/{tenant_id}/debit", response_model=TenantOut)
async def add_debit(tenant_id: uuid.UUID, body: BalanceAdjustIn, session: AsyncSession = Depends(db_session),
                    p: Principal = Depends(require_platform)):
    tenant = await _get(session, tenant_id)
    await billing_service.manual_debit(session, tenant, body.amount, actor_id=p.user_id or str(p.telegram_id), note=body.note)
    return tenant


@router.get("/{tenant_id}/transactions", response_model=list[BillingTxnOut])
async def transactions(tenant_id: uuid.UUID, session: AsyncSession = Depends(db_session),
                       _: Principal = Depends(require_platform)):
    rows = await session.execute(
        select(TenantBillingTransaction)
        .where(TenantBillingTransaction.tenant_id == tenant_id)
        .order_by(TenantBillingTransaction.created_at.desc())
        .limit(200)
    )
    return list(rows.scalars())


@router.post("/{tenant_id}/message", response_model=Message)
async def message_owner(tenant_id: uuid.UUID, body: DirectMessageIn, session: AsyncSession = Depends(db_session),
                        _: Principal = Depends(require_platform)):
    tenant = await _get(session, tenant_id)
    if not tenant.owner_telegram_id:
        raise HTTPException(status_code=400, detail="owner has no telegram id")
    await notification_service.enqueue(session, telegram_id=tenant.owner_telegram_id, body=body.text,
                                       bot_scope="constructor", tenant_id=tenant.id, title="Platform message")
    return Message(message="queued")
