"""Tenant broadcasts (a tenant messaging ITS OWN clients). Strictly tenant-scoped
— never crosses tenant boundaries. Distinct from platform ad campaigns."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import BroadcastAudience, BroadcastStatus, DeliveryStatus, InstallmentStatus
from app.models.broadcasts import TenantBroadcast, TenantBroadcastDelivery
from app.models.installments import Installment
from app.models.products import Product
from app.models.tenant import Client
from app.services.errors import ConflictError, ValidationError


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


async def create_broadcast(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    *,
    message_text: str,
    audience: BroadcastAudience = BroadcastAudience.ALL,
    filters: dict | None = None,
    media_file_id: uuid.UUID | None = None,
    scheduled_at: datetime | None = None,
    created_by_admin_id: uuid.UUID | None = None,
) -> TenantBroadcast:
    if not message_text.strip():
        raise ValidationError("message text required")
    bc = TenantBroadcast(
        tenant_id=tenant_id,
        message_text=message_text,
        media_file_id=media_file_id,
        audience=audience,
        filters=filters or {},
        scheduled_at=scheduled_at,
        status=BroadcastStatus.DRAFT,
        created_by_admin_id=str(created_by_admin_id) if created_by_admin_id else None,
    )
    session.add(bc)
    await session.flush()
    return bc


async def resolve_audience(session: AsyncSession, bc: TenantBroadcast) -> list[Client]:
    base = select(Client).where(
        Client.tenant_id == bc.tenant_id,
        Client.telegram_id.is_not(None),
    )
    filters = bc.filters or {}

    if bc.audience == BroadcastAudience.SINGLE_CLIENT and filters.get("client_id"):
        base = base.where(Client.id == uuid.UUID(str(filters["client_id"])))
        return list((await session.execute(base)).scalars())

    if bc.audience in (BroadcastAudience.ACTIVE_INSTALLMENTS, BroadcastAudience.OVERDUE):
        wanted = (
            InstallmentStatus.OVERDUE
            if bc.audience == BroadcastAudience.OVERDUE
            else InstallmentStatus.ACTIVE
        )
        rows = await session.execute(
            select(Installment.client_id)
            .where(Installment.tenant_id == bc.tenant_id, Installment.status == wanted)
            .distinct()
        )
        ids = {r[0] for r in rows}
        base = base.where(Client.id.in_(ids)) if ids else base.where(Client.id.is_(None))

    if bc.audience in (BroadcastAudience.BY_CATEGORY, BroadcastAudience.BY_PRODUCT):
        prod_stmt = select(Product.id).where(Product.tenant_id == bc.tenant_id)
        if filters.get("category_id"):
            prod_stmt = prod_stmt.where(Product.category_id == uuid.UUID(str(filters["category_id"])))
        if filters.get("product_id"):
            prod_stmt = prod_stmt.where(Product.id == uuid.UUID(str(filters["product_id"])))
        prod_ids = {r[0] for r in await session.execute(prod_stmt)}
        inst_rows = await session.execute(
            select(Installment.client_id).where(
                Installment.tenant_id == bc.tenant_id, Installment.product_id.in_(prod_ids)
            ).distinct()
        ) if prod_ids else None
        ids = {r[0] for r in inst_rows} if inst_rows else set()
        base = base.where(Client.id.in_(ids)) if ids else base.where(Client.id.is_(None))

    return list((await session.execute(base)).scalars())


async def enqueue(session: AsyncSession, bc: TenantBroadcast) -> int:
    if bc.status in (BroadcastStatus.SENDING, BroadcastStatus.SENT):
        raise ConflictError("broadcast already running/sent")
    audience = await resolve_audience(session, bc)
    for client in audience:
        session.add(
            TenantBroadcastDelivery(
                tenant_id=bc.tenant_id,
                broadcast_id=bc.id,
                client_id=str(client.id),
                telegram_id=client.telegram_id,
                status=DeliveryStatus.QUEUED,
            )
        )
    bc.total_targets = len(audience)
    bc.status = BroadcastStatus.SCHEDULED if bc.scheduled_at else BroadcastStatus.SENDING
    if not bc.scheduled_at:
        bc.started_at = _now()
    await session.flush()
    return len(audience)
