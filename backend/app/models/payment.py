"""Payments (receipts) + per-tenant provider credentials."""
from __future__ import annotations

from datetime import date
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    LargeBinary,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

from .base import TimestampMixin, dt_aware, money, uuid_pk
from .enums import PaymentMethod, PaymentProvider, PaymentStatus, pg_enum

if TYPE_CHECKING:
    from .customer import Customer
    from .installment import Installment
    from .tenant import Tenant
    from .user import User


class Payment(Base, TimestampMixin):
    __tablename__ = "payments"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    installment_id: Mapped[UUID] = mapped_column(
        ForeignKey("installments.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    customer_id: Mapped[UUID] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True,
    )

    amount: Mapped[money]
    method: Mapped[PaymentMethod] = mapped_column(
        pg_enum(PaymentMethod, "payment_method"), nullable=False,
    )
    status: Mapped[PaymentStatus] = mapped_column(
        pg_enum(PaymentStatus, "payment_status"),
        default=PaymentStatus.pending, nullable=False, index=True,
    )

    receipt_image_url: Mapped[str | None] = mapped_column(String(500))
    external_ref: Mapped[str | None] = mapped_column(String(128), index=True)
    provider_payload: Mapped[dict | None] = mapped_column(JSONB)

    paid_at: Mapped[dt_aware]
    submitted_by_user_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
    )
    approved_by_user_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
    )
    approved_at: Mapped[dt_aware]
    notes: Mapped[str | None] = mapped_column(String(500))
    # (#121) Late-fee rows only: the day the fee is accrued for. Backs the partial
    # unique index so a double cron-run can't charge two fees per installment/day.
    fee_date: Mapped[date | None] = mapped_column(Date)

    tenant: Mapped[Tenant] = relationship()
    installment: Mapped[Installment] = relationship(back_populates="payments")
    customer: Mapped[Customer] = relationship()
    submitted_by: Mapped[User | None] = relationship(foreign_keys=[submitted_by_user_id])
    approved_by: Mapped[User | None] = relationship(foreign_keys=[approved_by_user_id])

    __table_args__ = (
        # Provider transaction ids must be unique (cash payments leave it NULL;
        # multiple NULLs are allowed). DB-level idempotency for webhook retries.
        Index(
            "uq_payments_external_ref", "external_ref",
            unique=True, postgresql_where=text("external_ref IS NOT NULL"),
        ),
        # Hot query: WHERE tenant_id=? [AND status=?] ORDER BY created_at DESC.
        Index("ix_payments_tenant_status_created", "tenant_id", "status", "created_at"),
        # (#121) At most one late-fee accrual per installment per day — a double
        # cron-run hits this and raises IntegrityError instead of double-charging.
        Index(
            "uq_payments_late_fee_day", "installment_id", "fee_date",
            unique=True, postgresql_where=text("method = 'late_fee'"),
        ),
        # Unindexed FKs → user delete would seq-scan payments; "my approvals" JOIN.
        Index("ix_payments_submitted_by", "submitted_by_user_id"),
        Index("ix_payments_approved_by", "approved_by_user_id"),
        CheckConstraint("amount > 0", name="amount_pos"),
    )


class TenantPaymentProvider(Base, TimestampMixin):
    """
    Per-tenant credentials for an online payment provider.
    Each tenant can configure their own Click/Payme merchant; platform-level
    fallbacks in env vars are used only for Muddato's own SaaS billing.
    """

    __tablename__ = "tenant_payment_providers"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    provider: Mapped[PaymentProvider] = mapped_column(
        pg_enum(PaymentProvider, "payment_provider"), nullable=False,
    )
    merchant_id: Mapped[str] = mapped_column(String(64), nullable=False)
    service_id: Mapped[str | None] = mapped_column(String(64))   # Click only
    # Stored encrypted at rest in production (TODO: KMS). Schema-level it's just text.
    secret_key_ciphertext: Mapped[str] = mapped_column(String(1024), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    __table_args__ = (
        UniqueConstraint("tenant_id", "provider", name="uq_tenant_provider"),
    )


class ReceiptBlob(Base, TimestampMixin):
    """Binary store for customer-uploaded cash-payment receipt images.

    Kept in its own table (not on ``payments``) so payment lists/queries stay
    light — the row only holds a short capability URL. The image is served
    lazily by an HMAC-signed endpoint, so it loads only when actually rendered.
    """

    __tablename__ = "receipt_blobs"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), index=True,
    )
    content_type: Mapped[str] = mapped_column(String(64), nullable=False)
    # (#96) Exactly one of these holds the bytes: ``object_key`` (receipt lives in
    # a private object-storage bucket) or ``data`` (legacy Postgres blob). ``data``
    # is nullable so object-stored rows don't carry the image in the primary DB.
    object_key: Mapped[str | None] = mapped_column(String(256), nullable=True)
    data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)


class KycBlob(Base, TimestampMixin):
    """Private store for customer/guarantor KYC images — passport / national-ID /
    employment-record scans (#113).

    Mirrors ``ReceiptBlob``, but a KYC blob is reachable ONLY through the
    tenant-authenticated ``/tenant/kyc-media`` proxy — never via an HMAC
    capability URL — so identity photos are never world-readable (the prior
    archive.org path left the bytes public). The bytes live in a private
    object-storage bucket (``object_key``) or, by default, in Postgres (``data``);
    exactly one is set.
    """

    __tablename__ = "kyc_blobs"

    id: Mapped[uuid_pk]
    tenant_id: Mapped[UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    content_type: Mapped[str] = mapped_column(String(64), nullable=False)
    object_key: Mapped[str | None] = mapped_column(String(256))
    data: Mapped[bytes | None] = mapped_column(LargeBinary)
