"""add card_type to payment cards

Revision ID: 0002_card_type
Revises: 0001_initial
Create Date: 2026-05-25

Idempotent: 0001 builds the schema from current model metadata, which already
includes these columns. On legacy DBs that pre-date 0001's snapshot of the
models, this migration adds the columns. On fresh DBs we no-op.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision: str = "0002_card_type"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    insp = inspect(op.get_bind())
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    if not _has_column("platform_cards", "card_type"):
        op.add_column("platform_cards", sa.Column("card_type", sa.String(length=20), nullable=True))
    if not _has_column("tenant_payment_cards", "card_type"):
        op.add_column("tenant_payment_cards", sa.Column("card_type", sa.String(length=20), nullable=True))


def downgrade() -> None:
    if _has_column("tenant_payment_cards", "card_type"):
        op.drop_column("tenant_payment_cards", "card_type")
    if _has_column("platform_cards", "card_type"):
        op.drop_column("platform_cards", "card_type")
