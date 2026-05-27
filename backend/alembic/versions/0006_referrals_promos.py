"""referrals, referral_codes, referral_rewards, promo_codes, promo_redemptions

Revision ID: 0006_referrals_promos
Revises: 0005_i18n_and_bot_prefs
Create Date: 2026-05-27

Idempotent — see note in 0002_card_type.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision: str = "0006_referrals_promos"
down_revision: Union[str, None] = "0005_i18n_and_bot_prefs"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(name: str) -> bool:
    return inspect(op.get_bind()).has_table(name)


def _has_column(table: str, column: str) -> bool:
    insp = inspect(op.get_bind())
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    # --- referral_codes: each user has exactly one stable code/link ---
    if not _has_table("referral_codes"):
        op.create_table(
            "referral_codes",
            sa.Column("user_telegram_id", sa.BigInteger(), primary_key=True),
            sa.Column("code", sa.String(length=16), nullable=False, unique=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_referral_codes_code", "referral_codes", ["code"], unique=True)

    # --- referrals: one row per *invitee* (referral counts once) ---
    if not _has_table("referrals"):
        op.create_table(
            "referrals",
            sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("inviter_telegram_id", sa.BigInteger(), nullable=False, index=True),
            sa.Column("invitee_telegram_id", sa.BigInteger(), nullable=False, unique=True),
            sa.Column("invitee_tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=True),
            sa.Column("status", sa.String(length=16), nullable=False, server_default="pending"),
            sa.Column("reject_reason", sa.String(length=200), nullable=True),
            sa.Column("source", sa.String(length=40), nullable=True),  # bot_start / mini_app / etc.
            sa.Column("qualified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("rewarded_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_referrals_status", "referrals", ["status"])
        op.create_check_constraint("ck_referrals_no_self", "referrals",
                                   "inviter_telegram_id <> invitee_telegram_id")

    # --- referral_rewards: ledger of bonuses earned by the inviter ---
    if not _has_table("referral_rewards"):
        op.create_table(
            "referral_rewards",
            sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("user_telegram_id", sa.BigInteger(), nullable=False, index=True),
            sa.Column("referral_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=True),
            sa.Column("kind", sa.String(length=40), nullable=False),  # discount_next_month | one_month_free | partner_status
            sa.Column("value_amount", sa.Numeric(18, 2), nullable=True),
            sa.Column("currency", sa.String(length=8), nullable=True),
            sa.Column("applied_to_tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=True),
            sa.Column("is_used", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("note", sa.String(length=400), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # --- promo_codes: platform-owner-issued discount codes ---
    if not _has_table("promo_codes"):
        op.create_table(
            "promo_codes",
            sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("code", sa.String(length=32), nullable=False, unique=True),
            sa.Column("kind", sa.String(length=20), nullable=False),  # percent | fixed | free_days
            sa.Column("value", sa.Numeric(18, 2), nullable=False),
            sa.Column("currency", sa.String(length=8), nullable=True),
            sa.Column("audience", sa.String(length=40), nullable=False, server_default="all"),
            # all | non_tenant | active_tenants | new_signups
            sa.Column("max_redemptions", sa.Integer(), nullable=True),
            sa.Column("max_per_user", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("note", sa.String(length=400), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_promo_codes_code", "promo_codes", ["code"], unique=True)

    if not _has_table("promo_redemptions"):
        op.create_table(
            "promo_redemptions",
            sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("promo_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False, index=True),
            sa.Column("user_telegram_id", sa.BigInteger(), nullable=False, index=True),
            sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=True),
            sa.Column("redeemed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    # --- enrich bot_user_prefs so the platform admin can manage non-tenant users ---
    if not _has_column("bot_user_prefs", "first_name"):
        op.add_column("bot_user_prefs", sa.Column("first_name", sa.String(length=120), nullable=True))
    if not _has_column("bot_user_prefs", "last_name"):
        op.add_column("bot_user_prefs", sa.Column("last_name", sa.String(length=120), nullable=True))
    if not _has_column("bot_user_prefs", "username"):
        op.add_column("bot_user_prefs", sa.Column("username", sa.String(length=64), nullable=True))
    if not _has_column("bot_user_prefs", "phone"):
        op.add_column("bot_user_prefs", sa.Column("phone", sa.String(length=20), nullable=True))
    if not _has_column("bot_user_prefs", "last_seen_at"):
        op.add_column("bot_user_prefs", sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    for tbl in ("promo_redemptions", "promo_codes", "referral_rewards", "referrals", "referral_codes"):
        if _has_table(tbl):
            op.drop_table(tbl)
    for col in ("last_seen_at", "phone", "username", "last_name", "first_name"):
        if _has_column("bot_user_prefs", col):
            op.drop_column("bot_user_prefs", col)
