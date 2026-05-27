"""Payment providers (Click + Payme) — platform-side subscription payments

Revision ID: 0008_payment_providers
Revises: 0007_contracts_reminders
Create Date: 2026-05-27

Adds a unified payment-provider transaction tracker for incoming Click/Payme
webhooks. Idempotent; safe to re-run.

Design notes:
* One row per provider transaction (UNIQUE on (provider, provider_txn_id)).
* Linked optionally to PlatformPayment (for subscription cycles) OR to
  ClientPayment (for end-client installment payments — Phase 1.6).
* `state` mirrors the provider's own state machine:
    - created → paid (Payme/Click "perform")
    - created → cancelled (Payme cancel) / rejected (Click error)
* `signature_verified` is logged so we can audit any suspicious traffic.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect
from sqlalchemy.dialects.postgresql import UUID

revision: str = "0008_payment_providers"
down_revision: Union[str, None] = "0007_contracts_reminders"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(n: str) -> bool:
    return inspect(op.get_bind()).has_table(n)


def upgrade() -> None:
    if not _has_table("provider_transactions"):
        op.create_table(
            "provider_transactions",
            sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("provider", sa.String(length=16), nullable=False),  # click | payme
            sa.Column("provider_txn_id", sa.String(length=128), nullable=False),
            sa.Column("amount", sa.Numeric(18, 2), nullable=False),
            sa.Column("currency", sa.String(length=8), nullable=False, server_default="UZS"),
            sa.Column("state", sa.String(length=20), nullable=False, server_default="created"),
            sa.Column("kind", sa.String(length=20), nullable=False, server_default="subscription"),
            # kind: subscription (platform fee) | installment (end-client)
            sa.Column("tenant_id", UUID(as_uuid=True), nullable=True),
            sa.Column("client_id", UUID(as_uuid=True), nullable=True),
            sa.Column("installment_id", UUID(as_uuid=True), nullable=True),
            sa.Column("platform_payment_id", UUID(as_uuid=True), nullable=True),
            sa.Column("client_payment_id", UUID(as_uuid=True), nullable=True),
            sa.Column("signature_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("raw_request", sa.JSON(), nullable=True),
            sa.Column("raw_response", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("performed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
            sa.UniqueConstraint("provider", "provider_txn_id", name="uq_provider_txn"),
        )
        op.create_index("ix_provider_txn_tenant", "provider_transactions", ["tenant_id"])


def downgrade() -> None:
    if _has_table("provider_transactions"):
        op.drop_table("provider_transactions")
