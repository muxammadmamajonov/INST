"""Balance-based subscription billing.

Financial events are stored as immutable transactions (topup/charge/manual/...),
each carrying `balance_after`. The tenant's `balance` is the running total — we
never mutate balance without writing a transaction (section 24).
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ActorType, BillingTxnType, TenantStatus
from app.core.logging import get_logger
from app.models.platform import Tenant, TenantBillingTransaction
from app.services import audit_service, settings_service, tenant_service
from app.services.errors import InsufficientBalanceError, ValidationError

log = get_logger("billing")


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


async def _period_days(session: AsyncSession, tenant: Tenant) -> int:
    if tenant.plan and tenant.plan.billing_period_days:
        return tenant.plan.billing_period_days
    return int(await settings_service.get_setting(session, "billing_period_default_days", 30))


async def record_transaction(
    session: AsyncSession,
    tenant: Tenant,
    *,
    txn_type: BillingTxnType,
    amount: Decimal,
    note: str | None = None,
    plan_id: uuid.UUID | None = None,
    platform_payment_id: uuid.UUID | None = None,
    actor_type: ActorType = ActorType.SYSTEM,
    actor_id: str | None = None,
) -> TenantBillingTransaction:
    amount = Decimal(str(amount))
    if amount < 0:
        raise ValidationError("transaction amount must be a positive magnitude")

    credit = txn_type in (
        BillingTxnType.TOPUP,
        BillingTxnType.MANUAL_CREDIT,
        BillingTxnType.REFUND,
    )
    delta = amount if credit else -amount
    new_balance = Decimal(str(tenant.balance)) + delta
    tenant.balance = new_balance

    txn = TenantBillingTransaction(
        tenant_id=tenant.id,
        type=txn_type,
        amount=amount,
        currency=tenant.billing_currency,
        balance_after=new_balance,
        plan_id=plan_id,
        platform_payment_id=platform_payment_id,
        note=note,
        actor_type=str(actor_type),
        actor_id=actor_id,
    )
    session.add(txn)
    await session.flush()

    await audit_service.log_action(
        session,
        action=f"billing.{txn_type}",
        actor_type=actor_type,
        actor_id=actor_id,
        tenant_id=tenant.id,
        entity_type="billing_transaction",
        entity_id=txn.id,
        new_values={"amount": str(amount), "type": str(txn_type), "balance_after": str(new_balance)},
    )
    return txn


async def topup(
    session: AsyncSession,
    tenant: Tenant,
    amount: Decimal,
    *,
    platform_payment_id: uuid.UUID | None = None,
    actor_type: ActorType = ActorType.PLATFORM_USER,
    actor_id: str | None = None,
) -> TenantBillingTransaction:
    txn = await record_transaction(
        session,
        tenant,
        txn_type=BillingTxnType.TOPUP,
        amount=amount,
        platform_payment_id=platform_payment_id,
        actor_type=actor_type,
        actor_id=actor_id,
        note="Platform payment approved",
    )
    # Reactivate only if currently suspended; demo tenants convert at demo expiry.
    if tenant.status == TenantStatus.SUSPENDED:
        await charge_due(session, tenant)
    return txn


async def manual_credit(session: AsyncSession, tenant: Tenant, amount: Decimal, *, actor_id: str | None = None, note: str | None = None):
    txn = await record_transaction(
        session, tenant, txn_type=BillingTxnType.MANUAL_CREDIT, amount=amount,
        actor_type=ActorType.PLATFORM_USER, actor_id=actor_id, note=note or "Manual credit",
    )
    if tenant.status == TenantStatus.SUSPENDED:
        await charge_due(session, tenant)
    return txn


async def manual_debit(session: AsyncSession, tenant: Tenant, amount: Decimal, *, actor_id: str | None = None, note: str | None = None):
    if Decimal(str(tenant.balance)) < Decimal(str(amount)):
        raise InsufficientBalanceError("balance too low for this debit")
    return await record_transaction(
        session, tenant, txn_type=BillingTxnType.MANUAL_DEBIT, amount=amount,
        actor_type=ActorType.PLATFORM_USER, actor_id=actor_id, note=note or "Manual debit",
    )


async def charge_due(
    session: AsyncSession,
    tenant: Tenant,
    *,
    force: bool = False,
) -> str:
    """Charge one billing cycle if due. Reactivates a funded suspended tenant.

    Returns one of: 'unlimited' | 'no_plan' | 'not_due' | 'charged' | 'suspended'.
    """
    if tenant.status in (TenantStatus.UNLIMITED, TenantStatus.BLOCKED, TenantStatus.DELETED):
        return "unlimited" if tenant.status == TenantStatus.UNLIMITED else "skipped"
    if not tenant.plan:
        return "no_plan"

    now = _now()
    due = tenant.next_billing_at is None or tenant.next_billing_at <= now
    if not due and not force:
        return "not_due"

    price = Decimal(str(tenant.plan.price))
    period = await _period_days(session, tenant)

    # ── Quest 8 — apply referral reward / promo if owner has one available.
    # Serial within this transaction: SELECT then UPDATE before the actual
    # CHARGE record is written. Two concurrent billing runs would see the
    # same reward locked → one wins, the other re-reads as used.
    discount, reward_used_note = await _consume_eligible_reward(session, tenant, price, period)
    effective_price = max(Decimal("0"), price - discount)

    if Decimal(str(tenant.balance)) >= effective_price:
        await record_transaction(
            session, tenant, txn_type=BillingTxnType.CHARGE, amount=effective_price,
            plan_id=tenant.plan_id, actor_type=ActorType.SYSTEM,
            note=f"Subscription charge: {tenant.plan.name}" + (
                f" (after discount: {reward_used_note})" if reward_used_note else ""
            ),
        )
        tenant.last_charged_at = now
        anchor = tenant.next_billing_at or now
        nxt = anchor + timedelta(days=period)
        while nxt <= now:
            nxt += timedelta(days=period)
        tenant.next_billing_at = nxt
        if tenant.status != TenantStatus.ACTIVE:
            await tenant_service.set_status(
                session, tenant, TenantStatus.ACTIVE,
                actor_type=ActorType.SYSTEM, reason="charged/reactivated",
            )
        if not tenant.activated_at:
            tenant.activated_at = now
        await session.flush()
        return "charged"

    # Insufficient funds -> suspend (idempotent).
    if tenant.status != TenantStatus.SUSPENDED:
        await tenant_service.set_status(
            session, tenant, TenantStatus.SUSPENDED,
            actor_type=ActorType.SYSTEM, reason="insufficient balance",
        )
    return "suspended"


async def activate(session: AsyncSession, tenant: Tenant) -> str:
    """First-time activation (e.g. demo conversion): charge the first cycle."""
    if not tenant.activated_at:
        tenant.activated_at = _now()
    return await charge_due(session, tenant, force=True)


async def convert_demo(session: AsyncSession, tenant: Tenant) -> str:
    """Called by the worker when a demo expires."""
    if tenant.status != TenantStatus.DEMO_ACTIVE:
        return "skipped"
    return await activate(session, tenant)


async def needs_low_balance_warning(session: AsyncSession, tenant: Tenant) -> bool:
    """True if balance is below the next charge while still active."""
    if tenant.status not in (TenantStatus.ACTIVE, TenantStatus.DEMO_ACTIVE):
        return False
    if not tenant.plan:
        return False
    return Decimal(str(tenant.balance)) < Decimal(str(tenant.plan.price))


# ─────────────────────────────────────────────────────────────────────────
# Quest 8 — consume a referral reward at billing time.
# ─────────────────────────────────────────────────────────────────────────
async def _consume_eligible_reward(
    session: AsyncSession, tenant: Tenant, full_price: Decimal, period_days: int,
) -> tuple[Decimal, str | None]:
    """If the tenant owner has an unused referral reward, mark it used and
    return (discount, human_note). Otherwise (0, None).

    Reward kinds:
      - one_month_free        → discount = full_price (this cycle free)
      - discount_next_month   → 10% off (configurable later via settings)
      - partner_status        → no monetary discount; status badge only

    Selection is FIFO by created_at. Concurrent runs are race-safe because
    we WITH ... FOR UPDATE SKIP LOCKED — only one worker can claim a row.
    """
    if not tenant.owner_telegram_id:
        return Decimal("0"), None
    from sqlalchemy import text as _text
    from app.models.referrals import ReferralReward
    # SELECT FOR UPDATE SKIP LOCKED — single-row claim, serialized across runs.
    row = await session.scalar(
        select(ReferralReward)
        .where(
            ReferralReward.user_telegram_id == tenant.owner_telegram_id,
            ReferralReward.is_used.is_(False),
            ReferralReward.kind.in_(("one_month_free", "discount_next_month")),
        )
        .order_by(ReferralReward.created_at)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if not row:
        return Decimal("0"), None

    if row.kind == "one_month_free":
        discount = full_price
        note = "one_month_free reward"
    else:  # discount_next_month — flat 10% (parameterize in future)
        discount = (full_price * Decimal("0.10")).quantize(Decimal("1"))
        note = "discount_next_month -10%"

    row.is_used = True
    row.used_at = _now()
    row.applied_to_tenant_id = tenant.id
    await session.flush()
    return discount, note
