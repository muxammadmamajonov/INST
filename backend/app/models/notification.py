"""In-app notifications (bell icon in the topbar)."""
from __future__ import annotations

from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

from .base import TimestampMixin, dt_aware, uuid_pk

if TYPE_CHECKING:
    pass


class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"

    id: Mapped[uuid_pk]
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    tenant_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), index=True,
    )
    # Source installment for reminder notifications — lets the reminder cron
    # dedup on an indexed (tenant_id, kind, installment_id, created_at) key
    # instead of a leading-wildcard LIKE on the body (#75).
    installment_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("installments.id", ondelete="SET NULL"),
    )
    kind: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    body: Mapped[str | None] = mapped_column(String(1000))
    link: Mapped[str | None] = mapped_column(String(500))
    read_at: Mapped[dt_aware]

    __table_args__ = (
        Index(
            "ix_notifications_reminder_dedup",
            "tenant_id", "kind", "installment_id", "created_at",
        ),
    )
