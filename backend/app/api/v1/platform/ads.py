from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.models.platform import PlatformAdCampaign
from app.schemas.ads import AdCampaignIn, AdCampaignOut, AudiencePreviewOut
from app.schemas.common import Message
from app.services import ad_service

router = APIRouter(prefix="/platform/ads", tags=["platform:ads"])


@router.get("/campaigns", response_model=list[AdCampaignOut])
async def list_campaigns(session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    rows = await session.execute(select(PlatformAdCampaign).order_by(PlatformAdCampaign.created_at.desc()))
    return list(rows.scalars())


@router.post("/campaigns", response_model=AdCampaignOut, status_code=201)
async def create_campaign(body: AdCampaignIn, session: AsyncSession = Depends(db_session), p: Principal = Depends(require_platform)):
    return await ad_service.create_campaign(
        session,
        title=body.title,
        message_text=body.message_text,
        target_mode=body.target_mode,
        target_plan_ids=body.target_plan_ids,
        target_tenant_ids=body.target_tenant_ids,
        client_filters=body.client_filters,
        media_file_id=body.media_file_id,
        scheduled_at=body.scheduled_at,
        is_service_notice=body.is_service_notice,
        created_by=p.user_id or str(p.telegram_id),
    )


async def _get(session: AsyncSession, campaign_id: uuid.UUID) -> PlatformAdCampaign:
    c = await session.get(PlatformAdCampaign, campaign_id)
    if not c:
        raise HTTPException(status_code=404, detail="campaign not found")
    return c


@router.get("/campaigns/{campaign_id}/preview", response_model=AudiencePreviewOut)
async def preview(campaign_id: uuid.UUID, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    campaign = await _get(session, campaign_id)
    return AudiencePreviewOut(count=await ad_service.preview_count(session, campaign))


@router.post("/campaigns/{campaign_id}/start", response_model=Message)
async def start(campaign_id: uuid.UUID, session: AsyncSession = Depends(db_session), p: Principal = Depends(require_platform)):
    campaign = await _get(session, campaign_id)
    n = await ad_service.enqueue_campaign(session, campaign, actor_id=p.user_id or str(p.telegram_id))
    return Message(message=f"queued {n} deliveries")
