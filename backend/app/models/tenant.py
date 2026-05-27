"""Tenant-scoped: admins, settings, cards, clients, invites."""
from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import ClientStatus, Currency, InviteStatus, TenantRole
from app.db.base import Base, TimestampMixin, UUIDPkMixin, tenant_fk
from app.db.types import JSONB, Money


def _enum(e):
    return Enum(e, native_enum=False, length=40, validate_strings=True)


class TenantAdmin(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "tenant_admins"
    __table_args__ = (
        UniqueConstraint("tenant_id", "telegram_id", name="uq_tenant_admin_tg"),
    )

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    email: Mapped[str | None] = mapped_column(String(255), index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    full_name: Mapped[str | None] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(40))
    role: Mapped[TenantRole] = mapped_column(_enum(TenantRole), default=TenantRole.OWNER)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class TenantSettings(Base, UUIDPkMixin, TimestampMixin):
    """One row per tenant. Business-configurable; edited from the tenant panel."""

    __tablename__ = "tenant_settings"
    __table_args__ = (UniqueConstraint("tenant_id", name="uq_tenant_settings"),)

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    business_name: Mapped[str | None] = mapped_column(String(255))
    welcome_text: Mapped[str | None] = mapped_column(Text)
    support_contact: Mapped[str | None] = mapped_column(String(120))
    language: Mapped[str] = mapped_column(String(5), default="uz")

    allowed_currencies: Mapped[list] = mapped_column(JSONB, default=lambda: ["UZS"])
    default_currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    default_annual_percent: Mapped[Decimal] = mapped_column(Money, default=0)

    # e.g. [5, 1, 0] -> 5 days before, 1 day before, on due date
    reminder_days_before: Mapped[list] = mapped_column(JSONB, default=lambda: [5, 1, 0])
    overdue_repeat_days: Mapped[int] = mapped_column(Integer, default=3)
    reminder_templates: Mapped[dict] = mapped_column(JSONB, default=dict)

    # Quest 5 — daily owner summary push toggle (default on).
    daily_summary_enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")

    extra: Mapped[dict] = mapped_column(JSONB, default=dict)


class TenantPaymentCard(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "tenant_payment_cards"

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    title: Mapped[str | None] = mapped_column(String(120))
    card_number_encrypted: Mapped[str] = mapped_column(Text)
    card_last4: Mapped[str | None] = mapped_column(String(4))
    card_holder: Mapped[str | None] = mapped_column(String(120))
    card_type: Mapped[str | None] = mapped_column(String(20))  # uzcard/humo/visa/...
    bank: Mapped[str | None] = mapped_column(String(120))
    currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class Client(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "clients"
    __table_args__ = (
        UniqueConstraint("tenant_id", "telegram_id", name="uq_client_tenant_tg"),
    )

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    full_name: Mapped[str] = mapped_column(String(255))
    first_name: Mapped[str | None] = mapped_column(String(120))
    last_name: Mapped[str | None] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(40), index=True)
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    telegram_username: Mapped[str | None] = mapped_column(String(64))
    status: Mapped[ClientStatus] = mapped_column(
        _enum(ClientStatus), default=ClientStatus.ACTIVE, index=True
    )
    notes: Mapped[str | None] = mapped_column(Text)


class ClientInvite(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "client_invites"

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    client_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("clients.id", ondelete="CASCADE"), index=True
    )
    installment_id: Mapped[uuid.UUID | None] = mapped_column(String(36))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    status: Mapped[InviteStatus] = mapped_column(
        _enum(InviteStatus), default=InviteStatus.PENDING, index=True
    )
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
