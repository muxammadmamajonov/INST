"""add card_type to payment cards

Revision ID: 0002_card_type
Revises: 0001_initial
Create Date: 2026-05-25
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0002_card_type"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("platform_cards", sa.Column("card_type", sa.String(length=20), nullable=True))
    op.add_column("tenant_payment_cards", sa.Column("card_type", sa.String(length=20), nullable=True))


def downgrade() -> None:
    op.drop_column("tenant_payment_cards", "card_type")
    op.drop_column("platform_cards", "card_type")
