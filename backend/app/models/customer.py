"""Customers — end clients of a tenant's shop."""
from __future__ import annotations

from decimal import Decimal
from typing import TYPE_CHECKING
from uuid import UUID

from datetime import date

from sqlalchemy import BigInteger, Date, ForeignKey, Index, Numeric, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

from .base import TimestampMixin, phone_t, text_short, uuid_pk
from .enums import CustomerStatus, pg_enum

if TYPE_CHECKING:
    from .tenant import Tenant
    from .installment import Installment


class Customer(Base, TimestampMixin):
    __tablename__ = "customers"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    full_name: Mapped[text_short] = mapped_column(nullable=False)
    phone: Mapped[str] = mapped_column(String(32), nullable=False)
    secondary_phone: Mapped[phone_t]
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, index=True)
    # Legacy combined field, kept for backwards-compat (auto-derived from series+number)
    passport_id: Mapped[str | None] = mapped_column(String(32))
    passport_series: Mapped[str | None] = mapped_column(String(8))    # e.g. "AA"
    passport_number: Mapped[str | None] = mapped_column(String(16))   # e.g. "1234567"
    # JSHSHIR (Jismoniy Shaxslarning Shaxsiy Identifikasiya Raqami) — Uzbek
    # 14-digit individual taxpayer / national identifier.
    jshshir: Mapped[str | None] = mapped_column(String(14), index=True)
    birthdate: Mapped[date | None] = mapped_column(Date)
    passport_photo_urls: Mapped[list[str]] = mapped_column(JSONB, default=list)
    # ── employment / income (Round 22 — telefon-shop kit) ───────────
    employment_place: Mapped[str | None] = mapped_column(String(200))
    monthly_income:   Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    # "Mehnat daftarchasi" (employment record book) scan URLs.
    mehnat_daftarchasi_photo_urls: Mapped[list[str]] = mapped_column(JSONB, default=list)
    address: Mapped[str | None] = mapped_column(String(500))
    notes: Mapped[str | None] = mapped_column(String(1000))
    status: Mapped[CustomerStatus] = mapped_column(
        pg_enum(CustomerStatus, "customer_status"),
        default=CustomerStatus.active, nullable=False, index=True,
    )
    metadata_json: Mapped[dict] = mapped_column("metadata", JSONB, default=dict)

    tenant: Mapped["Tenant"] = relationship(back_populates="customers")
    installments: Mapped[list["Installment"]] = relationship(back_populates="customer")

    __table_args__ = (
        UniqueConstraint("tenant_id", "phone", name="uq_customer_tenant_phone"),
        # Hot list query: WHERE tenant_id=? ORDER BY created_at DESC.
        Index("ix_customers_tenant_created", "tenant_id", "created_at"),
    )
