"""ARQ worker configuration.

Run: arq app.worker.main.WorkerSettings

Cron schedule (UTC). Heavy lifecycle jobs run nightly; delivery drains run every
minute (staggered across the minute to spread load)."""
from __future__ import annotations

from arq import cron
from arq.connections import RedisSettings

from app.core.config import settings
from app.core.logging import setup_logging
from app.worker import jobs


async def startup(ctx) -> None:
    setup_logging()


class WorkerSettings:
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
    on_startup = startup

    functions = [
        jobs.billing_charge,
        jobs.demo_expiry_check,
        jobs.low_balance_warnings,
        jobs.overdue_update,
        jobs.due_reminders,
        jobs.deliver_notifications,
        jobs.send_tenant_broadcasts,
        jobs.send_platform_ads,
        jobs.start_scheduled_campaigns,
        jobs.referrals_promote_and_reward,
        jobs.daily_owner_summary,
    ]

    cron_jobs = [
        # Lifecycle / billing
        cron(jobs.billing_charge, hour=2, minute=0),
        cron(jobs.demo_expiry_check, minute=0),          # hourly
        cron(jobs.low_balance_warnings, hour=8, minute=0),
        cron(jobs.overdue_update, hour=1, minute=0),
        cron(jobs.due_reminders, hour=8, minute=30),
        # Referrals — once a day at 03:00 UTC promote qualified→approved
        # (after the configured holding period) and issue any owed rewards.
        cron(jobs.referrals_promote_and_reward, hour=3, minute=0),
        # Daily owner summary — 06:00 UTC ≈ 11:00 Tashkent.
        cron(jobs.daily_owner_summary, hour=6, minute=0),
        # Delivery drains (every minute, staggered)
        cron(jobs.deliver_notifications, second=0),
        cron(jobs.start_scheduled_campaigns, second=10),
        cron(jobs.send_tenant_broadcasts, second=20),
        cron(jobs.send_platform_ads, second=35),
    ]
