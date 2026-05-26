"""Client payments (cash/card, with receipt + admin review)."""
from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import ClientPaymentStatus, Currency, PaymentMethod
from app.db.base import Base, TimestampMixin, UUIDPkMixin, tenant_fk
from app.db.types import Money


def _enum(e):
    return Enum(e, native_enum=False, length=40, validate_strings=True)


class ClientPayment(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "client_payments"
    __table_args__ = (
        Index("ix_payments_tenant_status", "tenant_id", "status"),
        Index("ix_payments_tenant_created", "tenant_id", "created_at"),
    )

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    client_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("clients.id", ondelete="CASCADE"), index=True
    )
    installment_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("installments.id", ondelete="SET NULL"), index=True
    )
    schedule_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("installment_schedule.id", ondelete="SET NULL")
    )

    amount: Mapped[Decimal] = mapped_column(Money)
    currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    method: Mapped[PaymentMethod] = mapped_column(_enum(PaymentMethod), default=PaymentMethod.CASH)
    status: Mapped[ClientPaymentStatus] = mapped_column(
        _enum(ClientPaymentStatus), default=ClientPaymentStatus.PENDING, index=True
    )

    receipt_file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id"))
    card_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tenant_payment_cards.id"))

    submitted_via: Mapped[str] = mapped_column(String(20), default="bot")  # bot | admin
    submitted_by_telegram_id: Mapped[int | None] = mapped_column(BigInteger)
    reviewed_by_admin_id: Mapped[uuid.UUID | None] = mapped_column(String(36))
    review_reason: Mapped[str | None] = mapped_column(Text)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
