"""Plan i18n: name_ru + description_ru, split existing slash-joined strings

Revision ID: 0009_plan_i18n
Revises: 0008_payment_providers
Create Date: 2026-05-28

The old approach stored both languages in one column with a " / " separator
("Kichik biznes uchun / Для малого бизнеса"). This migration splits each
existing row into clean uz / ru columns so the landing pricing block can
show one clean string per language.

Idempotent: re-runs are safe.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision: str = "0009_plan_i18n"
down_revision: Union[str, None] = "0008_payment_providers"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(table: str, col: str) -> bool:
    bind = op.get_bind()
    insp = inspect(bind)
    return any(c["name"] == col for c in insp.get_columns(table))


def upgrade() -> None:
    if not _has_column("plans", "name_ru"):
        op.add_column("plans", sa.Column("name_ru", sa.String(length=120), nullable=True))
    if not _has_column("plans", "description_ru"):
        op.add_column("plans", sa.Column("description_ru", sa.Text(), nullable=True))

    # Backfill: split "uz / ru" descriptions stored in the legacy single column.
    # Postgres-only (Supabase is Postgres); SQLite tests skip via NULL handling.
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute(
        """
        UPDATE plans
        SET description_ru = trim(BOTH FROM split_part(description, ' / ', 2)),
            description    = trim(BOTH FROM split_part(description, ' / ', 1))
        WHERE description LIKE '% / %'
          AND (description_ru IS NULL OR description_ru = '')
        """
    )

    # name itself wasn't slash-joined; mirror name → name_ru so the UI has
    # something to show until a human curates per-language plan names.
    op.execute(
        """
        UPDATE plans
        SET name_ru = name
        WHERE name_ru IS NULL OR name_ru = ''
        """
    )


def downgrade() -> None:
    if _has_column("plans", "description_ru"):
        op.drop_column("plans", "description_ru")
    if _has_column("plans", "name_ru"):
        op.drop_column("plans", "name_ru")
