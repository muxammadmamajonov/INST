"""add first_name/last_name to clients

Revision ID: 0004_client_names
Revises: 0003_model_variants
Create Date: 2026-05-25
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004_client_names"
down_revision: Union[str, None] = "0003_model_variants"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("clients", sa.Column("first_name", sa.String(length=120), nullable=True))
    op.add_column("clients", sa.Column("last_name", sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column("clients", "last_name")
    op.drop_column("clients", "first_name")
