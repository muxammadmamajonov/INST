"""Installments + materialized payment schedule."""
from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import (
    CalcMode,
    Currency,
    InstallmentStatus,
    PaymentFrequency,
    ScheduleStatus,
)
from app.db.base import Base, TimestampMixin, UUIDPkMixin, tenant_fk
from app.db.types import JSONB, Money


def _enum(e):
    return Enum(e, native_enum=False, length=40, validate_strings=True)


class Installment(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "installments"
    __table_args__ = (
        Index("ix_installments_tenant_status", "tenant_id", "status"),
        Index("ix_installments_tenant_client", "tenant_id", "client_id"),
    )

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    client_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("clients.id", ondelete="RESTRICT"), index=True
    )
    product_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("products.id"))
    product_identity_value_id: Mapped[uuid.UUID | None] = mapped_column(String(36))
    product_label: Mapped[str | None] = mapped_column(String(255))  # snapshot

    calc_mode: Mapped[CalcMode] = mapped_column(_enum(CalcMode), default=CalcMode.ANNUAL_SIMPLE)
    currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)

    product_price: Mapped[Decimal] = mapped_column(Money)
    down_payment: Mapped[Decimal] = mapped_column(Money, default=0)
    annual_percent: Mapped[Decimal] = mapped_column(Money, default=0)
    total_markup_percent: Mapped[Decimal] = mapped_column(Money, default=0)

    term_months: Mapped[int] = mapped_column(Integer, default=1)
    periods: Mapped[int] = mapped_column(Integer, default=1)
    frequency: Mapped[PaymentFrequency] = mapped_column(
        _enum(PaymentFrequency), default=PaymentFrequency.MONTHLY
    )
    first_payment_date: Mapped[date] = mapped_column(Date)

    # Computed + stored (deterministic; see installment_service)
    principal: Mapped[Decimal] = mapped_column(Money, default=0)
    markup: Mapped[Decimal] = mapped_column(Money, default=0)
    total_payable: Mapped[Decimal] = mapped_column(Money, default=0)
    paid_amount: Mapped[Decimal] = mapped_column(Money, default=0)
    remaining_amount: Mapped[Decimal] = mapped_column(Money, default=0)
    expected_profit: Mapped[Decimal] = mapped_column(Money, default=0)
    received_profit: Mapped[Decimal] = mapped_column(Money, default=0)

    status: Mapped[InstallmentStatus] = mapped_column(
        _enum(InstallmentStatus), default=InstallmentStatus.ACTIVE, index=True
    )
    reminder_days_before: Mapped[list | None] = mapped_column(JSONB)  # override tenant default
    notes: Mapped[str | None] = mapped_column(Text)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Human-readable contract number, format "MUD-YYYY-NNNNNN" (per tenant+year).
    contract_number: Mapped[str | None] = mapped_column(String(20))
    # Agreement text snapshot + client acceptance (Quest 2).
    agreement_text: Mapped[str | None] = mapped_column(Text)
    agreement_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    schedule: Mapped[list["InstallmentSchedule"]] = relationship(
        back_populates="installment",
        cascade="all, delete-orphan",
        order_by="InstallmentSchedule.seq",
        lazy="selectin",
    )


class InstallmentSchedule(Base, UUIDPkMixin):
    __tablename__ = "installment_schedule"
    __table_args__ = (
        Index("ix_schedule_tenant_due", "tenant_id", "due_date"),
        Index("ix_schedule_installment_seq", "installment_id", "seq"),
        Index("ix_schedule_status_due", "status", "due_date"),
    )

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    installment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("installments.id", ondelete="CASCADE"), index=True
    )
    seq: Mapped[int] = mapped_column(Integer)
    due_date: Mapped[date] = mapped_column(Date, index=True)
    amount: Mapped[Decimal] = mapped_column(Money)
    paid_amount: Mapped[Decimal] = mapped_column(Money, default=0)
    status: Mapped[ScheduleStatus] = mapped_column(
        _enum(ScheduleStatus), default=ScheduleStatus.PENDING, index=True
    )
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_reminder_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    installment: Mapped[Installment] = relationship(back_populates="schedule")
