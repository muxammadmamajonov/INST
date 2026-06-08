"""APScheduler — central background job registry for Muddato.

Why APScheduler over Celery
---------------------------
* Single-process, no separate worker daemon. Fly only runs one app machine
  per region; running Celery + Redis-backed broker would double our infra
  surface area for ~6 cron jobs.
* SQLAlchemy jobstore persists schedule state across machine restarts so
  a `fly deploy` doesn't drop the calendar.
* AsyncIOScheduler integrates cleanly with FastAPI's event loop — no thread
  hopping, no executor pools.

What lives here
---------------
* `setup_scheduler()` is called from FastAPI's lifespan startup; it boots
  the scheduler, registers every recurring job, and keeps a module-level
  reference so admin endpoints (Round 18+) can introspect/trigger jobs.
* Each job body is a thin orchestration function that opens a fresh DB
  session — APScheduler's executor doesn't propagate request-scoped state.
* All jobs are **idempotent**. They check status before acting so a missed
  fire + manual catch-up never double-applies a late fee or sends a
  reminder twice.

Schedule (all Asia/Tashkent)
----------------------------
* `03:00` — `mark_overdue_installments`
* `03:15` — `apply_late_fees`
* `09:00` — `send_reminders`
* `09:30` — `daily_owner_briefing` (Round 24 hook; defined here, body in
  reports service)

Tests cover:
  * idempotent overdue marking (no double-status-flip on re-run)
  * late fee math (one Payment row per day, not per run)
  * reminder de-dup (no second SMS to same customer same offset same day)
"""
from __future__ import annotations

import functools
import logging
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

from apscheduler.events import EVENT_JOB_ERROR, EVENT_JOB_EXECUTED
from apscheduler.jobstores.sqlalchemy import SQLAlchemyJobStore
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import SessionLocal
from app.models import (
    Customer,
    CustomerRiskSignal,
    Holiday,
    Installment,
    Payment,
    TenantSettings,
)
from app.models.enums import (
    InstallmentStatus,
    PaymentMethod,
    PaymentStatus,
    RiskSignalSource,
    RiskSignalStatus,
)

log = logging.getLogger("muddato.scheduler")

# Module-level singleton so admin endpoints can introspect / pause / trigger.
_scheduler: AsyncIOScheduler | None = None

TASHKENT_TZ = "Asia/Tashkent"

# Cron jobs run in-process on every app machine. To stop a job firing twice
# when >1 machine is up (deploy overlap / autoscale), each job claims a
# TTL'd row in ``cron_locks`` before running. The claim is a single atomic
# upsert (pooler-safe) and self-expires so a crashed instance can't wedge it.
_LOCK_TTL_SECONDS = 30 * 60

# Cron jobs that touch per-row data page through it in keyset batches of this
# size (ordered by id) so memory stays bounded regardless of table size.
_CRON_BATCH = 500


async def _iter_keyset(db, base_stmt, pk_col, *, batch: int = _CRON_BATCH):
    """Yield rows of ``base_stmt`` in keyset batches ordered by ``pk_col`` so a
    job never loads the whole result set into memory at once. The yielded
    entity must expose ``.id`` (all our cron targets do)."""
    last = None
    while True:
        stmt = base_stmt
        if last is not None:
            stmt = stmt.where(pk_col > last)
        rows = (await db.execute(stmt.order_by(pk_col.asc()).limit(batch))).scalars().all()
        if not rows:
            return
        for r in rows:
            yield r
        if len(rows) < batch:
            return
        last = rows[-1].id


async def _try_acquire_job_lock(name: str, ttl_seconds: int = _LOCK_TTL_SECONDS) -> bool:
    async with SessionLocal() as db:
        row = (await db.execute(
            text(
                """
                INSERT INTO cron_locks (job_name, locked_until)
                VALUES (:n, now() + make_interval(secs => :ttl))
                ON CONFLICT (job_name) DO UPDATE
                    SET locked_until = excluded.locked_until
                    WHERE cron_locks.locked_until < now()
                RETURNING job_name
                """
            ),
            {"n": name, "ttl": ttl_seconds},
        )).first()
        await db.commit()
        return row is not None


async def _release_job_lock(name: str) -> None:
    try:
        async with SessionLocal() as db:
            await db.execute(
                text("UPDATE cron_locks SET locked_until = now() WHERE job_name = :n"),
                {"n": name},
            )
            await db.commit()
    except Exception:
        # Release is best-effort; the TTL expiry is the backstop.
        log.exception("cron.%s lock_release_failed", name)


def single_instance(name: str):
    """Decorator: run the job only if this instance wins the cron lock."""
    def deco(fn):
        @functools.wraps(fn)
        async def wrapper(*args, **kwargs):
            if not await _try_acquire_job_lock(name):
                log.info("cron.%s skipped — lock held by another instance", name)
                return {"skipped": "locked"}
            try:
                return await fn(*args, **kwargs)
            finally:
                await _release_job_lock(name)
        return wrapper
    return deco


# ── boot ───────────────────────────────────────────────────────────────────

def get_scheduler() -> AsyncIOScheduler:
    if _scheduler is None:
        raise RuntimeError("Scheduler not initialised — call setup_scheduler() first")
    return _scheduler


def _record_job_event(event: Any) -> None:
    """APScheduler listener → cron-health metrics. Centralised here so every
    registered job is covered without instrumenting each job body; a stalled job
    surfaces as a stale ``muddato_cron_last_success_timestamp_seconds`` gauge."""
    from app.core.metrics import record_cron_run
    job_id = getattr(event, "job_id", "unknown")
    if event.exception:
        record_cron_run(job_id, "error")
        return
    # (#141) A single_instance lock-skip returns {"skipped": "locked"} with no
    # exception. Recording it as "ok" would stamp the last-success gauge and mask a
    # stalled lock-holder (the skipping instances all look healthy). Record it as
    # "skipped" so the staleness gauge only advances on a REAL run. A job's own
    # no-op (e.g. the holiday-skip {"skipped": True}) still counts as "ok" — that
    # instance genuinely executed.
    retval = getattr(event, "retval", None)
    if isinstance(retval, dict) and retval.get("skipped") == "locked":
        record_cron_run(job_id, "skipped")
        return
    record_cron_run(job_id, "ok")


async def setup_scheduler() -> AsyncIOScheduler:
    """Boot APScheduler with a Postgres jobstore + register recurring jobs.

    Called once from FastAPI's lifespan. Safe to call again if it already
    booted (the registration loop replaces jobs by stable id).
    """
    global _scheduler

    if _scheduler is not None and _scheduler.running:
        return _scheduler

    # APScheduler's SQLAlchemyJobStore wants a sync URL — we already have
    # one set up for Alembic.
    jobstore = SQLAlchemyJobStore(url=settings.database_url_sync, tablename="apscheduler_jobs")
    sched = AsyncIOScheduler(
        jobstores={"default": jobstore},
        timezone=TASHKENT_TZ,
        # coalesce missed runs (e.g. after a long deploy) into a single fire,
        # don't try to "catch up" five 03:00 cron runs in a row.
        job_defaults={"coalesce": True, "max_instances": 1, "misfire_grace_time": 30 * 60},
    )

    sched.add_job(
        mark_overdue_installments_job,
        CronTrigger(hour=3, minute=0, timezone=TASHKENT_TZ),
        id="mark_overdue_installments",
        replace_existing=True,
    )
    sched.add_job(
        apply_late_fees_job,
        CronTrigger(hour=3, minute=15, timezone=TASHKENT_TZ),
        id="apply_late_fees",
        replace_existing=True,
    )
    sched.add_job(
        publish_risk_signals_job,
        CronTrigger(hour=3, minute=30, timezone=TASHKENT_TZ),
        id="publish_risk_signals",
        replace_existing=True,
    )
    sched.add_job(
        send_reminders_job,
        CronTrigger(hour=9, minute=0, timezone=TASHKENT_TZ),
        id="send_reminders",
        replace_existing=True,
    )
    # Round 24 — daily owner briefing. Hooked here so the schedule lives
    # alongside the rest; body in reports.service.
    sched.add_job(
        daily_owner_briefing_job,
        CronTrigger(hour=9, minute=30, timezone=TASHKENT_TZ),
        id="daily_owner_briefing",
        replace_existing=True,
    )
    # Round 26 — trial lifecycle enforcement. Flips demo→suspended at trial
    # end, suspended→blocked after a 14-day grace, and warns owners 3/1/0
    # days before expiry.
    sched.add_job(
        enforce_trials_job,
        CronTrigger(hour=3, minute=45, timezone=TASHKENT_TZ),
        id="enforce_trials",
        replace_existing=True,
    )
    # Round 27 — subscription billing. Issue invoices on the 1st of each
    # month, then run the dunning ladder daily (overdue → suspend → block).
    sched.add_job(
        run_billing_cycle_job,
        CronTrigger(day=1, hour=4, minute=0, timezone=TASHKENT_TZ),
        id="billing_cycle",
        replace_existing=True,
    )
    sched.add_job(
        run_dunning_job,
        CronTrigger(hour=4, minute=15, timezone=TASHKENT_TZ),
        id="billing_dunning",
        replace_existing=True,
    )
    # (#166) Data-retention purge — delete PII past its retention window (old SMS /
    # notifications / broadcasts / audit, dead invitations, aged risk signals).
    sched.add_job(
        purge_expired_pii_job,
        CronTrigger(hour=4, minute=30, timezone=TASHKENT_TZ),
        id="purge_expired_pii",
        replace_existing=True,
    )

    sched.add_listener(_record_job_event, EVENT_JOB_EXECUTED | EVENT_JOB_ERROR)
    sched.start()
    log.info("scheduler.started jobs=%s", [j.id for j in sched.get_jobs()])
    _scheduler = sched
    return sched


async def shutdown_scheduler() -> None:
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        _scheduler.shutdown(wait=False)
        log.info("scheduler.stopped")
        _scheduler = None


# ── helpers ────────────────────────────────────────────────────────────────

async def is_business_day(db: AsyncSession, d: date) -> bool:
    """True iff `d` isn't an official UZ day-off."""
    row = (await db.execute(
        select(Holiday).where(
            Holiday.holiday_date == d,
            Holiday.is_official_day_off.is_(True),
        )
    )).scalar_one_or_none()
    return row is None


# ── jobs ───────────────────────────────────────────────────────────────────

@single_instance("mark_overdue_installments")
async def mark_overdue_installments_job() -> dict[str, Any]:
    """Cron 03:00 — flip `active` → `overdue` for installments whose
    `next_due_date` is in the past and `paid_amount < principal`.

    Idempotent: only acts on `active` rows that satisfy the date test, so
    re-running the same day is a no-op.
    """
    today = date.today()
    async with SessionLocal() as db:
        # Set-based UPDATE — no per-row loading, scales to any table size.
        result = await db.execute(
            update(Installment)
            .where(
                Installment.status == InstallmentStatus.active,
                Installment.next_due_date.is_not(None),
                Installment.next_due_date < today,
                Installment.paid_amount < Installment.principal,
            )
            .values(status=InstallmentStatus.overdue)
        )
        await db.commit()
        flipped = result.rowcount or 0  # type: ignore[attr-defined]  # rowcount lives on CursorResult (UPDATE), not the base Result stub
        log.info("cron.mark_overdue flipped=%d", flipped)
        return {"flipped": flipped}


@single_instance("publish_risk_signals")
async def publish_risk_signals_job() -> dict[str, Any]:
    """Cron 03:30 — manage the cross-tenant risk network (Round 23).

    Three idempotent passes:
      1. **Promote** any ``pending_appeal`` auto signal whose 14-day appeal
         window has closed → ``published``.
      2. **Withdraw** auto signals whose source installment is no longer
         overdue (paid off / cancelled) — the network shouldn't punish a
         customer who has since cured the debt.
      3. **Create** a ``pending_appeal`` signal for every installment that is
         60+ days overdue, but only for tenants that opted into the network.

    Only opted-in tenants contribute; the matching is by salted JSHSHIR hash.
    """
    from app.services import risk as risk_svc

    today = date.today()
    async with SessionLocal() as db:
        # 1) promote expired appeal windows
        promoted = 0
        pending = (await db.execute(
            select(CustomerRiskSignal).where(
                CustomerRiskSignal.status == RiskSignalStatus.pending_appeal,
                CustomerRiskSignal.appeal_deadline.is_not(None),
                CustomerRiskSignal.appeal_deadline <= today,
            )
        )).scalars().all()
        for sig in pending:
            sig.status = RiskSignalStatus.published
            promoted += 1

        # 2) withdraw auto signals whose installment cured
        withdrawn = 0
        active_auto = (await db.execute(
            select(CustomerRiskSignal, Installment)
            .join(Installment, Installment.id == CustomerRiskSignal.source_installment_id)
            .where(
                CustomerRiskSignal.source == RiskSignalSource.auto,
                CustomerRiskSignal.status != RiskSignalStatus.withdrawn,
            )
        )).all()
        for sig, inst in active_auto:
            if inst.status != InstallmentStatus.overdue:
                sig.status = RiskSignalStatus.withdrawn
                withdrawn += 1

        # 3) create new signals for 60+ day overdue (opted-in tenants only)
        opted_in_ids = set((await db.execute(
            select(TenantSettings.tenant_id).where(
                TenantSettings.risk_network_opt_in.is_(True)
            )
        )).scalars().all())

        created = 0
        if opted_in_ids:
            _overdue_base = (
                select(Installment, Customer)
                .join(Customer, Customer.id == Installment.customer_id)
                .where(
                    Installment.status == InstallmentStatus.overdue,
                    Installment.tenant_id.in_(opted_in_ids),
                    Installment.next_due_date.is_not(None),
                )
            )
            _last = None
            while True:  # keyset batches so memory stays bounded at scale
                _stmt = _overdue_base
                if _last is not None:
                    _stmt = _stmt.where(Installment.id > _last)
                _rows = (await db.execute(
                    _stmt.order_by(Installment.id.asc()).limit(_CRON_BATCH)
                )).all()
                if not _rows:
                    break
                for inst, cust in _rows:
                    days = (today - inst.next_due_date).days
                    severity = risk_svc.severity_for_days_overdue(days)
                    if severity is None or days < risk_svc.AUTO_PUBLISH_OVERDUE_DAYS:
                        continue
                    remaining = (inst.principal or Decimal("0")) - (inst.paid_amount or Decimal("0"))
                    new_sig = await risk_svc.upsert_signal(
                        db,
                        tenant_id=inst.tenant_id,
                        customer=cust,
                        severity=severity,
                        source=RiskSignalSource.auto,
                        status=RiskSignalStatus.pending_appeal,
                        installment_id=inst.id,
                        appeal_deadline=today + timedelta(days=risk_svc.APPEAL_WINDOW_DAYS),
                        evidence={"days_overdue": days, "remaining": str(remaining)},
                    )
                    if new_sig is not None:
                        created += 1
                _last = _rows[-1][0].id
                if len(_rows) < _CRON_BATCH:
                    break

        await db.commit()
        log.info(
            "cron.publish_risk promoted=%d withdrawn=%d created=%d opted_in=%d",
            promoted, withdrawn, created, len(opted_in_ids),
        )
        return {
            "promoted": promoted, "withdrawn": withdrawn,
            "created": created, "opted_in_tenants": len(opted_in_ids),
        }


@single_instance("apply_late_fees")
async def apply_late_fees_job() -> dict[str, Any]:
    """Cron 03:15 — add a `late_fee` Payment row for each overdue installment
    that the tenant has configured a non-zero `late_fee_pct_per_day` for.

    Math: `late_fee_pct_per_day * days_overdue_since_last_fee * remaining_principal`.

    Idempotency strategy: at most one late-fee Payment per installment per
    day. The query filters out installments that already got a fee today.
    """
    today = date.today()
    applied = 0
    skipped_zero = 0
    skipped_dup = 0
    last_id = None
    async with SessionLocal() as db:
      while True:
        q = select(Installment).where(
            Installment.status == InstallmentStatus.overdue,
            Installment.next_due_date.is_not(None),
            Installment.paid_amount < Installment.principal,
        )
        if last_id is not None:
            q = q.where(Installment.id > last_id)
        installments = (await db.execute(
            q.order_by(Installment.id.asc()).limit(_CRON_BATCH)
        )).scalars().all()
        if not installments:
            break
        # (#142) Batch-load tenant default late-fee rates for this page instead of a
        # per-installment SELECT — was an N+1 across the overdue set.
        _rate_ids = {inst.tenant_id for inst in installments}
        _default_rate = {
            tid: rate
            for tid, rate in (await db.execute(
                select(TenantSettings.tenant_id, TenantSettings.default_late_fee_pct_per_day)
                .where(TenantSettings.tenant_id.in_(_rate_ids))
            )).all()
        }
        for inst in installments:
            # Effective rate: per-installment override OR tenant default.
            rate = inst.late_fee_pct_per_day
            if rate is None:
                rate = _default_rate.get(inst.tenant_id) or Decimal("0")
            if rate is None or rate <= 0:
                skipped_zero += 1
                continue

            # Dedup fast-path: skip if a late fee was already accrued for today.
            # The partial unique index uq_payments_late_fee_day is the hard guard.
            existing = (await db.execute(
                select(Payment.id).where(
                    Payment.installment_id == inst.id,
                    Payment.method == PaymentMethod.late_fee,
                    Payment.fee_date == today,
                )
            )).scalar_one_or_none()
            if existing:
                skipped_dup += 1
                continue

            days_overdue = max(1, (today - inst.next_due_date).days) if inst.next_due_date else 1
            remaining = (inst.principal or Decimal("0")) - (inst.paid_amount or Decimal("0"))
            fee = (rate * Decimal(days_overdue) * remaining).quantize(Decimal("0.01"))
            if fee <= 0:
                continue

            try:
                async with db.begin_nested():  # savepoint: a dup hits the unique index
                    db.add(Payment(
                        tenant_id=inst.tenant_id,
                        installment_id=inst.id,
                        customer_id=inst.customer_id,
                        amount=fee,
                        method=PaymentMethod.late_fee,
                        status=PaymentStatus.approved,
                        fee_date=today,
                        notes=f"late_fee {days_overdue}d × {rate} × {remaining}",
                        paid_at=datetime.now(UTC),
                        approved_at=datetime.now(UTC),
                    ))
                applied += 1
            except IntegrityError:
                skipped_dup += 1
        # Commit this batch and advance the keyset cursor.
        await db.commit()
        last_id = installments[-1].id
        if len(installments) < _CRON_BATCH:
            break
    log.info(
        "cron.apply_late_fees applied=%d skipped_zero=%d skipped_dup=%d",
        applied, skipped_zero, skipped_dup,
    )
    return {"applied": applied, "skipped_zero": skipped_zero, "skipped_dup": skipped_dup}


@single_instance("send_reminders")
async def send_reminders_job() -> dict[str, Any]:
    """Cron 09:00 — send due-date reminders to customers based on each
    tenant's `reminder_offsets_days` (default `[3, 1, 0]` = 3 days before,
    1 day before, day-of).

    Skips runs on official UZ holidays so customers aren't pinged on
    Independence Day / Eid mornings.

    Idempotency: tracked via Notification rows — we don't re-send for the
    same (customer, installment, offset_day) tuple.
    """
    from app.models import Notification
    from app.services.notifications import notify_tenant_target, notify_user, render

    today = date.today()

    async with SessionLocal() as db:
        if not await is_business_day(db, today):
            log.info("cron.send_reminders skip=holiday date=%s", today)
            return {"skipped": True, "reason": "holiday"}

        # Pull active + overdue installments due in the next N days, in keyset
        # batches so memory stays bounded regardless of table size.
        max_offset = 7  # outer envelope; per-tenant filter narrows below
        cutoff = today + timedelta(days=max_offset)
        _reminders_base = select(Installment).where(
            Installment.status.in_([InstallmentStatus.active, InstallmentStatus.overdue]),
            Installment.next_due_date.is_not(None),
            Installment.next_due_date <= cutoff,
        )

        sent_customer = 0
        sent_owner = 0
        sent_sms = 0
        skipped = 0
        checked = 0
        # (#75) Cache TenantSettings per tenant for the run — every reminder for
        # the same tenant shares one settings row, so a per-installment lookup is
        # a needless N+1. Bounded by tenant count, not installment count.
        _ts_cache: dict[UUID, TenantSettings | None] = {}

        async def _settings_for(tenant_id: UUID) -> TenantSettings | None:
            if tenant_id not in _ts_cache:
                _ts_cache[tenant_id] = (await db.execute(
                    select(TenantSettings).where(TenantSettings.tenant_id == tenant_id)
                )).scalar_one_or_none()
            return _ts_cache[tenant_id]

        async for inst in _iter_keyset(db, _reminders_base, Installment.id):
            checked += 1
            if inst.next_due_date is None:
                continue
            offset = (inst.next_due_date - today).days  # negative = overdue
            # Determine which template applies.
            s = await _settings_for(inst.tenant_id)
            offsets = list((s.reminder_offsets_days if s else None) or [3, 1, 0])
            overdue_every = (s.reminder_overdue_every_days if s else 3) or 3
            templates = (s.reminder_templates if s else {}) or {}

            # Pick template key
            if offset > 0:
                if offset not in offsets:
                    continue
                tpl_key = "before_due"
            elif offset == 0:
                if 0 not in offsets:
                    continue
                tpl_key = "due_today"
            else:
                # overdue: send every Nth day after due
                days_overdue = -offset
                if days_overdue % overdue_every != 0:
                    continue
                tpl_key = "overdue"

            # Dedup: same tenant + kind + installment, already sent today (#75) —
            # an indexed lookup on (tenant_id, kind, installment_id, created_at)
            # instead of a leading-wildcard LIKE on the body that can't use an index.
            already = (await db.execute(
                select(Notification.id).where(
                    Notification.tenant_id == inst.tenant_id,
                    Notification.kind == f"reminder.{tpl_key}",
                    Notification.installment_id == inst.id,
                    Notification.created_at >= datetime.combine(today, datetime.min.time(), tzinfo=UTC),
                ).limit(1)
            )).scalar_one_or_none()
            if already:
                skipped += 1
                continue

            customer = (await db.execute(
                select(Customer).where(Customer.id == inst.customer_id)
            )).scalar_one_or_none()
            if customer is None:
                continue

            remaining = (inst.principal or Decimal("0")) - (inst.paid_amount or Decimal("0"))
            ctx = {
                "customer_name": customer.full_name or "",
                "amount": str(inst.monthly_amount or 0),
                "due_date": inst.next_due_date.isoformat(),
                "contract_number": inst.contract_number or "",
                "remaining": str(remaining),
                "days_overdue": str(max(0, -offset)),
            }

            tpl = (
                templates.get(tpl_key)
                or _default_template(tpl_key)
            )
            body = render(tpl, **ctx)

            # Resolve "destination user" — invitation flow links customer →
            # user via telegram_id; fall back to the customer's tenant owner
            # if there's no User row (rare).
            from app.models import User
            recipient = None
            if customer.telegram_id:
                recipient = (await db.execute(
                    select(User).where(User.telegram_id == customer.telegram_id)
                )).scalar_one_or_none()
            telegram_ok = False
            if recipient is not None:
                telegram_ok = await notify_user(
                    db,
                    user_id=recipient.id,
                    tenant_id=inst.tenant_id,
                    kind=f"reminder.{tpl_key}",
                    title="To'lov eslatmasi",
                    installment_id=inst.id,
                    body=body,
                )
                if telegram_ok:
                    sent_customer += 1

            # SMS fallback (Round 25): no Telegram link OR the Telegram send
            # failed → try SMS, subject to tenant budget + customer opt-in.
            if not telegram_ok and await _try_sms_fallback(db, s, customer, inst, tpl_key, body):
                sent_sms += 1

            # For overdue, also poke the tenant's owner so they can take action.
            if tpl_key == "overdue":
                owner_tpl = templates.get("owner_overdue_alert") or _default_template("owner_overdue_alert")
                count = await notify_tenant_target(
                    db,
                    tenant_id=inst.tenant_id,
                    kind="reminder.owner_overdue",
                    title="Kechikkan to'lov",
                    body=render(owner_tpl, **ctx),
                )
                sent_owner += count

        log.info(
            "cron.send_reminders sent_customer=%d sent_sms=%d sent_owner=%d skipped_dup=%d total=%d",
            sent_customer, sent_sms, sent_owner, skipped, checked,
        )
        return {
            "sent_customer": sent_customer,
            "sent_sms": sent_sms,
            "sent_owner": sent_owner,
            "skipped_dup": skipped,
            "checked": checked,
        }


async def _try_sms_fallback(
    db: AsyncSession,
    s: TenantSettings | None,
    customer: Customer,
    inst: Installment,
    tpl_key: str,
    text: str,
) -> bool:
    """Send a reminder via SMS when Telegram is unavailable.

    Gated by: provider configured, tenant has a positive monthly budget with
    headroom, customer phone is a valid UZ mobile, and the customer hasn't
    explicitly opted out of SMS. Idempotent per (installment, kind, day) via
    the ``sms_messages`` log. Returns True only on a successful provider send.
    """
    from app.models import NotificationChannel, SmsMessage
    from app.models.enums import NotificationChannelType, SmsStatus
    from app.services import sms_eskiz

    if not sms_eskiz.is_configured():
        return False
    budget = int((s.sms_budget_uzs_per_month if s else 0) or 0)
    if budget <= 0:
        return False

    phone = sms_eskiz.normalize_uz_phone(customer.phone)
    if phone is None:
        return False

    # Respect explicit opt-out: an `sms` channel row whose opted_in_at is NULL
    # means "recorded a preference but not opted in" → don't send. No row at
    # all → default-allow as a fallback.
    sms_chan = (await db.execute(
        select(NotificationChannel).where(
            NotificationChannel.customer_id == customer.id,
            NotificationChannel.channel == NotificationChannelType.sms,
        )
    )).scalar_one_or_none()
    if sms_chan is not None and sms_chan.opted_in_at is None:
        return False

    kind = f"reminder.{tpl_key}"
    today = date.today()
    today_start = datetime.combine(today, datetime.min.time(), tzinfo=UTC)
    month_start = datetime(today.year, today.month, 1, tzinfo=UTC)

    # Dedup: already sent (or pending) for this installment + kind today.
    dup = (await db.execute(
        select(SmsMessage).where(
            SmsMessage.tenant_id == inst.tenant_id,
            SmsMessage.installment_id == inst.id,
            SmsMessage.kind == kind,
            SmsMessage.created_at >= today_start,
            SmsMessage.status.in_([SmsStatus.sent, SmsStatus.pending]),
        )
    )).scalar_one_or_none()
    if dup is not None:
        return False

    # Budget headroom (month-to-date successful spend + this message).
    spent = (await db.execute(
        select(func.coalesce(func.sum(SmsMessage.cost_uzs), Decimal("0"))).where(
            SmsMessage.tenant_id == inst.tenant_id,
            SmsMessage.status == SmsStatus.sent,
            SmsMessage.created_at >= month_start,
        )
    )).scalar_one()
    est = sms_eskiz.estimate_cost_uzs(sms_eskiz.strip_html(text))
    if Decimal(spent) + Decimal(est) > Decimal(budget):
        # (#106) Per-row — debug, not info, so it doesn't flood logs at scale.
        log.debug("cron.sms_fallback skip=over_budget tenant=%s", inst.tenant_id)
        return False

    sender = (s.sms_sender_alpha if s else None) or None
    result = await sms_eskiz.send_sms(customer.phone, text, sender=sender)

    db.add(SmsMessage(
        tenant_id=inst.tenant_id,
        customer_id=customer.id,
        installment_id=inst.id,
        kind=kind,
        phone=phone,
        text=sms_eskiz.strip_html(text)[:1000],
        parts=result.parts,
        cost_uzs=Decimal(result.cost_uzs),
        status=SmsStatus.sent if result.ok else SmsStatus.failed,
        provider_message_id=result.provider_message_id,
        error=result.error,
    ))
    await db.commit()
    return result.ok


@single_instance("daily_owner_briefing")
async def daily_owner_briefing_job() -> dict[str, Any]:
    """Cron 09:30 — Round 24 hook. Sends each owner a single Telegram
    summary: "Bugun: 12 to'lov · 3 kechikkan · 1.2M so'm".

    Body lives here for now; Round 24 will move it to `services/reports.py`
    and add per-tenant customisation.
    """
    from app.models import Tenant, TenantUser, User
    from app.models.enums import TenantRole
    from app.services.notifications import send_to_telegram

    today = date.today()
    async with SessionLocal() as db:
        if not await is_business_day(db, today):
            return {"skipped": True, "reason": "holiday"}

        tenants = (await db.execute(select(Tenant))).scalars().all()
        sent = 0
        for t in tenants:
            # Today's stats
            due_today = (await db.execute(
                select(Installment).where(
                    Installment.tenant_id == t.id,
                    Installment.next_due_date == today,
                    Installment.status.in_([InstallmentStatus.active, InstallmentStatus.overdue]),
                )
            )).scalars().all()
            overdue = (await db.execute(
                select(Installment).where(
                    Installment.tenant_id == t.id,
                    Installment.status == InstallmentStatus.overdue,
                )
            )).scalars().all()
            # Yesterday's collected (approved) payments.
            from app.models import Payment
            from app.models.enums import PaymentStatus
            yesterday = today - timedelta(days=1)
            collected = (await db.execute(
                select(func.coalesce(func.sum(Payment.amount), Decimal("0")))
                .where(
                    Payment.tenant_id == t.id,
                    Payment.status == PaymentStatus.approved,
                    Payment.method != PaymentMethod.late_fee,  # (#121) accrual, not collected
                    func.date(func.coalesce(Payment.paid_at, Payment.approved_at, Payment.created_at)) == yesterday,
                )
            )).scalar_one()

            if not due_today and not overdue and not collected:
                continue
            sum_due = sum((i.monthly_amount or Decimal("0")) for i in due_today)
            text = (
                f"<b>Bugungi briefing</b>\n"
                f"📅 Bugun to'lash kerak: <b>{len(due_today)}</b> "
                f"(~{sum_due:,.0f} so'm)\n"
                f"⚠️ Kechikkanlar: <b>{len(overdue)}</b>\n"
                f"💰 Kecha yig'ildi: <b>{collected:,.0f} so'm</b>"
            )
            owners = (await db.execute(
                select(User.telegram_id)
                .join(TenantUser, TenantUser.user_id == User.id)
                .where(
                    TenantUser.tenant_id == t.id,
                    TenantUser.role == TenantRole.owner,
                    TenantUser.is_active.is_(True),
                )
            )).all()
            for (tg_id,) in owners:
                if tg_id and await send_to_telegram(tg_id, text):
                    sent += 1
        log.info("cron.daily_owner_briefing sent=%d", sent)
        return {"sent": sent}


# Days of suspension before a tenant is fully blocked (no access).
SUSPEND_GRACE_DAYS = 14
# When to warn owners that the trial is ending (days remaining).
TRIAL_WARN_OFFSETS = (3, 1, 0)


@single_instance("enforce_trials")
async def enforce_trials_job() -> dict[str, Any]:
    """Cron 03:45 — drive the trial → suspended → blocked lifecycle.

    Three idempotent passes (status is the guard, so re-running is safe):
      1. **Expire**: ``demo`` tenants whose ``trial_ends_at`` has passed →
         ``suspended`` (stamp ``suspended_at``). Suspended = read-only.
      2. **Block**: ``suspended`` tenants whose ``suspended_at`` + 14d has
         passed → ``blocked`` (no access).
      3. **Warn**: owners of ``demo`` tenants 3/1/0 days before expiry get a
         single Telegram nudge per offset per day.
    """
    from app.models import Tenant, TenantUser, User
    from app.models.enums import TenantRole, TenantStatus
    from app.services.notifications import send_to_telegram

    now = datetime.now(UTC)
    today = now.date()
    today_start = datetime.combine(today, datetime.min.time(), tzinfo=UTC)

    async with SessionLocal() as db:
        # The platform owner picks what an expired demo does: suspend (default,
        # read-only), block (locked immediately) or keep (leave it running).
        from app.services.demo_plan import get_config
        on_expiry = str((await get_config(db)).get("on_expiry") or "suspend")

        # 1) demo → suspended/blocked (trial elapsed). "keep" skips this step.
        expired = (await db.execute(
            select(Tenant).where(
                Tenant.status == TenantStatus.demo,
                Tenant.trial_ends_at.is_not(None),
                Tenant.trial_ends_at < now,
            )
        )).scalars().all()
        suspended = 0
        if on_expiry != "keep":
            for t in expired:
                t.status = TenantStatus.blocked if on_expiry == "block" else TenantStatus.suspended
                t.suspended_at = now
                suspended += 1

        # 2) suspended → blocked (grace elapsed)
        grace_cutoff = now - timedelta(days=SUSPEND_GRACE_DAYS)
        stale = (await db.execute(
            select(Tenant).where(
                Tenant.status == TenantStatus.suspended,
                Tenant.suspended_at.is_not(None),
                Tenant.suspended_at < grace_cutoff,
            )
        )).scalars().all()
        blocked = 0
        for t in stale:
            t.status = TenantStatus.blocked
            blocked += 1

        await db.commit()

        # 3) warn owners of trials nearing expiry (3/1/0 days out)
        from app.models import Notification
        warned = 0
        active_trials = (await db.execute(
            select(Tenant).where(
                Tenant.status == TenantStatus.demo,
                Tenant.trial_ends_at.is_not(None),
            )
        )).scalars().all()
        for t in active_trials:
            assert t.trial_ends_at is not None  # filtered by trial_ends_at.is_not(None) above
            days_left = (t.trial_ends_at.date() - today).days
            if days_left not in TRIAL_WARN_OFFSETS:
                continue
            kind = f"trial.warn_{days_left}"
            # Dedup: one warning per tenant per offset per day.
            already = (await db.execute(
                select(Notification).where(
                    Notification.tenant_id == t.id,
                    Notification.kind == kind,
                    Notification.created_at >= today_start,
                )
            )).scalar_one_or_none()
            if already is not None:
                continue

            if days_left == 0:
                text = (
                    "<b>Sinov muddati bugun tugaydi</b>\n"
                    "Hisobingiz vaqtincha to'xtatiladi. Tarifni tanlab, "
                    "ishni davom ettiring."
                )
            else:
                text = (
                    f"<b>Sinov muddati {days_left} kundan keyin tugaydi</b>\n"
                    "Uzluksiz ishlash uchun tarifni tanlang."
                )
            owners = (await db.execute(
                select(User)
                .join(TenantUser, TenantUser.user_id == User.id)
                .where(
                    TenantUser.tenant_id == t.id,
                    TenantUser.role == TenantRole.owner,
                    TenantUser.is_active.is_(True),
                )
            )).scalars().all()
            delivered = False
            for owner in owners:
                if owner.telegram_id and await send_to_telegram(owner.telegram_id, text):
                    delivered = True
                # Stamp a Notification (per owner — user_id is required) so the
                # dedup guard fires next run regardless of Telegram delivery.
                db.add(Notification(
                    user_id=owner.id,
                    tenant_id=t.id,
                    kind=kind,
                    title="Sinov muddati",
                    body=text,
                ))
            if delivered:
                warned += 1
        await db.commit()

        log.info(
            "cron.enforce_trials suspended=%d blocked=%d warned=%d",
            suspended, blocked, warned,
        )
        return {"suspended": suspended, "blocked": blocked, "warned": warned}


# ── default templates (seed if tenant didn't override) ─────────────────────

_DEFAULTS_UZ = {
    "before_due":
        "Salom, {customer_name}!\n"
        "Sizning {contract_number} shartnomangiz bo'yicha keyingi to'lov:\n"
        "💰 <b>{amount} so'm</b>\n"
        "📅 {due_date}\n\n"
        "O'z vaqtida to'lasangiz, kechiktirish penyasiz qoladi.",
    "due_today":
        "Salom, {customer_name}!\n"
        "Bugun to'lash kerak: <b>{amount} so'm</b>\n"
        "Shartnoma: {contract_number}\n\n"
        "Mini-App orqali tezda to'lashingiz mumkin.",
    "overdue":
        "Salom, {customer_name}.\n"
        "Sizning to'lovingiz <b>{days_overdue} kun</b> kechikdi.\n"
        "Qarz: <b>{remaining} so'm</b>\n\n"
        "Iltimos, eng tezda to'lab qo'ying.",
    "owner_overdue_alert":
        "⚠️ <b>Kechikkan mijoz</b>\n"
        "{customer_name} — {days_overdue} kun kechikdi\n"
        "Qarz: {remaining} so'm\n"
        "Shartnoma: {contract_number}",
}


@single_instance("billing_cycle")
async def run_billing_cycle_job() -> dict[str, Any]:
    """Cron (1st of month, 04:00) — issue this period's subscription invoices."""
    from app.services import billing

    async with SessionLocal() as db:
        issued = await billing.run_billing_cycle(db)
        await db.commit()
    log.info("cron.billing_cycle issued=%d", issued)
    return {"issued": issued}


@single_instance("billing_dunning")
async def run_dunning_job() -> dict[str, Any]:
    """Cron (daily 04:15) — flip overdue invoices and suspend/block debtors."""
    from app.services import billing

    async with SessionLocal() as db:
        summary = await billing.run_dunning(db)
        await db.commit()
    log.info("cron.billing_dunning %s", summary)
    return summary


def _default_template(key: str) -> str:
    return _DEFAULTS_UZ.get(key, "")


# Useful for the admin endpoint that lists the canonical defaults.
def default_reminder_templates() -> dict[str, str]:
    return dict(_DEFAULTS_UZ)


# ── #166 data-retention purge ─────────────────────────────────────────────────

# Conservative, fixed retention windows. PII past these is deleted so logs /
# notifications / expired tokens / aged risk-signals don't grow without bound (the
# Privacy Policy promises deletion). Financial records (installments/payments) are
# NEVER touched — those are kept by the deliberate no-soft-delete design (#100).
_SMS_RETENTION_DAYS = 180
_NOTIFICATION_RETENTION_DAYS = 90
_BROADCAST_RETENTION_DAYS = 180
_AUDIT_RETENTION_DAYS = 365
_INVITATION_RETENTION_DAYS = 30   # days PAST expiry before a dead invite is purged


async def _purge_batched(db: AsyncSession, model: Any, predicate: Any, *, batch: int = 1000) -> int:
    """Delete rows matching ``predicate`` in id-keyed batches (bounded locks, one
    commit per batch). Idempotent. Returns the number of rows deleted."""
    total = 0
    while True:
        ids = (await db.execute(
            select(model.id).where(predicate).limit(batch)
        )).scalars().all()
        if not ids:
            break
        await db.execute(delete(model).where(model.id.in_(ids)))
        await db.commit()
        total += len(ids)
    return total


async def _purge_expired(db: AsyncSession, *, now: datetime | None = None) -> dict[str, int]:
    """The retention-purge body (parameterized by session + clock for testing).
    Deletes PII past its retention window; never touches installments/payments."""
    from app.models import (
        AuditLog,
        Broadcast,
        CustomerRiskSignal,
        Invitation,
        Notification,
        SmsMessage,
    )

    now = now or datetime.now(UTC)
    counts: dict[str, int] = {}
    counts["sms_messages"] = await _purge_batched(
        db, SmsMessage, SmsMessage.created_at < now - timedelta(days=_SMS_RETENTION_DAYS),
    )
    counts["notifications"] = await _purge_batched(
        db, Notification, Notification.created_at < now - timedelta(days=_NOTIFICATION_RETENTION_DAYS),
    )
    # Deleting the parent broadcast cascades broadcast_recipients (telegram_id PII).
    counts["broadcasts"] = await _purge_batched(
        db, Broadcast, Broadcast.created_at < now - timedelta(days=_BROADCAST_RETENTION_DAYS),
    )
    counts["audit_log"] = await _purge_batched(
        db, AuditLog, AuditLog.created_at < now - timedelta(days=_AUDIT_RETENTION_DAYS),
    )
    # Long-dead invitations hold preset PII; purge once well past expiry.
    counts["invitations"] = await _purge_batched(
        db, Invitation, Invitation.expires_at < now - timedelta(days=_INVITATION_RETENTION_DAYS),
    )
    # Risk signals carry a natural expiry; drop the ones that have aged out.
    counts["risk_signals"] = await _purge_batched(
        db, CustomerRiskSignal, CustomerRiskSignal.expires_at < now,
    )
    return counts


@single_instance("purge_expired_pii")
async def purge_expired_pii_job() -> dict[str, Any]:
    """Cron 04:30 — delete PII past its retention window so it doesn't accumulate
    forever (#166). Financial records are never deleted."""
    async with SessionLocal() as db:
        counts = await _purge_expired(db)
    log.info("cron.purge_expired_pii %s", counts)
    return {"purged": counts}
