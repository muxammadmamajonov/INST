"""Global / platform-scoped tables."""
from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import (
    AnalyticsLevel,
    BillingTxnType,
    BotStatus,
    BroadcastStatus,
    Currency,
    PlatformPaymentStatus,
    PlatformRole,
    TenantStatus,
)
from app.db.base import Base, TimestampMixin, UUIDPkMixin
from app.db.types import JSONB, Money


def _enum(e):
    return Enum(e, native_enum=False, length=40, validate_strings=True)


class PlatformUser(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "platform_users"

    telegram_id: Mapped[int | None] = mapped_column(BigInteger, unique=True, index=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    full_name: Mapped[str | None] = mapped_column(String(255))
    role: Mapped[PlatformRole] = mapped_column(_enum(PlatformRole), default=PlatformRole.ADMIN)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Plan(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "plans"

    name: Mapped[str] = mapped_column(String(120))
    name_ru: Mapped[str | None] = mapped_column(String(120))
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    # UZ description shown on the landing pricing block to Uzbek users.
    description: Mapped[str | None] = mapped_column(Text)
    # RU description shown to Russian users — added so we stop concatenating
    # "uz / ru" into a single string at the DB level.
    description_ru: Mapped[str | None] = mapped_column(Text)
    price: Mapped[Decimal] = mapped_column(Money, default=0)
    currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    billing_period_days: Mapped[int] = mapped_column(Integer, default=30)

    demo_available: Mapped[bool] = mapped_column(Boolean, default=False)
    demo_days: Mapped[int] = mapped_column(Integer, default=1)

    # Limits (NULL = unlimited)
    client_limit: Mapped[int | None] = mapped_column(Integer)
    active_installment_limit: Mapped[int | None] = mapped_column(Integer)
    product_limit: Mapped[int | None] = mapped_column(Integer)
    admin_limit: Mapped[int | None] = mapped_column(Integer)
    storage_limit_mb: Mapped[int | None] = mapped_column(Integer)

    broadcast_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    analytics_level: Mapped[AnalyticsLevel] = mapped_column(
        _enum(AnalyticsLevel), default=AnalyticsLevel.BASIC
    )
    platform_ads_enabled: Mapped[bool] = mapped_column(Boolean, default=False)

    features: Mapped[dict] = mapped_column(JSONB, default=dict)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class Tenant(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "tenants"

    business_name: Mapped[str] = mapped_column(String(255))
    slug: Mapped[str | None] = mapped_column(String(160), index=True)

    owner_telegram_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    owner_full_name: Mapped[str | None] = mapped_column(String(255))
    owner_phone: Mapped[str | None] = mapped_column(String(40), index=True)

    # Encrypted BotFather token (never logged / never returned raw via API).
    bot_token_encrypted: Mapped[str | None] = mapped_column(Text)
    bot_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    bot_username: Mapped[str | None] = mapped_column(String(64), index=True)
    webhook_secret: Mapped[str | None] = mapped_column(String(64))
    bot_status: Mapped[BotStatus] = mapped_column(_enum(BotStatus), default=BotStatus.PENDING)

    plan_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("plans.id"), index=True)
    status: Mapped[TenantStatus] = mapped_column(
        _enum(TenantStatus), default=TenantStatus.DEMO_ACTIVE, index=True
    )

    balance: Mapped[Decimal] = mapped_column(Money, default=0)
    billing_currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    # Snapshot of plan.platform_ads_enabled; kept in sync on plan change.
    ads_enabled: Mapped[bool] = mapped_column(Boolean, default=False, index=True)

    language: Mapped[str] = mapped_column(String(5), default="uz")

    # Quest 10 — business profile completion.
    category: Mapped[str | None] = mapped_column(String(40))
    address: Mapped[str | None] = mapped_column(String(300))
    logo_url: Mapped[str | None] = mapped_column(String(600))

    demo_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    demo_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_charged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    next_billing_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    plan: Mapped[Plan | None] = relationship(lazy="joined")


class TenantBillingTransaction(Base, UUIDPkMixin):
    __tablename__ = "tenant_billing_transactions"

    tenant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), index=True
    )
    type: Mapped[BillingTxnType] = mapped_column(_enum(BillingTxnType))
    # Always a positive magnitude; sign is implied by `type`.
    amount: Mapped[Decimal] = mapped_column(Money)
    currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    balance_after: Mapped[Decimal] = mapped_column(Money)
    plan_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("plans.id"))
    platform_payment_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("platform_payments.id")
    )
    note: Mapped[str | None] = mapped_column(Text)
    actor_type: Mapped[str | None] = mapped_column(String(32))
    actor_id: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class PlatformPayment(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "platform_payments"

    tenant_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("tenants.id", ondelete="SET NULL"), index=True
    )
    submitted_by_telegram_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    declared_amount: Mapped[Decimal | None] = mapped_column(Money)
    approved_amount: Mapped[Decimal | None] = mapped_column(Money)
    currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    status: Mapped[PlatformPaymentStatus] = mapped_column(
        _enum(PlatformPaymentStatus), default=PlatformPaymentStatus.PENDING, index=True
    )
    receipt_file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id"))
    reviewed_by: Mapped[str | None] = mapped_column(String(64))
    review_reason: Mapped[str | None] = mapped_column(Text)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PlatformSetting(Base):
    """Key/value JSON store for editable platform settings (see settings_service)."""

    __tablename__ = "platform_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[dict] = mapped_column(JSONB, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class PlatformCard(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "platform_cards"

    title: Mapped[str | None] = mapped_column(String(120))
    card_number_encrypted: Mapped[str] = mapped_column(Text)
    card_last4: Mapped[str | None] = mapped_column(String(4))
    card_holder: Mapped[str | None] = mapped_column(String(120))
    card_type: Mapped[str | None] = mapped_column(String(20))  # uzcard/humo/visa/...
    bank: Mapped[str | None] = mapped_column(String(120))
    currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class PlatformAdCampaign(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "platform_ad_campaigns"

    title: Mapped[str] = mapped_column(String(200))
    message_text: Mapped[str] = mapped_column(Text)
    media_file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id"))

    target_mode: Mapped[str] = mapped_column(String(40))
    target_plan_ids: Mapped[list] = mapped_column(JSONB, default=list)
    target_tenant_ids: Mapped[list] = mapped_column(JSONB, default=list)
    client_filters: Mapped[dict] = mapped_column(JSONB, default=dict)
    is_service_notice: Mapped[bool] = mapped_column(Boolean, default=False)

    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[BroadcastStatus] = mapped_column(
        _enum(BroadcastStatus), default=BroadcastStatus.DRAFT, index=True
    )
    total_targets: Mapped[int] = mapped_column(Integer, default=0)
    sent_count: Mapped[int] = mapped_column(Integer, default=0)
    failed_count: Mapped[int] = mapped_column(Integer, default=0)
    created_by: Mapped[str | None] = mapped_column(String(64))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PlatformAdDelivery(Base, UUIDPkMixin):
    __tablename__ = "platform_ad_deliveries"

    campaign_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("platform_ad_campaigns.id", ondelete="CASCADE"), index=True
    )
    tenant_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tenants.id", ondelete="SET NULL"))
    client_id: Mapped[uuid.UUID | None] = mapped_column(String(36))
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    status: Mapped[str] = mapped_column(String(20), default="queued")
    error: Mapped[str | None] = mapped_column(Text)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer(), "sqlite"), primary_key=True, autoincrement=True
    )
    actor_type: Mapped[str | None] = mapped_column(String(32), index=True)
    actor_id: Mapped[str | None] = mapped_column(String(64), index=True)
    tenant_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("tenants.id", ondelete="SET NULL"), index=True
    )
    action: Mapped[str] = mapped_column(String(80), index=True)
    entity_type: Mapped[str | None] = mapped_column(String(64))
    entity_id: Mapped[str | None] = mapped_column(String(64))
    old_values: Mapped[dict | None] = mapped_column(JSONB)
    new_values: Mapped[dict | None] = mapped_column(JSONB)
    ip_address: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
