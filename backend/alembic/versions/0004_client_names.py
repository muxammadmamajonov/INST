"""add first_name/last_name to clients

Revision ID: 0004_client_names
Revises: 0003_model_variants
Create Date: 2026-05-25

Idempotent — see note in 0002_card_type.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision: str = "0004_client_names"
down_revision: Union[str, None] = "0003_model_variants"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    insp = inspect(op.get_bind())
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    if not _has_column("clients", "first_name"):
        op.add_column("clients", sa.Column("first_name", sa.String(length=120), nullable=True))
    if not _has_column("clients", "last_name"):
        op.add_column("clients", sa.Column("last_name", sa.String(length=120), nullable=True))


def downgrade() -> None:
    if _has_column("clients", "last_name"):
        op.drop_column("clients", "last_name")
    if _has_column("clients", "first_name"):
        op.drop_column("clients", "first_name")
