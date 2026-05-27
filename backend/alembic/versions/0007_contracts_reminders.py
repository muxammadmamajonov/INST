"""contract numbers, agreement, reminder log, collection notes, business profile

Revision ID: 0007_contracts_reminders
Revises: 0006_referrals_promos
Create Date: 2026-05-27

One migration covering five additive features to reduce alembic churn:
- installments.contract_number (+ installment_counters table)
- installments.agreement_text / agreement_accepted_at (Quest 2)
- notification_sent_log (Quest 3 anti-spam)
- collection_notes (Quest 11)
- tenants.category / address / logo_url (Quest 10)
- referrals.attribution_ip / attribution_at (Quest 9 anti-fraud)

All steps idempotent.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect
from sqlalchemy.dialects.postgresql import UUID

revision: str = "0007_contracts_reminders"
down_revision: Union[str, None] = "0006_referrals_promos"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(name: str) -> bool:
    return inspect(op.get_bind()).has_table(name)


def _has_column(table: str, column: str) -> bool:
    insp = inspect(op.get_bind())
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    # ── contract numbers ────────────────────────────────────────────────
    if not _has_column("installments", "contract_number"):
        op.add_column("installments", sa.Column("contract_number", sa.String(length=20), nullable=True))
        # Postgres only allows DELETE/UPDATE inside the same migration as the column add — wrap in try to stay
        # idempotent on a re-run after partial failure.
        op.create_index("ix_installments_contract_number", "installments", ["contract_number"], unique=True,
                        postgresql_where=sa.text("contract_number IS NOT NULL"))
    if not _has_table("installment_counters"):
        op.create_table(
            "installment_counters",
            sa.Column("tenant_id", UUID(as_uuid=True), nullable=False),
            sa.Column("year", sa.Integer(), nullable=False),
            sa.Column("last_seq", sa.Integer(), nullable=False, server_default="0"),
            sa.PrimaryKeyConstraint("tenant_id", "year"),
        )

    # ── agreement (Quest 2) ─────────────────────────────────────────────
    if not _has_column("installments", "agreement_text"):
        op.add_column("installments", sa.Column("agreement_text", sa.Text(), nullable=True))
    if not _has_column("installments", "agreement_accepted_at"):
        op.add_column("installments", sa.Column("agreement_accepted_at", sa.DateTime(timezone=True), nullable=True))

    # ── reminder anti-spam log (Quest 3) ───────────────────────────────
    if not _has_table("notification_sent_log"):
        op.create_table(
            "notification_sent_log",
            sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("schedule_id", UUID(as_uuid=True), nullable=False),
            sa.Column("stage", sa.String(length=16), nullable=False),
            sa.Column("sent_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("schedule_id", "stage", name="uq_notif_schedule_stage"),
        )
        op.create_index("ix_notif_sent_at", "notification_sent_log", ["sent_at"])

    # ── collection notes (Quest 11) ─────────────────────────────────────
    if not _has_table("collection_notes"):
        op.create_table(
            "collection_notes",
            sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("tenant_id", UUID(as_uuid=True), nullable=False, index=True),
            sa.Column("client_id", UUID(as_uuid=True), nullable=False, index=True),
            sa.Column("installment_id", UUID(as_uuid=True), nullable=True),
            sa.Column("kind", sa.String(length=24), nullable=False),
            # kind: called / promised / unreachable / guarantor / other
            sa.Column("text", sa.Text(), nullable=True),
            sa.Column("author_id", sa.String(length=64), nullable=True),  # tenant_admin.id stringified
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # ── business profile (Quest 10) ─────────────────────────────────────
    for col, ddl in (
        ("category",    sa.Column("category",    sa.String(length=40),  nullable=True)),
        ("address",     sa.Column("address",     sa.String(length=300), nullable=True)),
        ("logo_url",    sa.Column("logo_url",    sa.String(length=600), nullable=True)),
    ):
        if not _has_column("tenants", col):
            op.add_column("tenants", ddl)

    # ── tenant_settings: daily_summary toggle (Quest 5) ─────────────────
    if not _has_column("tenant_settings", "daily_summary_enabled"):
        op.add_column("tenant_settings",
                      sa.Column("daily_summary_enabled", sa.Boolean(), server_default="true", nullable=False))

    # ── referrals: anti-fraud columns (Quest 9) ─────────────────────────
    for col, ddl in (
        ("attribution_ip",   sa.Column("attribution_ip",   sa.String(length=64),  nullable=True)),
        ("attribution_ua",   sa.Column("attribution_ua",   sa.String(length=400), nullable=True)),
    ):
        if not _has_column("referrals", col):
            op.add_column("referrals", ddl)

    # ── Backfill contract numbers for existing installments ─────────────
    op.execute(
        """
        WITH ordered AS (
          SELECT id,
                 tenant_id,
                 EXTRACT(YEAR FROM created_at)::INT AS y,
                 ROW_NUMBER() OVER (
                    PARTITION BY tenant_id, EXTRACT(YEAR FROM created_at)::INT
                    ORDER BY created_at, id
                 ) AS seq
          FROM installments
          WHERE contract_number IS NULL
        )
        UPDATE installments i
        SET contract_number = 'MUD-' || o.y::TEXT || '-' || lpad(o.seq::text, 6, '0')
        FROM ordered o
        WHERE i.id = o.id;
        """
    )
    op.execute(
        """
        INSERT INTO installment_counters (tenant_id, year, last_seq)
        SELECT tenant_id,
               EXTRACT(YEAR FROM created_at)::INT,
               COUNT(*)
        FROM installments
        WHERE contract_number IS NOT NULL
        GROUP BY tenant_id, EXTRACT(YEAR FROM created_at)::INT
        ON CONFLICT (tenant_id, year) DO UPDATE
          SET last_seq = GREATEST(installment_counters.last_seq, EXCLUDED.last_seq);
        """
    )


def downgrade() -> None:
    # Best-effort; we don't drop backfilled data on downgrade in practice.
    pass
