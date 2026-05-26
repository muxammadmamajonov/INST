"""add variant_attributes to global_models

Revision ID: 0003_model_variants
Revises: 0002_card_type
Create Date: 2026-05-25
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0003_model_variants"
down_revision: Union[str, None] = "0002_card_type"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "global_models",
        sa.Column("variant_attributes", JSONB(), nullable=False, server_default="[]"),
    )


def downgrade() -> None:
    op.drop_column("global_models", "variant_attributes")
