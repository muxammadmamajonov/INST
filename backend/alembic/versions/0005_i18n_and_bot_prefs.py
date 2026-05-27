"""i18n names for brands/models + bot user language prefs

Revision ID: 0005_i18n_and_bot_prefs
Revises: 0004_client_names
Create Date: 2026-05-27

Idempotent — see note in 0002_card_type.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision: str = "0005_i18n_and_bot_prefs"
down_revision: Union[str, None] = "0004_client_names"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, column: str) -> bool:
    insp = inspect(op.get_bind())
    return column in {c["name"] for c in insp.get_columns(table)}


def _has_table(table: str) -> bool:
    insp = inspect(op.get_bind())
    return insp.has_table(table)


def upgrade() -> None:
    if not _has_column("global_brands", "name_ru"):
        op.add_column("global_brands", sa.Column("name_ru", sa.String(length=160), nullable=True))
    if not _has_column("global_models", "name_ru"):
        op.add_column("global_models", sa.Column("name_ru", sa.String(length=160), nullable=True))

    if not _has_table("bot_user_prefs"):
        op.create_table(
            "bot_user_prefs",
            sa.Column("telegram_id", sa.BigInteger(), primary_key=True),
            sa.Column("language", sa.String(length=5), nullable=False, server_default="uz"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )


def downgrade() -> None:
    if _has_table("bot_user_prefs"):
        op.drop_table("bot_user_prefs")
    if _has_column("global_models", "name_ru"):
        op.drop_column("global_models", "name_ru")
    if _has_column("global_brands", "name_ru"):
        op.drop_column("global_brands", "name_ru")
