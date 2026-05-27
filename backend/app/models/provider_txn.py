"""Provider transaction ledger — unified record for Click/Payme webhooks.

One row per provider transaction. Used to:
 1. De-duplicate webhook callbacks (UNIQUE on provider, provider_txn_id)
 2. Audit signature verification
 3. Link to the platform_payment or client_payment row that received credit
"""
from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, DateTime, JSON, Numeric, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ProviderTransaction(Base):
    __tablename__ = "provider_transactions"
    __table_args__ = (UniqueConstraint("provider", "provider_txn_id", name="uq_provider_txn"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid())
    provider: Mapped[str] = mapped_column(String(16), nullable=False)
    provider_txn_id: Mapped[str] = mapped_column(String(128), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, server_default="UZS")
    state: Mapped[str] = mapped_column(String(20), nullable=False, server_default="created")
    kind: Mapped[str] = mapped_column(String(20), nullable=False, server_default="subscription")

    tenant_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True, index=True)
    client_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    installment_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    platform_payment_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    client_payment_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)

    signature_verified: Mapped[bool] = mapped_column(Boolean, server_default="false", nullable=False)
    raw_request: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    raw_response: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    performed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
