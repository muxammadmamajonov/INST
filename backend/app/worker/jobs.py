"""Background job implementations (called from ARQ cron — see app.worker.main)."""
from __future__ import annotations

import asyncio
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select, update

from app.core.enums import (
    BroadcastStatus,
    DeliveryStatus,
    InstallmentStatus,
    NotificationStatus,
    ScheduleStatus,
    TenantStatus,
)
from app.core.i18n import t
from app.core.logging import get_logger
from app.db.session import session_scope
from app.models.broadcasts import TenantBroadcast, TenantBroadcastDelivery
from app.models.files import Notification
from app.models.installments import Installment, InstallmentSchedule
from app.models.platform import PlatformAdCampaign, PlatformAdDelivery, Tenant
from app.models.tenant import TenantSettings
from app.services import billing_service, notification_service, settings_service
from app.services import telegram_service
from app.worker import sender

log = get_logger("worker")


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


# --- Billing / lifecycle ---------------------------------------------------
async def billing_charge(ctx) -> dict:
    charged = suspended = 0
    async with session_scope() as session:
        rows = await session.execute(
            select(Tenant).where(
                Tenant.status.in_([TenantStatus.ACTIVE]),
                Tenant.next_billing_at.is_not(None),
                Tenant.next_billing_at <= _now(),
            )
        )
        for tenant in rows.scalars():
            result = await billing_service.charge_due(session, tenant)
            if result == "charged":
                charged += 1
            elif result == "suspended":
                suspended += 1
                if tenant.owner_telegram_id:
                    await notification_service.enqueue(
                        session, telegram_id=tenant.owner_telegram_id, bot_scope="constructor",
                        tenant_id=tenant.id, body=t("tenant.suspended", tenant.language))
    log.info("billing_charge: charged=%s suspended=%s", charged, suspended)
    return {"charged": charged, "suspended": suspended}


async def demo_expiry_check(ctx) -> dict:
    converted = suspended = 0
    async with session_scope() as session:
        rows = await session.execute(
            select(Tenant).where(
                Tenant.status == TenantStatus.DEMO_ACTIVE,
                Tenant.demo_expires_at.is_not(None),
                Tenant.demo_expires_at <= _now(),
            )
        )
        for tenant in rows.scalars():
            result = await billing_service.convert_demo(session, tenant)
            if result == "charged":
                converted += 1
            elif result == "suspended":
                suspended += 1
                if tenant.owner_telegram_id:
                    await notification_service.enqueue(
                        session, telegram_id=tenant.owner_telegram_id, bot_scope="constructor",
                        tenant_id=tenant.id, body=t("tenant.suspended", tenant.language))
    log.info("demo_expiry: converted=%s suspended=%s", converted, suspended)
    return {"converted": converted, "suspended": suspended}


async def low_balance_warnings(ctx) -> dict:
    warned = 0
    async with session_scope() as session:
        rows = await session.execute(
            select(Tenant).where(Tenant.status.in_([TenantStatus.ACTIVE, TenantStatus.DEMO_ACTIVE]))
        )
        for tenant in rows.scalars():
            if await billing_service.needs_low_balance_warning(session, tenant) and tenant.owner_telegram_id:
                await notification_service.enqueue(
                    session, telegram_id=tenant.owner_telegram_id, bot_scope="constructor", tenant_id=tenant.id,
                    body=f"⚠️ Balance low: {tenant.balance} {tenant.billing_currency}. Please top up to avoid suspension.")
                warned += 1
    return {"warned": warned}


# --- Installment due / overdue --------------------------------------------
async def overdue_update(ctx) -> dict:
    today = date.today()
    async with session_scope() as session:
        await session.execute(
            update(InstallmentSchedule)
            .where(
                InstallmentSchedule.due_date < today,
                InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL]),
            )
            .values(status=ScheduleStatus.OVERDUE)
        )
        # Installments with any overdue row -> OVERDUE.
        overdue_inst_ids = [
            r[0] for r in await session.execute(
                select(InstallmentSchedule.installment_id).where(InstallmentSchedule.status == ScheduleStatus.OVERDUE).distinct()
            )
        ]
        if overdue_inst_ids:
            await session.execute(
                update(Installment)
                .where(Installment.id.in_(overdue_inst_ids), Installment.status == InstallmentStatus.ACTIVE)
                .values(status=InstallmentStatus.OVERDUE)
            )
    return {"overdue_installments": len(overdue_inst_ids)}


async def due_reminders(ctx) -> dict:
    today = date.today()
    queued = 0
    async with session_scope() as session:
        # Tenant default reminder windows.
        settings_rows = {
            s.tenant_id: s for s in (await session.execute(select(TenantSettings))).scalars()
        }
        rows = await session.execute(
            select(InstallmentSchedule, Installment)
            .join(Installment, Installment.id == InstallmentSchedule.installment_id)
            .where(
                InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL, ScheduleStatus.OVERDUE]),
                InstallmentSchedule.due_date >= today - timedelta(days=30),
            )
        )
        for sched, inst in rows.all():
            ts = settings_rows.get(inst.tenant_id)
            days_before = inst.reminder_days_before or (ts.reminder_days_before if ts else [5, 1, 0])
            delta = (sched.due_date - today).days
            should = delta in days_before or (delta < 0 and ts and (-delta) % max(1, ts.overdue_repeat_days) == 0)
            if not should:
                continue
            # Avoid duplicate reminders the same day.
            if sched.last_reminder_at and sched.last_reminder_at.date() == today:
                continue
            from app.models.tenant import Client

            client = await session.get(Client, inst.client_id)
            if not client or not client.telegram_id:
                continue
            due_amount = Decimal(str(sched.amount)) - Decimal(str(sched.paid_amount))
            lang = (ts.language if ts else "uz")
            key = "cli.overdue" if delta < 0 else "cli.reminder"
            await notification_service.enqueue(
                session, telegram_id=client.telegram_id, bot_scope="tenant", tenant_id=inst.tenant_id,
                body=t(key, lang, amount=due_amount, currency=inst.currency, due=sched.due_date.isoformat()))
            sched.last_reminder_at = _now()
            queued += 1
    return {"reminders_queued": queued}


# --- Delivery drains -------------------------------------------------------
async def deliver_notifications(ctx) -> dict:
    sent = failed = 0
    async with session_scope() as session:
        rows = await session.execute(
            select(Notification).where(
                Notification.status == NotificationStatus.PENDING,
            ).limit(200)
        )
        notes = list(rows.scalars())
        for note in notes:
            if note.scheduled_at and note.scheduled_at > _now():
                continue
            try:
                await sender.send(
                    session, telegram_id=note.target_telegram_id, text=note.body or "",
                    bot_scope=note.bot_scope,
                    tenant_id=uuid.UUID(note.tenant_id) if note.tenant_id else None,
                )
                note.status = NotificationStatus.SENT
                note.sent_at = _now()
                sent += 1
            except telegram_service.TelegramError as exc:
                note.retries += 1
                note.error = str(exc)
                if note.retries >= 3:
                    note.status = NotificationStatus.FAILED
                failed += 1
    return {"sent": sent, "failed": failed}


async def send_tenant_broadcasts(ctx) -> dict:
    sent = 0
    async with session_scope() as session:
        deliveries = list((await session.execute(
            select(TenantBroadcastDelivery).where(TenantBroadcastDelivery.status == DeliveryStatus.QUEUED).limit(100)
        )).scalars())
        for d in deliveries:
            text = await session.scalar(select(TenantBroadcast.message_text).where(TenantBroadcast.id == d.broadcast_id))
            try:
                await sender.send(session, telegram_id=d.telegram_id, text=text or "", bot_scope="tenant", tenant_id=d.tenant_id)
                d.status = DeliveryStatus.SENT
                d.sent_at = _now()
                sent += 1
            except telegram_service.TelegramError as exc:
                d.status = DeliveryStatus.FAILED
                d.error = str(exc)
            await asyncio.sleep(0.05)
        # Mark finished broadcasts.
        await _finalize_broadcasts(session)
    return {"sent": sent}


async def _finalize_broadcasts(session) -> None:
    sending = list((await session.execute(
        select(TenantBroadcast).where(TenantBroadcast.status == BroadcastStatus.SENDING)
    )).scalars())
    for bc in sending:
        from sqlalchemy import func
        remaining = await session.scalar(
            select(func.count()).select_from(TenantBroadcastDelivery)
            .where(TenantBroadcastDelivery.broadcast_id == bc.id, TenantBroadcastDelivery.status == DeliveryStatus.QUEUED)
        )
        sent = await session.scalar(
            select(func.count()).select_from(TenantBroadcastDelivery)
            .where(TenantBroadcastDelivery.broadcast_id == bc.id, TenantBroadcastDelivery.status == DeliveryStatus.SENT)
        )
        bc.sent_count = sent or 0
        if not remaining:
            bc.status = BroadcastStatus.SENT
            bc.finished_at = _now()


async def send_platform_ads(ctx) -> dict:
    """Send queued platform-ad deliveries through each delivery's TENANT bot.

    The ad-eligibility gate was already enforced when the campaign was enqueued
    (ad_service.resolve_target_tenants)."""
    sent = 0
    async with session_scope() as session:
        throttle = int(await settings_service.get_setting(session, "ad_throttle_per_second", 20)) or 20
        deliveries = list((await session.execute(
            select(PlatformAdDelivery).where(PlatformAdDelivery.status == DeliveryStatus.QUEUED.value).limit(100)
        )).scalars())
        for d in deliveries:
            text = await session.scalar(select(PlatformAdCampaign.message_text).where(PlatformAdCampaign.id == d.campaign_id))
            try:
                await sender.send(session, telegram_id=d.telegram_id, text=text or "", bot_scope="tenant",
                                  tenant_id=d.tenant_id)
                d.status = DeliveryStatus.SENT.value
                d.sent_at = _now()
                sent += 1
            except telegram_service.TelegramError as exc:
                d.status = DeliveryStatus.FAILED.value
                d.error = str(exc)
            await asyncio.sleep(max(0.0, 1.0 / throttle))
        await _finalize_campaigns(session)
    return {"sent": sent}


async def _finalize_campaigns(session) -> None:
    from sqlalchemy import func

    sending = list((await session.execute(
        select(PlatformAdCampaign).where(PlatformAdCampaign.status == BroadcastStatus.SENDING)
    )).scalars())
    for c in sending:
        remaining = await session.scalar(
            select(func.count()).select_from(PlatformAdDelivery)
            .where(PlatformAdDelivery.campaign_id == c.id, PlatformAdDelivery.status == DeliveryStatus.QUEUED.value)
        )
        c.sent_count = await session.scalar(
            select(func.count()).select_from(PlatformAdDelivery)
            .where(PlatformAdDelivery.campaign_id == c.id, PlatformAdDelivery.status == DeliveryStatus.SENT.value)
        ) or 0
        if not remaining:
            c.status = BroadcastStatus.SENT
            c.finished_at = _now()


async def start_scheduled_campaigns(ctx) -> dict:
    """Flip scheduled broadcasts/ads to SENDING when their time arrives."""
    async with session_scope() as session:
        await session.execute(
            update(PlatformAdCampaign)
            .where(PlatformAdCampaign.status == BroadcastStatus.SCHEDULED, PlatformAdCampaign.scheduled_at <= _now())
            .values(status=BroadcastStatus.SENDING, started_at=_now())
        )
        await session.execute(
            update(TenantBroadcast)
            .where(TenantBroadcast.status == BroadcastStatus.SCHEDULED, TenantBroadcast.scheduled_at <= _now())
            .values(status=BroadcastStatus.SENDING, started_at=_now())
        )
    return {"ok": True}


async def referrals_promote_and_reward(ctx) -> dict:
    """Nightly: promote `qualified` referrals to `approved` after the
    configured holding period, then issue rewards for any approved row
    that doesn't yet have one. Both steps are idempotent."""
    from app.services import referral_service
    promoted = await referral_service.promote_qualified_to_approved()
    rewarded = await referral_service.issue_rewards_for_approved()
    return {"promoted": promoted, "rewarded": rewarded}
