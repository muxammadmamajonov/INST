"""Per-tenant settings + platform-wide settings."""
from __future__ import annotations

from uuid import UUID

from sqlalchemy import JSON, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

from .base import TimestampMixin, uuid_pk


class TenantSettings(Base, TimestampMixin):
    """One row per tenant — wide settings document."""

    __tablename__ = "tenant_settings"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True,
    )

    business_hours: Mapped[dict] = mapped_column(
        JSON, default=lambda: {"start": "09:00", "end": "21:00"},
    )
    currency: Mapped[str] = mapped_column(String(8), default="UZS", nullable=False)
    default_locale: Mapped[str] = mapped_column(String(8), default="uz", nullable=False)
    card_payment_instructions: Mapped[str | None] = mapped_column(String(2000))
    receipt_footer: Mapped[str | None] = mapped_column(String(500))
    notification_prefs: Mapped[dict] = mapped_column(JSON, default=dict)
    reminder_offsets_days: Mapped[list[int]] = mapped_column(JSON, default=lambda: [3, 1, 0])
    extra: Mapped[dict] = mapped_column(JSON, default=dict)

    __table_args__ = (
        UniqueConstraint("tenant_id", name="uq_tenant_settings_tenant"),
    )


class PlatformSetting(Base, TimestampMixin):
    """Singleton key/value store for Muddato HQ-wide configuration."""

    __tablename__ = "platform_settings"

    id: Mapped[uuid_pk]
    key: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    value: Mapped[dict] = mapped_column(JSON, default=dict)
    description: Mapped[str | None] = mapped_column(String(500))
