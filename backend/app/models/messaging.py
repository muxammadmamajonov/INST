"""SMS fallback + per-customer notification channel preferences (Round 25).

Two tables:
  * ``notification_channels`` — per-customer opt-in record for each delivery
    channel (telegram / sms / email). The reminder cron consults these to
    decide whether SMS fallback is allowed for a given customer.
  * ``sms_messages`` — one row per outbound SMS, used both as an audit log
    and as the source of truth for monthly budget enforcement (sum of
    ``cost_uzs`` for the current month vs ``tenant_settings.sms_budget_uzs_per_month``).
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

from .base import TimestampMixin, uuid_pk
from .enums import NotificationChannelType, SmsStatus, pg_enum

if TYPE_CHECKING:
    pass


class NotificationChannel(Base, TimestampMixin):
    __tablename__ = "notification_channels"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    customer_id: Mapped[UUID] = mapped_column(
        ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    channel: Mapped[NotificationChannelType] = mapped_column(
        pg_enum(NotificationChannelType, "notification_channel_type"), nullable=False,
    )
    # True for the customer's preferred channel — reminders try this first.
    is_primary: Mapped[bool] = mapped_column(default=False, nullable=False)
    # NULL means the customer hasn't explicitly opted in; the channel row
    # exists only to record a preference. SMS fallback requires opt-in OR
    # the absence of a working Telegram link (see scheduler).
    opted_in_at: Mapped[datetime | None] = mapped_column(nullable=True)

    __table_args__ = (
        UniqueConstraint("customer_id", "channel", name="uq_notif_channel_customer_channel"),
    )


class SmsMessage(Base, TimestampMixin):
    __tablename__ = "sms_messages"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    customer_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), index=True,
    )
    # Source installment + reminder kind, used for same-day dedup so a missed
    # cron + manual catch-up never double-sends.
    installment_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("installments.id", ondelete="SET NULL"),
    )
    kind: Mapped[str] = mapped_column(String(40), nullable=False, default="manual", index=True)

    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    text: Mapped[str] = mapped_column(String(1000), nullable=False)
    parts: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    cost_uzs: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"), nullable=False)
    status: Mapped[SmsStatus] = mapped_column(
        pg_enum(SmsStatus, "sms_status"), default=SmsStatus.pending, nullable=False, index=True,
    )
    provider_message_id: Mapped[str | None] = mapped_column(String(64))
    error: Mapped[str | None] = mapped_column(String(500))
