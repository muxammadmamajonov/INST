"""Plan i18n cleanup: per-language descriptions for the 4 production plans

Revision ID: 0010_plan_i18n_cleanup
Revises: 0009_plan_i18n
Create Date: 2026-05-28

Migration 0009 split the legacy "uz / ru" description strings on the first
" / " separator. That handled Demo cleanly, but Starter / Business / Pro had
extra Uzbek text after the separator that landed in description_ru.

This migration writes clean per-language strings for each known plan slug.
Safe to re-run — uses slug as the WHERE.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0010_plan_i18n_cleanup"
down_revision: Union[str, None] = "0009_plan_i18n"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


PLANS = [
    {
        "slug": "demo",
        "name_ru": "Демо",
        "description": "7 kunlik bepul sinov muddati.",
        "description_ru": "7-дневный бесплатный пробный период.",
    },
    {
        "slug": "starter",
        "name_ru": "Стартер",
        "description": "Kichik biznes uchun. Reklamali.",
        "description_ru": "Для малого бизнеса. С рекламой.",
    },
    {
        "slug": "business",
        "name_ru": "Бизнес",
        "description": "O'rtacha biznes uchun. Reklamasiz.",
        "description_ru": "Для среднего бизнеса. Без рекламы.",
    },
    {
        "slug": "pro",
        "name_ru": "Про",
        "description": "Hammasi cheksiz. AI yordamchi + multi-filial.",
        "description_ru": "Без ограничений. AI-ассистент + мульти-филиал.",
    },
]


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    stmt = sa.text(
        "UPDATE plans SET name_ru = :name_ru, description = :description, "
        "description_ru = :description_ru WHERE slug = :slug"
    )
    for p in PLANS:
        bind.execute(stmt, p)


def downgrade() -> None:
    # Best-effort revert — leaves the columns in place but clears the i18n.
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute("UPDATE plans SET name_ru = NULL, description_ru = NULL")
