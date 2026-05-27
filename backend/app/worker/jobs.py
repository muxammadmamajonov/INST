"""Background job implementations (called from ARQ cron — see app.worker.main)."""
from __future__ import annotations

import asyncio
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select, update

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


# Reminder stages: maps delta-in-days → stage label.
# delta = (due_date - today).days  →  positive=before due, negative=overdue.
_REMINDER_STAGES: dict[int, str] = {
    3:   "before_3d",
    1:   "before_1d",
    0:   "due",
    -1:  "overdue_1d",
    -3:  "overdue_3d",
    -7:  "overdue_7d",
    -14: "overdue_14d",
}


async def due_reminders(ctx) -> dict:
    """Multi-stage reminder cron.

    For each pending/partial/overdue schedule row whose `(due_date - today)`
    matches one of the configured stages, INSERT into notification_sent_log
    (schedule_id, stage) with ON CONFLICT DO NOTHING. The row that wins the
    race enqueues the reminder; concurrent runs of this cron can't double-send.
    """
    from sqlalchemy.dialects.postgresql import insert as pg_insert
    from app.models.ops import NotificationSentLog

    today = date.today()
    queued = 0
    async with session_scope() as session:
        settings_rows = {
            s.tenant_id: s for s in (await session.execute(select(TenantSettings))).scalars()
        }
        # Look one stage further back than the worst-case overdue stage so we
        # never miss a row that should have fired yesterday.
        min_delta = min(_REMINDER_STAGES.keys()) - 1
        rows = await session.execute(
            select(InstallmentSchedule, Installment)
            .join(Installment, Installment.id == InstallmentSchedule.installment_id)
            .where(
                InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL, ScheduleStatus.OVERDUE]),
                InstallmentSchedule.due_date >= today + timedelta(days=min_delta),
                InstallmentSchedule.due_date <= today + timedelta(days=max(_REMINDER_STAGES.keys())),
            )
        )
        from app.models.tenant import Client
        for sched, inst in rows.all():
            delta = (sched.due_date - today).days
            stage = _REMINDER_STAGES.get(delta)
            if not stage:
                continue

            # Atomic claim of this (schedule, stage) — wins or no-ops.
            claim = pg_insert(NotificationSentLog).values(
                schedule_id=sched.id, stage=stage,
            ).on_conflict_do_nothing(index_elements=["schedule_id", "stage"])
            result = await session.execute(claim)
            if result.rowcount == 0:
                continue  # already sent this stage

            client = await session.get(Client, inst.client_id)
            if not client or not client.telegram_id:
                continue

            ts = settings_rows.get(inst.tenant_id)
            lang = (ts.language if ts else "uz")
            due_amount = Decimal(str(sched.amount)) - Decimal(str(sched.paid_amount))
            key = "cli.overdue" if delta < 0 else "cli.reminder"
            await notification_service.enqueue(
                session, telegram_id=client.telegram_id, bot_scope="tenant", tenant_id=inst.tenant_id,
                body=t(key, lang, amount=due_amount, currency=inst.currency, due=sched.due_date.isoformat()),
            )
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


async def daily_owner_summary(ctx) -> dict:
    """Send a daily summary message to each tenant owner via their bot.

    Idempotent — `tenant_settings.extra.last_summary_date` is consulted to
    avoid double-sends within a calendar day. Respects per-tenant toggle.
    """
    from app.core.i18n import t
    from app.models.payments import ClientPayment
    from app.models.tenant import TenantSettings as TS
    from app.core.enums import PaymentStatus as PS

    sent = 0
    today = date.today()
    tomorrow = today + timedelta(days=1)
    async with session_scope() as session:
        # All operational tenants whose owner has a Telegram id.
        rows = (await session.execute(
            select(Tenant).where(
                Tenant.status.in_(["active", "demo_active", "unlimited"]),
                Tenant.owner_telegram_id.is_not(None),
            )
        )).scalars().all()
        for tn in rows:
            ts = await session.scalar(select(TS).where(TS.tenant_id == tn.id))
            if ts and not ts.daily_summary_enabled:
                continue
            extra = (ts.extra or {}) if ts else {}
            if extra.get("last_summary_date") == today.isoformat():
                continue

            # Aggregate today's metrics.
            received = await session.scalar(
                select(func.coalesce(func.sum(ClientPayment.amount), 0))
                .where(ClientPayment.tenant_id == tn.id,
                       ClientPayment.status == PS.APPROVED,
                       ClientPayment.approved_at >= datetime.combine(today, datetime.min.time(), tzinfo=timezone.utc),
                       ClientPayment.approved_at <  datetime.combine(today + timedelta(days=1), datetime.min.time(), tzinfo=timezone.utc))
            ) or Decimal("0")
            expected_today = await session.scalar(
                select(func.coalesce(func.sum(InstallmentSchedule.amount - InstallmentSchedule.paid_amount), 0))
                .join(Installment, Installment.id == InstallmentSchedule.installment_id)
                .where(Installment.tenant_id == tn.id,
                       InstallmentSchedule.due_date == today,
                       InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL, ScheduleStatus.OVERDUE]))
            ) or Decimal("0")
            unpaid_today_count = await session.scalar(
                select(func.count(InstallmentSchedule.id))
                .join(Installment, Installment.id == InstallmentSchedule.installment_id)
                .where(Installment.tenant_id == tn.id,
                       InstallmentSchedule.due_date == today,
                       InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL]))
            ) or 0
            overdue_total = await session.scalar(
                select(func.coalesce(func.sum(InstallmentSchedule.amount - InstallmentSchedule.paid_amount), 0))
                .join(Installment, Installment.id == InstallmentSchedule.installment_id)
                .where(Installment.tenant_id == tn.id,
                       InstallmentSchedule.due_date < today,
                       InstallmentSchedule.status == ScheduleStatus.OVERDUE)
            ) or Decimal("0")
            tomorrow_count = await session.scalar(
                select(func.count(InstallmentSchedule.id))
                .join(Installment, Installment.id == InstallmentSchedule.installment_id)
                .where(Installment.tenant_id == tn.id,
                       InstallmentSchedule.due_date == tomorrow,
                       InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL]))
            ) or 0
            pending_confirm = await session.scalar(
                select(func.count(ClientPayment.id))
                .where(ClientPayment.tenant_id == tn.id, ClientPayment.status == PS.PENDING)
            ) or 0

            lang = tn.language or "uz"
            cur = str(tn.billing_currency.value if hasattr(tn.billing_currency, "value") else tn.billing_currency)

            def _fmt(v):
                try:
                    return f"{int(round(float(v))):,}".replace(",", " ")
                except Exception:
                    return str(v)

            body = (
                f"{t('summary.title', lang)}\n\n"
                f"💰 {t('summary.received_today', lang)}: <b>{_fmt(received)}</b> {cur}\n"
                f"📥 {t('summary.expected_today', lang)}: <b>{_fmt(expected_today)}</b> {cur}\n"
                f"⏳ {t('summary.unpaid_today', lang)}: <b>{unpaid_today_count}</b>\n"
                f"⚠️ {t('summary.overdue_total', lang)}: <b>{_fmt(overdue_total)}</b> {cur}\n"
                f"📅 {t('summary.tomorrow_payments', lang)}: <b>{tomorrow_count}</b>\n"
                f"🧾 {t('summary.pending_confirm', lang)}: <b>{pending_confirm}</b>"
            )
            await notification_service.enqueue(
                session, telegram_id=int(tn.owner_telegram_id),
                bot_scope="tenant", tenant_id=tn.id, body=body,
            )
            if ts:
                ts.extra = {**extra, "last_summary_date": today.isoformat()}
            sent += 1
    return {"summaries_queued": sent}


async def referrals_promote_and_reward(ctx) -> dict:
    """Nightly: promote `qualified` referrals to `approved` after the
    configured holding period, then issue rewards for any approved row
    that doesn't yet have one. Both steps are idempotent."""
    from app.services import referral_service
    promoted = await referral_service.promote_qualified_to_approved()
    rewarded = await referral_service.issue_rewards_for_approved()
    return {"promoted": promoted, "rewarded": rewarded}
