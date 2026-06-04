"""Tenant ledger money: Integer -> Numeric(14,2) + non-negativity CHECKs (#69)

The tenant prepaid-balance ledger stored money as INTEGER while every other
money column in the schema is Numeric(14,2). That inconsistency invites silent
int/Decimal truncation and implicit-cast bugs wherever ledger money meets the
rest of the money model (plans, installments, payments). This converts the four
ledger money columns to Numeric(14,2) and codifies their invariants — balance
and balance_after non-negative, top-up amount strictly positive — as CHECK
constraints.

These tables (tenants, tenant_balance_txns, tenant_topups) are small, so the
table-rewrite an ALTER TYPE incurs is cheap here; the large/destructive-migration
deploy-safety work is tracked separately (#76).

Revision ID: r68ledgernum
Revises: r67notifinst
"""
from __future__ import annotations

import sqlalchemy as sa

from alembic import op

revision = "r68ledgernum"
down_revision = "r67notifinst"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # INTEGER -> NUMERIC(14,2). USING makes the cast explicit — Postgres will not
    # implicitly change a column's type without it.
    op.alter_column(
        "tenants", "balance",
        existing_type=sa.Integer(), type_=sa.Numeric(14, 2),
        existing_nullable=False, postgresql_using="balance::numeric(14,2)",
    )
    op.alter_column(
        "tenant_balance_txns", "amount",
        existing_type=sa.Integer(), type_=sa.Numeric(14, 2),
        existing_nullable=False, postgresql_using="amount::numeric(14,2)",
    )
    op.alter_column(
        "tenant_balance_txns", "balance_after",
        existing_type=sa.Integer(), type_=sa.Numeric(14, 2),
        existing_nullable=False, postgresql_using="balance_after::numeric(14,2)",
    )
    op.alter_column(
        "tenant_topups", "amount",
        existing_type=sa.Integer(), type_=sa.Numeric(14, 2),
        existing_nullable=False, postgresql_using="amount::numeric(14,2)",
    )

    op.create_check_constraint(
        op.f("ck_tenants_balance_nonneg"), "tenants", "balance >= 0",
    )
    op.create_check_constraint(
        op.f("ck_tenant_balance_txns_balance_after_nonneg"),
        "tenant_balance_txns", "balance_after >= 0",
    )
    op.create_check_constraint(
        op.f("ck_tenant_topups_amount_positive"), "tenant_topups", "amount > 0",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_tenant_topups_amount_positive"), "tenant_topups", type_="check")
    op.drop_constraint(
        op.f("ck_tenant_balance_txns_balance_after_nonneg"),
        "tenant_balance_txns", type_="check",
    )
    op.drop_constraint(op.f("ck_tenants_balance_nonneg"), "tenants", type_="check")

    op.alter_column(
        "tenant_topups", "amount",
        existing_type=sa.Numeric(14, 2), type_=sa.Integer(),
        existing_nullable=False, postgresql_using="amount::integer",
    )
    op.alter_column(
        "tenant_balance_txns", "balance_after",
        existing_type=sa.Numeric(14, 2), type_=sa.Integer(),
        existing_nullable=False, postgresql_using="balance_after::integer",
    )
    op.alter_column(
        "tenant_balance_txns", "amount",
        existing_type=sa.Numeric(14, 2), type_=sa.Integer(),
        existing_nullable=False, postgresql_using="amount::integer",
    )
    op.alter_column(
        "tenants", "balance",
        existing_type=sa.Numeric(14, 2), type_=sa.Integer(),
        existing_nullable=False, postgresql_using="balance::integer",
    )
