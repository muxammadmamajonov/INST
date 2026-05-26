from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, get_active_tenant, tenant_context
from app.models.broadcasts import TenantBroadcast
from app.models.platform import Plan, Tenant
from app.schemas.ads import BroadcastIn, BroadcastOut
from app.schemas.common import Message
from app.services import broadcast_service
from app.services.errors import DomainError, PermissionDeniedError

router = APIRouter(prefix="/tenant/broadcasts", tags=["tenant:broadcasts"])


async def _require_broadcast_plan(session: AsyncSession, tenant_id: uuid.UUID) -> None:
    tenant = await session.get(Tenant, tenant_id)
    plan = await session.get(Plan, tenant.plan_id) if tenant and tenant.plan_id else None
    if not plan or not plan.broadcast_enabled:
        raise PermissionDeniedError("your plan does not include broadcasts")


@router.get("", response_model=list[BroadcastOut])
async def list_broadcasts(ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                          session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    rows = await session.execute(
        select(TenantBroadcast).where(TenantBroadcast.tenant_id == tenant_id).order_by(TenantBroadcast.created_at.desc())
    )
    return list(rows.scalars())


@router.post("", response_model=BroadcastOut, status_code=201)
async def create_broadcast(body: BroadcastIn, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                           session: AsyncSession = Depends(db_session)):
    tenant_id, p = ctx
    try:
        await _require_broadcast_plan(session, tenant_id)
        bc = await broadcast_service.create_broadcast(
            session, tenant_id, message_text=body.message_text, audience=body.audience,
            filters=body.filters, media_file_id=body.media_file_id, scheduled_at=body.scheduled_at,
            created_by_admin_id=uuid.UUID(p.user_id) if p.user_id else None,
        )
    except DomainError as exc:
        raise HTTPException(status_code=exc.http_status, detail=exc.message)
    return bc


@router.post("/{broadcast_id}/start", response_model=Message)
async def start(broadcast_id: uuid.UUID, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    bc = await session.get(TenantBroadcast, broadcast_id)
    if not bc or bc.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="broadcast not found")
    try:
        n = await broadcast_service.enqueue(session, bc)
    except DomainError as exc:
        raise HTTPException(status_code=exc.http_status, detail=exc.message)
    return Message(message=f"queued {n} deliveries")
