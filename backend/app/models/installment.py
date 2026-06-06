"""Installment plans + their per-month schedule items."""
from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import CheckConstraint, Date, ForeignKey, Index, Integer, Numeric, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

from .base import TimestampMixin, dt_aware, money, uuid_pk
from .enums import InstallmentStatus, pg_enum

if TYPE_CHECKING:
    from .customer import Customer
    from .payment import Payment
    from .product import Product
    from .tenant import Tenant
    from .user import User


class Installment(Base, TimestampMixin):
    __tablename__ = "installments"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    customer_id: Mapped[UUID] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True,
    )
    sold_by_user_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    reference: Mapped[str | None] = mapped_column(String(32), index=True)  # human-friendly code
    # Unique contract number (auto-generated like "MDD-2025-000123"). Used on
    # printed contracts and SMS notifications.
    contract_number: Mapped[str | None] = mapped_column(String(40), index=True)

    status: Mapped[InstallmentStatus] = mapped_column(
        pg_enum(InstallmentStatus, "installment_status"),
        default=InstallmentStatus.draft, nullable=False, index=True,
    )

    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    down_payment: Mapped[money]
    principal: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    interest_rate: Mapped[Decimal | None] = mapped_column(Numeric(6, 4))   # 0.0250 = 2.5 %
    # Per-installment calc overrides (default comes from TenantSettings).
    calc_formula: Mapped[str] = mapped_column(String(24), default="none", nullable=False)
    markup_pct: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    late_fee_pct_per_day: Mapped[Decimal | None] = mapped_column(Numeric(6, 4))

    months: Mapped[int] = mapped_column(Integer, nullable=False)
    monthly_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    paid_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    paid_amount: Mapped[money]
    # (#108) Early-payoff discount recorded when the customer initiates a payoff.
    # While set, the loan is considered settled once
    # ``paid_amount >= principal - payoff_discount_amount`` — otherwise paying the
    # discounted quote would never close the loan and the customer would keep
    # getting dunned for the discount amount.
    payoff_discount_amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))

    # (#119) Reschedule re-anchor. A reschedule changes ``monthly_amount`` mid-loan;
    # ``recompute_state`` counts future progress from the amount/count settled at
    # the reschedule so the already-paid installments aren't re-interpreted at the
    # new monthly (which corrupted ``paid_count``). NULL = never rescheduled.
    resched_base_paid: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    resched_base_count: Mapped[int | None] = mapped_column(Integer)

    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    next_due_date: Mapped[date | None] = mapped_column(Date, index=True)
    closed_at: Mapped[dt_aware]

    notes: Mapped[str | None] = mapped_column(String(1500))

    tenant: Mapped[Tenant] = relationship(back_populates="installments")
    customer: Mapped[Customer] = relationship(back_populates="installments")
    sold_by: Mapped[User | None] = relationship()
    items: Mapped[list[InstallmentItem]] = relationship(
        back_populates="installment", cascade="all, delete-orphan",
    )
    payments: Mapped[list[Payment]] = relationship(
        back_populates="installment", cascade="all, delete-orphan",
    )

    __table_args__ = (
        # Hot list query: WHERE tenant_id=? [AND status=?] ORDER BY next_due/created.
        Index("ix_installments_tenant_status_due", "tenant_id", "status", "next_due_date"),
        Index("ix_installments_tenant_created", "tenant_id", "created_at"),
        # Unindexed FK → parent (user) delete would seq-scan installments.
        Index("ix_installments_sold_by", "sold_by_user_id"),
        # Contract numbers are unique per tenant (NULL drafts allowed).
        Index(
            "uq_installments_tenant_contract", "tenant_id", "contract_number",
            unique=True, postgresql_where=text("contract_number IS NOT NULL"),
        ),
        # Money invariants — an app bug can't persist impossible balances.
        CheckConstraint(
            "total_amount >= 0 AND principal >= 0 AND down_payment >= 0 "
            "AND monthly_amount >= 0 AND paid_amount >= 0",
            name="amounts_nonneg",
        ),
        CheckConstraint("months > 0", name="months_pos"),
        CheckConstraint("down_payment <= total_amount", name="down_le_total"),
    )


class InstallmentItem(Base, TimestampMixin):
    __tablename__ = "installment_items"

    id: Mapped[uuid_pk]
    installment_id: Mapped[UUID] = mapped_column(
        ForeignKey("installments.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    product_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"),
    )
    product_name_snapshot: Mapped[str] = mapped_column(String(160), nullable=False)
    # Reference to the global catalog model the tenant picked (nullable so a
    # tenant can still record a sale of an off-catalog item).
    catalog_model_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("catalog_models.id", ondelete="SET NULL"),
    )
    # Human-readable variant label (e.g. "256GB Black"). Denormalised from
    # the picker so reports survive future template edits.
    variant_label: Mapped[str | None] = mapped_column(String(120))
    serial_number: Mapped[str | None] = mapped_column(String(64))
    qty: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)

    installment: Mapped[Installment] = relationship(back_populates="items")
    product: Mapped[Product | None] = relationship()

    __table_args__ = (
        Index("ix_items_product", "product_id"),
        Index("ix_items_catalog_model", "catalog_model_id"),
        CheckConstraint("qty > 0 AND unit_price >= 0 AND line_total >= 0", name="qty_price_valid"),
    )
