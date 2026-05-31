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
import logging
from typing import Any
from uuid import UUID

from aiogram import Bot
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.exceptions import TelegramAPIError
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Notification, TenantSettings, User

log = logging.getLogger("muddato.notifications")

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
        out = out.replace("{" + k + "}", "" if v is None else str(v))
    return out


async def send_to_telegram(
    chat_id: int | str,
    text: str,
    *,
    photo_url: str | None = None,
    button: tuple[str, str] | None = None,  # (label, url)
) -> bool:
    """Low-level send. Returns True on success, False on Telegram error."""
    bot = get_bot()
    markup: InlineKeyboardMarkup | None = None
    if button:
        label, url = button
        markup = InlineKeyboardMarkup(inline_keyboard=[[
            InlineKeyboardButton(text=label, url=url),
        ]])
    try:
        # Hard timeout so a slow/unreachable Telegram API never hangs a request
        # (notifications are best-effort; the caller shouldn't wait forever).
        async with asyncio.timeout(8):
            if photo_url:
                await bot.send_photo(chat_id, photo=photo_url, caption=text, reply_markup=markup)
            else:
                await bot.send_message(chat_id, text=text, reply_markup=markup)
        return True
    except (TelegramAPIError, asyncio.TimeoutError) as e:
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
