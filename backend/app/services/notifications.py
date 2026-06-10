"""Telegram notification dispatcher.

All user-facing notifications in Muddato go through Telegram (no web bell,
no email). This service exposes a small async API that:

  - sends a message to a single user (by user_id or telegram_id),
  - sends a message to a tenant's configured target (owner DM, channel, or both),
  - renders a template string with placeholder substitution,
  - persists a Notification row for auditing,
  - handles transient Telegram errors with one retry.

It intentionally does NOT poll or schedule — that's the reminder
cron's job. This is the pure "send" primitive.
"""
from __future__ import annotations

import asyncio
import html
import logging
from typing import Any
from uuid import UUID

from aiogram import Bot
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.exceptions import TelegramAPIError, TelegramRetryAfter
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Notification, TenantSettings, User

log = logging.getLogger("muddato.notifications")

# Telegram's documented bulk ceiling is ~30 messages/second to *different* users.
# The old 0.03s gap = ~33/s actually EXCEEDED it (intermittent 429s / ban risk on
# a large send). Pace at 20/s — comfortably under the ceiling with headroom for
# the per-send round-trip + flood-control jitter; correctness over raw speed for
# a money-platform bot. send_to_telegram still honours a per-message RetryAfter.
BROADCAST_MIN_INTERVAL = 0.05  # seconds between successful sends (~20 msg/s)

# Reuse a single Bot instance for all notification calls — the aiogram
# default is to use one HTTP session per bot, which is fine for our QPS.
_bot: Bot | None = None


def get_bot() -> Bot:
    global _bot
    if _bot is None:
        _bot = Bot(
            token=settings.telegram_bot_token,
            default=DefaultBotProperties(parse_mode=ParseMode.HTML),
        )
    return _bot


def render(template: str, **vars: Any) -> str:
    """`{customer_name}` style placeholder substitution. Missing keys → blank."""
    if not template:
        return ""
    out = template
    for k, v in vars.items():
        # (#101) Escape user-controlled values (names, contract fields) before
        # they land in a parse_mode=HTML message. A bare "<"/"&" in a name would
        # otherwise make Telegram reject the whole message (silent reminder loss),
        # besides being a minor injection vector. The template's own HTML tags are
        # untouched — only the substituted values are escaped.
        out = out.replace("{" + k + "}", "" if v is None else html.escape(str(v)))
    return out


async def send_to_telegram(
    chat_id: int | str,
    text: str,
    *,
    photo_url: str | None = None,
    button: tuple[str, str] | None = None,  # (label, url)
) -> bool:
    """Low-level send. Returns True on success, False on Telegram error."""
    # (#255) Fast-fail when the Telegram API is in a sustained outage (breaker
    # OPEN), so a broadcast doesn't burn an 8s timeout per recipient. Only a
    # network TIMEOUT trips the breaker below — a per-recipient TelegramAPIError
    # (e.g. the user blocked the bot) is NOT a provider outage and must not.
    from app.core.breaker import telegram_breaker
    if not telegram_breaker.allow():
        log.warning("notifications.telegram_circuit_open chat=%s", chat_id)
        return False

    bot = get_bot()
    markup: InlineKeyboardMarkup | None = None
    if button:
        label, url = button
        markup = InlineKeyboardMarkup(inline_keyboard=[[
            InlineKeyboardButton(text=label, url=url),
        ]])

    async def _do_send() -> None:
        # Hard timeout so a slow/unreachable Telegram API never hangs a request
        # (notifications are best-effort; the caller shouldn't wait forever).
        async with asyncio.timeout(8):
            if photo_url:
                await bot.send_photo(chat_id, photo=photo_url, caption=text, reply_markup=markup)
            else:
                await bot.send_message(chat_id, text=text, reply_markup=markup)

    try:
        await _do_send()
        telegram_breaker.record_success()
        return True
    except TelegramRetryAfter as e:
        # (#75) Telegram flood control — honour retry_after once (capped so a
        # hostile value can't hang the caller), then make a single retry.
        wait = min(int(getattr(e, "retry_after", 1) or 1), 5)
        log.warning("notifications.flood_wait chat=%s retry_after=%s", chat_id, wait)
        try:
            await asyncio.sleep(wait)
            await _do_send()
            telegram_breaker.record_success()
            return True
        except TimeoutError as e2:
            log.warning("notifications.send_timeout_after_flood chat=%s err=%s", chat_id, e2)
            telegram_breaker.record_failure()
            return False
        except TelegramAPIError as e2:
            log.warning("notifications.send_failed_after_flood chat=%s err=%s", chat_id, e2)
            return False
    except TimeoutError as e:
        # Unreachable/slow API → a real outage signal; count it.
        log.warning("notifications.send_timeout chat=%s err=%s", chat_id, e)
        telegram_breaker.record_failure()
        return False
    except TelegramAPIError as e:
        # Per-recipient error (blocked bot, bad chat) — NOT a provider outage.
        log.warning("notifications.send_failed chat=%s err=%s", chat_id, e)
        return False


async def notify_user(
    db: AsyncSession,
    *,
    user_id: UUID,
    tenant_id: UUID | None,
    kind: str,
    title: str,
    body: str,
    link: str | None = None,
    photo_url: str | None = None,
    installment_id: UUID | None = None,
    persist: bool = True,
) -> bool:
    """Send a notification to a user and (optionally) persist a Notification row.

    Used for per-customer payment reminders, payment-approved confirmations,
    broadcast deliveries, etc. The user must have an `telegram_id` for the
    actual Telegram send to happen; otherwise we still write the row so the
    user sees it when they next open the dashboard.
    """
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    sent = False
    if user and user.telegram_id:
        full = f"<b>{title}</b>\n\n{body}" if title else body
        sent = await send_to_telegram(
            user.telegram_id, full,
            photo_url=photo_url,
            button=("Ochish", link) if link else None,
        )
    if persist:
        db.add(Notification(
            user_id=user_id, tenant_id=tenant_id,
            kind=kind, title=title, body=body, link=link,
            installment_id=installment_id,
        ))
        await db.commit()
    return sent


async def notify_tenant_target(
    db: AsyncSession,
    *,
    tenant_id: UUID,
    kind: str,
    title: str,
    body: str,
    photo_url: str | None = None,
) -> int:
    """Send to a tenant's configured target (owner DM / channel / both).

    Returns the number of successful sends. Use this for things the *tenant*
    needs to see (overdue alerts, big sale notifications, etc.) — not for
    things the *customer* needs to see.
    """
    from app.models import TenantUser
    from app.models.enums import TenantRole

    s = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == tenant_id)
    )).scalar_one_or_none()
    target = (s.reminder_target if s else "owner") or "owner"
    channel_id = s.reminder_channel_id if s else None

    sends: list[int | str] = []
    if target in ("owner", "both"):
        # Send to every active owner of this tenant.
        rows = (await db.execute(
            select(User.telegram_id)
            .join(TenantUser, TenantUser.user_id == User.id)
            .where(
                TenantUser.tenant_id == tenant_id,
                TenantUser.role == TenantRole.owner,
                TenantUser.is_active.is_(True),
            )
        )).all()
        sends.extend([r[0] for r in rows if r[0]])
    if target in ("channel", "both") and channel_id:
        sends.append(channel_id)

    full = f"<b>{title}</b>\n\n{body}" if title else body
    ok = 0
    for chat in sends:
        if await send_to_telegram(chat, full, photo_url=photo_url):
            ok += 1
    return ok


async def send_tenant_document(
    db: AsyncSession,
    *,
    tenant_id: UUID,
    data: bytes,
    filename: str,
    caption: str = "",
) -> int:
    """(#206) Send a report file to the tenant's active owners on Telegram.

    Returns the number of successful sends (0 if no owner has started the bot).
    Used so the owner can tap CSV/XLSX/PDF in the dashboard and receive the file
    in their Telegram chat instead of a browser download.
    """
    from aiogram.types import BufferedInputFile

    from app.models import TenantUser
    from app.models.enums import TenantRole

    rows = (await db.execute(
        select(User.telegram_id)
        .join(TenantUser, TenantUser.user_id == User.id)
        .where(
            TenantUser.tenant_id == tenant_id,
            TenantUser.role == TenantRole.owner,
            TenantUser.is_active.is_(True),
        )
    )).all()
    chats = [r[0] for r in rows if r[0]]
    if not chats:
        return 0

    bot = get_bot()
    ok = 0
    for chat in chats:
        try:
            async with asyncio.timeout(15):
                # Fresh InputFile per send — the stream is consumed on upload.
                await bot.send_document(
                    chat, document=BufferedInputFile(data, filename=filename),
                    caption=caption or None,
                )
            ok += 1
        except (TimeoutError, TelegramAPIError) as e:
            log.warning("notifications.send_document_failed chat=%s err=%s", chat, e)
    return ok


async def notify_tenant_target_bg(
    *, tenant_id: UUID, kind: str, title: str, body: str, photo_url: str | None = None,
) -> None:
    """Background-safe variant: opens its own DB session so it can run *after*
    the HTTP response is sent (FastAPI BackgroundTasks). Keeps Telegram latency
    off the request's critical path — e.g. a customer uploading a cash receipt
    gets an instant response instead of waiting on the owner's Telegram send."""
    from app.db import SessionLocal
    try:
        async with SessionLocal() as db:
            await notify_tenant_target(
                db, tenant_id=tenant_id, kind=kind, title=title, body=body, photo_url=photo_url,
            )
    except Exception:  # background best-effort; never crash the worker
        log.exception("notifications.bg_failed tenant=%s kind=%s", tenant_id, kind)


async def deliver_broadcast_bg(*, broadcast_id: UUID, tenant_id: UUID) -> None:
    """Deliver a broadcast off the request path (#75).

    Opens its own session and commits the recipient rows + final counts in one
    short transaction at the *end* — the Telegram sends happen outside any open
    transaction, so no DB connection is pinned for the whole (potentially
    minutes-long) send, and the request returns immediately.
    """
    from datetime import UTC, datetime

    from app.db import SessionLocal
    from app.models import Broadcast, BroadcastRecipient, Customer
    from app.models.enums import BroadcastStatus, BroadcastTarget, CustomerStatus

    try:
        async with SessionLocal() as db:
            b = (await db.execute(
                select(Broadcast).where(Broadcast.id == broadcast_id)
            )).scalar_one_or_none()
            if b is None:
                return
            cq = select(Customer).where(Customer.tenant_id == tenant_id)
            if b.target == BroadcastTarget.all:
                cq = cq.where(Customer.status != CustomerStatus.blocked)
            else:
                cq = cq.where(Customer.status == CustomerStatus.active)
            customers = (await db.execute(cq)).scalars().all()

            button = (
                (b.button_label, b.button_url)
                if b.button_label and b.button_url else None
            )
            text = f"<b>{b.title}</b>\n\n{b.body_uz}"
            sent = failed = 0
            for c in customers:
                ok = False
                if c.telegram_id:
                    ok = await send_to_telegram(
                        c.telegram_id, text, photo_url=b.media_url, button=button,
                    )
                db.add(BroadcastRecipient(
                    broadcast_id=b.id, customer_id=c.id, telegram_id=c.telegram_id,
                    status="sent" if ok else "failed",
                    delivered_at=datetime.now(UTC) if ok else None,
                    error=None if ok else ("no_telegram" if not c.telegram_id else "send_failed"),
                ))
                if ok:
                    sent += 1
                    await asyncio.sleep(BROADCAST_MIN_INTERVAL)  # stay under Telegram's bulk cap
                else:
                    failed += 1

            b.sent_count = sent
            b.failed_count = failed
            b.finished_at = datetime.now(UTC)
            b.status = BroadcastStatus.sent if (sent > 0 or failed == 0) else BroadcastStatus.failed
            await db.commit()
    except Exception:  # background best-effort; never crash the worker
        log.exception("notifications.broadcast_bg_failed broadcast=%s", broadcast_id)


async def deliver_platform_broadcast_bg(*, broadcast_id: UUID) -> None:
    """Deliver a platform-wide (Muddato HQ) broadcast to a chosen user SEGMENT.

    The segment (clients / demo-shop owners / lapsed trials / …) is stored on
    ``broadcast.target_filter["segment"]``; recipients are resolved by
    ``user_segments`` and deduped by Telegram chat. Each recipient gets the body
    in their own locale (``body_ru`` for ru users when present, else ``body_uz``).
    Best-effort, off the request path. Defaults to "owners" for legacy rows.
    """
    from datetime import UTC, datetime

    from app.db import SessionLocal
    from app.models import Broadcast, BroadcastRecipient
    from app.models.enums import BroadcastStatus
    from app.services.user_segments import VALID_SEGMENTS, recipients_with_locale

    try:
        async with SessionLocal() as db:
            b = (await db.execute(
                select(Broadcast).where(Broadcast.id == broadcast_id)
            )).scalar_one_or_none()
            if b is None:
                return
            tf = b.target_filter if isinstance(b.target_filter, dict) else {}
            segment = tf.get("segment") or "owners"
            if segment not in VALID_SEGMENTS:
                segment = "owners"
            recipients = await recipients_with_locale(db, segment)

            button = (
                (b.button_label, b.button_url)
                if b.button_label and b.button_url else None
            )
            sent = failed = 0
            for tg, locale in recipients:
                body = b.body_ru if (locale == "ru" and b.body_ru) else b.body_uz
                text = f"<b>{b.title}</b>\n\n{body}"
                ok = await send_to_telegram(tg, text, photo_url=b.media_url, button=button)
                db.add(BroadcastRecipient(
                    broadcast_id=b.id, customer_id=None, telegram_id=tg,
                    status="sent" if ok else "failed",
                    delivered_at=datetime.now(UTC) if ok else None,
                    error=None if ok else "send_failed",
                ))
                if ok:
                    sent += 1
                    await asyncio.sleep(BROADCAST_MIN_INTERVAL)  # under Telegram's bulk cap
                else:
                    failed += 1

            b.sent_count = sent
            b.failed_count = failed
            b.finished_at = datetime.now(UTC)
            b.status = BroadcastStatus.sent if (sent > 0 or failed == 0) else BroadcastStatus.failed
            await db.commit()
    except Exception:  # background best-effort; never crash the worker
        log.exception("notifications.platform_broadcast_bg_failed broadcast=%s", broadcast_id)
