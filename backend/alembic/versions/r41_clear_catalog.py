"""Clear catalog categories / brands / models (Round 41)

One-off data reset so the operator can enter the real catalog from scratch.
Only the catalog hierarchy is cleared — colours (catalog_colors) are kept.
References from installment_items / products to a model are ON DELETE SET NULL,
so historical sales are preserved (the snapshot name/variant stays on the row).

Revision ID: r41clearcatalog
Revises: r40morecolors
Create Date: 2026-05-31 15:00:00+00:00
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "r41clearcatalog"
down_revision = "r40morecolors"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Delete children → parents (models reference brands; brands reference
    # categories). Installment/product FKs to a model are SET NULL.
    op.execute(sa.text("DELETE FROM catalog_models"))
    op.execute(sa.text("DELETE FROM catalog_brands"))
    op.execute(sa.text("DELETE FROM catalog_categories"))


def downgrade() -> None:
    # Deleted seed data cannot be restored.
    pass
