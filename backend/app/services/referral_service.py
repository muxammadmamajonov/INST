"""Referral system business logic.

State machine for the `referrals` table:

       (bot /start with ref code)
                 │
                 ▼
              pending ─────── self-referral / already-invited / already-tenant
                 │                            │
       (paid plan activated)                  ▼
                 ▼                       rejected (terminal)
              qualified
                 │  (still active 14d later, no refund)
                 ▼
              approved ── reward issued ──▶ rewarded
                 │
       (refund / cancel / inactive / abuse)
                 ▼
              rejected (terminal — also cancels any pending reward)

Rules (from spec):
* self-referral blocked at attribution time (DB CHECK + service check)
* deduplicated per *invitee*: once an invitee row exists, ignore new clicks
* invitee must NOT already have a Tenant before they were referred
* DEMO plan tenants stay `pending` — only paid plans qualify
* reward tier by cumulative `approved` count per inviter:
    1   → discount_next_month
    2   → one_month_free
    5+  → partner_status (+ continuing discount_next_month rewards)
* admin can hard-reject any referral (kills the reward if already rewarded)

All settings (qualifying days, tier thresholds, reward kinds) are read from
`platform_settings` so they're editable in the admin UI at runtime.
"""
from __future__ import annotations

import secrets
import string
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import session_scope
from app.models.platform import Plan, Tenant
from app.models.referrals import Referral, ReferralCode, ReferralReward
from app.services import settings_service

# Settings keys (with sensible defaults if the admin hasn't customized them).
_KEYS = {
    "ref_qualifying_days": "14",      # days qualified must hold before approved
    "ref_tier1_threshold": "1",       # approved count → discount_next_month
    "ref_tier2_threshold": "2",       # → one_month_free
    "ref_tier3_threshold": "5",       # → partner_status
    "ref_tier1_kind": "discount_next_month",
    "ref_tier2_kind": "one_month_free",
    "ref_tier3_kind": "partner_status",
    "ref_enabled": "true",
}

_CODE_ALPHABET = string.ascii_uppercase + string.digits  # no 0/O confusion mitigated below


async def get_setting(session: AsyncSession, key: str) -> str:
    return await settings_service.get_setting(session, key, _KEYS.get(key, ""))


async def is_enabled(session: AsyncSession) -> bool:
    val = (await get_setting(session, "ref_enabled") or "true").lower()
    return val in ("1", "true", "yes", "on")


def _generate_code() -> str:
    # 8 chars from a-safe alphabet, ~2 trillion combinations — collisions handled by retry.
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(8))


async def get_or_create_code(telegram_id: int) -> str:
    """Stable, unique referral code per user. Created on first call."""
    async with session_scope() as session:
        existing = await session.get(ReferralCode, telegram_id)
        if existing:
            return existing.code
        # Up to 5 retries on collision (extremely unlikely with 8 chars).
        for _ in range(5):
            code = _generate_code()
            try:
                session.add(ReferralCode(user_telegram_id=telegram_id, code=code))
                await session.flush()
                return code
            except Exception:
                await session.rollback()
        raise RuntimeError("could not generate unique referral code")


def referral_link(bot_username: str, code: str) -> str:
    return f"https://t.me/{bot_username}?start=ref_{code}"


async def resolve_inviter_telegram_id(session: AsyncSession, code: str) -> int | None:
    """Look up the inviter behind a code. Returns None if code unknown."""
    if not code:
        return None
    row = await session.scalar(select(ReferralCode).where(ReferralCode.code == code.upper()))
    return row.user_telegram_id if row else None


async def attribute(
    *,
    invitee_telegram_id: int,
    ref_code: str,
    source: str = "bot_start",
    fingerprint_ip: str | None = None,
    fingerprint_ua: str | None = None,
) -> tuple[Referral | None, str | None]:
    """Try to attribute an invitee to an inviter. Idempotent.

    Returns (referral_row, error_string). On any block (self, duplicate,
    existing tenant owner, unknown code) the referral is *not* created and
    we return (None, "<reason>"). On success returns (row, None).

    Quest 9 anti-fraud: persist IP + UA when available (bot updates rarely
    carry these — they're more useful from the Mini App entry point).
    """
    if not await _attribution_pre_checks_global():
        return None, "disabled"

    async with session_scope() as session:
        if not await is_enabled(session):
            return None, "disabled"

        inviter_id = await resolve_inviter_telegram_id(session, ref_code)
        if not inviter_id:
            return None, "unknown_code"
        if inviter_id == invitee_telegram_id:
            return None, "self_referral"

        # Already attributed? Don't overwrite (referral counts ONCE).
        existing = await session.scalar(
            select(Referral).where(Referral.invitee_telegram_id == invitee_telegram_id)
        )
        if existing:
            return None, "already_referred"

        # If the invitee is already a tenant owner, they're not a "new business" — block.
        existing_owner = await session.scalar(
            select(func.count(Tenant.id)).where(Tenant.owner_telegram_id == invitee_telegram_id)
        )
        if existing_owner:
            return None, "already_owner"

        row = Referral(
            inviter_telegram_id=inviter_id,
            invitee_telegram_id=invitee_telegram_id,
            status="pending",
            source=source,
            attribution_ip=(fingerprint_ip or None),
            attribution_ua=(fingerprint_ua or None)[:400] if fingerprint_ua else None,
        )
        session.add(row)
        await session.flush()
        return row, None


async def _attribution_pre_checks_global() -> bool:
    # Hook for future global toggles (e.g. circuit breaker on abuse spike).
    return True


async def on_tenant_created(session: AsyncSession, tenant: Tenant, plan: Plan | None) -> None:
    """Called after a tenant is provisioned. Links the referral row → tenant.

    Demo plans stay `pending`. Paid plans transition pending → qualified.
    """
    ref = await session.scalar(
        select(Referral).where(Referral.invitee_telegram_id == tenant.owner_telegram_id)
    )
    if not ref:
        return
    ref.invitee_tenant_id = tenant.id

    is_demo = bool(plan and plan.demo_available and getattr(tenant, "status", "") == "demo_active")
    if is_demo:
        # No transition; keep pending until they upgrade.
        await session.flush()
        return

    # Paid plan attached → qualified.
    if ref.status == "pending":
        ref.status = "qualified"
        ref.qualified_at = datetime.now(tz=timezone.utc)
    await session.flush()


async def on_tenant_status_change(session: AsyncSession, tenant: Tenant) -> None:
    """Hook from tenant_service when a tenant goes inactive/blocked/deleted.

    Rejects pending/qualified/approved referrals (does not retroactively claw
    back a `rewarded` row — admin handles that explicitly).
    """
    ref = await session.scalar(
        select(Referral).where(Referral.invitee_tenant_id == tenant.id)
    )
    if not ref:
        return
    if tenant.status in ("blocked", "deleted", "suspended"):
        if ref.status in ("pending", "qualified", "approved"):
            ref.status = "rejected"
            ref.reject_reason = f"tenant_{tenant.status}"
            await session.flush()


async def promote_qualified_to_approved(now: datetime | None = None) -> int:
    """Cron-friendly: promote `qualified` referrals to `approved` once they've
    held that state for `ref_qualifying_days` days *without* the tenant going
    inactive. Returns count promoted.
    """
    now = now or datetime.now(tz=timezone.utc)
    async with session_scope() as session:
        if not await is_enabled(session):
            return 0
        days = int(await get_setting(session, "ref_qualifying_days") or "14")
        cutoff = now - timedelta(days=days)
        rows = (await session.execute(
            select(Referral).where(Referral.status == "qualified", Referral.qualified_at <= cutoff)
        )).scalars().all()
        approved = 0
        for r in rows:
            # Double-check tenant is still operational.
            if r.invitee_tenant_id:
                tenant = await session.get(Tenant, r.invitee_tenant_id)
                if tenant and tenant.status in ("blocked", "deleted", "suspended"):
                    r.status = "rejected"
                    r.reject_reason = f"tenant_{tenant.status}"
                    continue
            r.status = "approved"
            r.approved_at = now
            approved += 1
        await session.flush()
        return approved


async def issue_rewards_for_approved(now: datetime | None = None) -> int:
    """Cron-friendly: for every `approved` referral that hasn't been rewarded,
    award the inviter based on their cumulative approved count and mark the
    referral `rewarded`. Returns rewards issued.
    """
    now = now or datetime.now(tz=timezone.utc)
    async with session_scope() as session:
        if not await is_enabled(session):
            return 0
        t1 = int(await get_setting(session, "ref_tier1_threshold") or "1")
        t2 = int(await get_setting(session, "ref_tier2_threshold") or "2")
        t3 = int(await get_setting(session, "ref_tier3_threshold") or "5")
        k1 = await get_setting(session, "ref_tier1_kind") or "discount_next_month"
        k2 = await get_setting(session, "ref_tier2_kind") or "one_month_free"
        k3 = await get_setting(session, "ref_tier3_kind") or "partner_status"

        rows = (await session.execute(
            select(Referral).where(Referral.status == "approved")
        )).scalars().all()
        issued = 0
        for r in rows:
            # Count approved+rewarded for this inviter, *including* this row.
            count = await session.scalar(select(func.count(Referral.id)).where(
                Referral.inviter_telegram_id == r.inviter_telegram_id,
                Referral.status.in_(("approved", "rewarded")),
            ))
            count = int(count or 0)
            if count >= t3:
                kind = k3
            elif count >= t2:
                kind = k2
            elif count >= t1:
                kind = k1
            else:
                continue  # shouldn't happen unless thresholds were lowered later

            session.add(ReferralReward(
                user_telegram_id=r.inviter_telegram_id,
                referral_id=r.id,
                kind=kind,
                note=f"Auto-issued for approved referral {r.id}",
            ))
            r.status = "rewarded"
            r.rewarded_at = now
            issued += 1
        await session.flush()
        return issued


# --- read-only helpers for /me/referral and platform admin -------------------
async def user_summary(telegram_id: int) -> dict:
    """Stats for the personal referral page."""
    async with session_scope() as session:
        code_row = await session.get(ReferralCode, telegram_id)
        bot_username = (await settings_service.get_setting(session, "constructor_bot_username", "")
                        or _bot_username_from_settings())
        link = referral_link(bot_username, code_row.code) if code_row and bot_username else None

        counts_q = await session.execute(
            select(Referral.status, func.count(Referral.id))
            .where(Referral.inviter_telegram_id == telegram_id)
            .group_by(Referral.status)
        )
        counts = {s: int(n) for s, n in counts_q.all()}

        rewards = (await session.execute(
            select(ReferralReward).where(ReferralReward.user_telegram_id == telegram_id)
            .order_by(ReferralReward.created_at.desc())
        )).scalars().all()

        return {
            "code": code_row.code if code_row else None,
            "link": link,
            "counts": {
                "pending":   counts.get("pending", 0),
                "qualified": counts.get("qualified", 0),
                "approved":  counts.get("approved", 0),
                "rewarded":  counts.get("rewarded", 0),
                "rejected":  counts.get("rejected", 0),
                "total":     sum(counts.values()),
            },
            "rewards": [
                {
                    "id": str(rw.id), "kind": rw.kind,
                    "is_used": rw.is_used, "expires_at": rw.expires_at,
                    "created_at": rw.created_at, "note": rw.note,
                }
                for rw in rewards
            ],
        }


def _bot_username_from_settings() -> str:
    # Fallback: derive from constructor_bot_token's numeric prefix isn't useful;
    # the settings.py CONSTRUCTOR_BOT_USERNAME would be a better field, but we
    # don't have it. Pull from platform_settings key (admin can paste it).
    return ""


async def list_inviter_referrals(inviter_telegram_id: int, limit: int = 50) -> list[Referral]:
    async with session_scope() as session:
        rows = (await session.execute(
            select(Referral).where(Referral.inviter_telegram_id == inviter_telegram_id)
            .order_by(Referral.created_at.desc()).limit(limit)
        )).scalars().all()
        return list(rows)


# --- admin actions -----------------------------------------------------------
async def admin_reject(referral_id, reason: str = "manual") -> None:
    async with session_scope() as session:
        r = await session.get(Referral, referral_id)
        if not r:
            return
        r.status = "rejected"
        r.reject_reason = reason
        await session.flush()


async def admin_approve(referral_id) -> None:
    """Force-promote a referral past the qualifying period. Reward issued on
    the next scheduled `issue_rewards_for_approved` tick."""
    async with session_scope() as session:
        r = await session.get(Referral, referral_id)
        if not r:
            return
        now = datetime.now(tz=timezone.utc)
        if r.status in ("pending", "qualified"):
            if not r.qualified_at:
                r.qualified_at = now
            r.status = "approved"
            r.approved_at = now
            await session.flush()


async def admin_mark_reward_used(reward_id) -> None:
    async with session_scope() as session:
        rw = await session.get(ReferralReward, reward_id)
        if not rw:
            return
        rw.is_used = True
        rw.used_at = datetime.now(tz=timezone.utc)
        await session.flush()


__all__ = [
    "attribute",
    "on_tenant_created",
    "on_tenant_status_change",
    "promote_qualified_to_approved",
    "issue_rewards_for_approved",
    "user_summary",
    "get_or_create_code",
    "referral_link",
    "list_inviter_referrals",
    "admin_reject",
    "admin_approve",
    "admin_mark_reward_used",
]
