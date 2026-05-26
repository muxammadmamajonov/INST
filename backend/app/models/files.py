"""Uploaded files (receipts/images) + notification log."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    DateTime,
    Enum,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import FileKind, NotificationChannel, NotificationStatus
from app.db.base import Base, TimestampMixin, UUIDPkMixin
from app.db.types import JSONB


def _enum(e):
    return Enum(e, native_enum=False, length=40, validate_strings=True)


class File(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "files"

    # Nullable tenant_id: platform-level files (ad media, platform receipts) too.
    tenant_id: Mapped[uuid.UUID | None] = mapped_column(String(36), index=True)
    kind: Mapped[FileKind] = mapped_column(_enum(FileKind), default=FileKind.OTHER)

    telegram_file_id: Mapped[str | None] = mapped_column(String(255))
    telegram_file_unique_id: Mapped[str | None] = mapped_column(String(255))
    mime_type: Mapped[str | None] = mapped_column(String(120))
    original_filename: Mapped[str | None] = mapped_column(String(255))
    file_size: Mapped[int | None] = mapped_column(BigInteger)
    storage_path: Mapped[str | None] = mapped_column(String(512))
    storage_driver: Mapped[str | None] = mapped_column(String(20))

    uploaded_by_type: Mapped[str | None] = mapped_column(String(32))
    uploaded_by_id: Mapped[str | None] = mapped_column(String(64))


class Notification(Base, UUIDPkMixin):
    __tablename__ = "notifications"

    tenant_id: Mapped[uuid.UUID | None] = mapped_column(String(36), index=True)
    channel: Mapped[NotificationChannel] = mapped_column(
        _enum(NotificationChannel), default=NotificationChannel.TELEGRAM
    )
    target_telegram_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    bot_scope: Mapped[str] = mapped_column(String(20), default="tenant")  # tenant | constructor
    title: Mapped[str | None] = mapped_column(String(255))
    body: Mapped[str | None] = mapped_column(Text)
    payload: Mapped[dict] = mapped_column(JSONB, default=dict)
    status: Mapped[NotificationStatus] = mapped_column(
        _enum(NotificationStatus), default=NotificationStatus.PENDING, index=True
    )
    error: Mapped[str | None] = mapped_column(Text)
    retries: Mapped[int] = mapped_column(Integer, default=0)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
