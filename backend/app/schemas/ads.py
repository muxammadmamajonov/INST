from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from app.core.enums import AdTargetMode, BroadcastAudience
from app.schemas.common import ORMModel


# --- Platform ad campaigns ---
class AdCampaignIn(BaseModel):
    title: str
    message_text: str
    target_mode: AdTargetMode = AdTargetMode.ALL_AD_SUPPORTED
    target_plan_ids: list[uuid.UUID] = []
    target_tenant_ids: list[uuid.UUID] = []
    client_filters: dict = {}
    media_file_id: uuid.UUID | None = None
    scheduled_at: datetime | None = None
    is_service_notice: bool = False


class AdCampaignOut(ORMModel):
    id: uuid.UUID
    title: str
    message_text: str
    target_mode: str
    is_service_notice: bool
    status: str
    total_targets: int
    sent_count: int
    failed_count: int
    scheduled_at: datetime | None
    created_at: datetime


class AudiencePreviewOut(BaseModel):
    count: int


# --- Tenant broadcasts ---
class BroadcastIn(BaseModel):
    message_text: str
    audience: BroadcastAudience = BroadcastAudience.ALL
    filters: dict = {}
    media_file_id: uuid.UUID | None = None
    scheduled_at: datetime | None = None


class BroadcastOut(ORMModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    message_text: str
    audience: BroadcastAudience
    status: str
    total_targets: int
    sent_count: int
    failed_count: int
    scheduled_at: datetime | None
    created_at: datetime
