"""Platform advertising campaigns (DISTINCT from tenant broadcasts).

CRITICAL RULE: platform ads may only reach end-clients of tenants whose plan has
platform_ads_enabled (mirrored to tenant.ads_enabled), UNLESS the campaign is an
explicit service/system notice (is_service_notice=True). This is enforced in
resolve_target_tenants and covered by tests."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import (
    ActorType,
    AdTargetMode,
    BroadcastStatus,
    InstallmentStatus,
    TenantStatus,
)
from app.models.installments import Installment
from app.models.platform import PlatformAdCampaign, PlatformAdDelivery, Tenant
from app.models.tenant import Client
from app.services import audit_service
from app.services.errors import ConflictError, ValidationError

_OPERATIONAL = (TenantStatus.ACTIVE, TenantStatus.DEMO_ACTIVE, TenantStatus.UNLIMITED)


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


async def create_campaign(
    session: AsyncSession,
    *,
    title: str,
    message_text: str,
    target_mode: AdTargetMode,
    target_plan_ids: list[uuid.UUID] | None = None,
    target_tenant_ids: list[uuid.UUID] | None = None,
    client_filters: dict | None = None,
    media_file_id: uuid.UUID | None = None,
    scheduled_at: datetime | None = None,
    is_service_notice: bool = False,
    created_by: str | None = None,
) -> PlatformAdCampaign:
    if not message_text.strip():
        raise ValidationError("message text required")
    campaign = PlatformAdCampaign(
        title=title.strip(),
        message_text=message_text,
        media_file_id=media_file_id,
        target_mode=str(target_mode),
        target_plan_ids=[str(p) for p in (target_plan_ids or [])],
        target_tenant_ids=[str(t) for t in (target_tenant_ids or [])],
        client_filters=client_filters or {},
        is_service_notice=is_service_notice,
        scheduled_at=scheduled_at,
        status=BroadcastStatus.DRAFT,
        created_by=created_by,
    )
    session.add(campaign)
    await session.flush()
    return campaign


async def resolve_target_tenants(session: AsyncSession, campaign: PlatformAdCampaign) -> list[Tenant]:
    stmt = select(Tenant).where(Tenant.status.in_(_OPERATIONAL))

    # The ad-eligibility gate. Service notices bypass it; ads never do.
    if not campaign.is_service_notice:
        stmt = stmt.where(Tenant.ads_enabled.is_(True))

    mode = campaign.target_mode
    if mode == AdTargetMode.BY_TENANT and campaign.target_tenant_ids:
        ids = [uuid.UUID(t) for t in campaign.target_tenant_ids]
        stmt = stmt.where(Tenant.id.in_(ids))
    elif mode == AdTargetMode.BY_PLAN and campaign.target_plan_ids:
        ids = [uuid.UUID(p) for p in campaign.target_plan_ids]
        stmt = stmt.where(Tenant.plan_id.in_(ids))
    # ALL_AD_SUPPORTED -> no extra filter (ads_enabled gate already applied)

    return list((await session.execute(stmt)).scalars())


async def resolve_audience(session: AsyncSession, campaign: PlatformAdCampaign) -> list[Client]:
    tenants = await resolve_target_tenants(session, campaign)
    if not tenants:
        return []
    tenant_ids = [t.id for t in tenants]
    filters = campaign.client_filters or {}

    stmt = select(Client).where(
        Client.tenant_id.in_(tenant_ids),
        Client.telegram_id.is_not(None),
    )
    if filters.get("status"):
        stmt = stmt.where(Client.status == filters["status"])

    clients = list((await session.execute(stmt)).scalars())

    # Optional activity-based narrowing.
    if filters.get("has_active_installment") or filters.get("overdue"):
        wanted = InstallmentStatus.OVERDUE if filters.get("overdue") else InstallmentStatus.ACTIVE
        rows = await session.execute(
            select(Installment.client_id)
            .where(Installment.tenant_id.in_(tenant_ids), Installment.status == wanted)
            .distinct()
        )
        active_client_ids = {r[0] for r in rows}
        clients = [c for c in clients if c.id in active_client_ids]

    return clients


async def preview_count(session: AsyncSession, campaign: PlatformAdCampaign) -> int:
    return len(await resolve_audience(session, campaign))


async def enqueue_campaign(session: AsyncSession, campaign: PlatformAdCampaign, *, actor_id: str | None = None) -> int:
    """Materialize delivery rows; the worker performs throttled sending."""
    if campaign.status in (BroadcastStatus.SENDING, BroadcastStatus.SENT):
        raise ConflictError("campaign already running/sent")

    audience = await resolve_audience(session, campaign)
    for client in audience:
        session.add(
            PlatformAdDelivery(
                campaign_id=campaign.id,
                tenant_id=client.tenant_id,
                client_id=str(client.id),
                telegram_id=client.telegram_id,
                status="queued",
            )
        )
    campaign.total_targets = len(audience)
    campaign.status = BroadcastStatus.SCHEDULED if campaign.scheduled_at else BroadcastStatus.SENDING
    if not campaign.scheduled_at:
        campaign.started_at = _now()
    await session.flush()

    await audit_service.log_action(
        session, action="platform_ad.enqueued", actor_type=ActorType.PLATFORM_USER, actor_id=actor_id,
        entity_type="platform_ad_campaign", entity_id=campaign.id,
        new_values={"targets": len(audience), "service_notice": campaign.is_service_notice},
    )
    return len(audience)
