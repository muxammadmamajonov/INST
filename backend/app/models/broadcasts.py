"""Tenant broadcasts (distinct from platform ad campaigns) + deliveries."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import BroadcastAudience, BroadcastStatus, DeliveryStatus
from app.db.base import Base, TimestampMixin, UUIDPkMixin, tenant_fk
from app.db.types import JSONB


def _enum(e):
    return Enum(e, native_enum=False, length=40, validate_strings=True)


class TenantBroadcast(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "tenant_broadcasts"

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    message_text: Mapped[str] = mapped_column(Text)
    media_file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id"))
    audience: Mapped[BroadcastAudience] = mapped_column(
        _enum(BroadcastAudience), default=BroadcastAudience.ALL
    )
    filters: Mapped[dict] = mapped_column(JSONB, default=dict)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[BroadcastStatus] = mapped_column(
        _enum(BroadcastStatus), default=BroadcastStatus.DRAFT, index=True
    )
    total_targets: Mapped[int] = mapped_column(Integer, default=0)
    sent_count: Mapped[int] = mapped_column(Integer, default=0)
    failed_count: Mapped[int] = mapped_column(Integer, default=0)
    created_by_admin_id: Mapped[uuid.UUID | None] = mapped_column(String(36))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class TenantBroadcastDelivery(Base, UUIDPkMixin):
    __tablename__ = "tenant_broadcast_deliveries"

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    broadcast_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tenant_broadcasts.id", ondelete="CASCADE"), index=True
    )
    client_id: Mapped[uuid.UUID | None] = mapped_column(String(36))
    telegram_id: Mapped[int | None] = mapped_column(BigInteger)
    status: Mapped[DeliveryStatus] = mapped_column(
        _enum(DeliveryStatus), default=DeliveryStatus.QUEUED
    )
    error: Mapped[str | None] = mapped_column(Text)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
