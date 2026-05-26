"""add variant_attributes to global_models

Revision ID: 0003_model_variants
Revises: 0002_card_type
Create Date: 2026-05-25

Idempotent — see note in 0002_card_type.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0003_model_variants"
down_revision: Union[str, None] = "0002_card_type"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    insp = inspect(op.get_bind())
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    if not _has_column("global_models", "variant_attributes"):
        op.add_column(
            "global_models",
            sa.Column("variant_attributes", JSONB(), nullable=False, server_default="[]"),
        )


def downgrade() -> None:
    if _has_column("global_models", "variant_attributes"):
        op.drop_column("global_models", "variant_attributes")
