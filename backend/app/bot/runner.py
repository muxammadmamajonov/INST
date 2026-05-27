"""Bot process entrypoint.

  BOT_RUN_MODE=polling  -> long-poll constructor + all active tenant bots (DEV).
  BOT_RUN_MODE=webhook  -> register webhooks for constructor + tenants, then idle
                           (the FastAPI app handles incoming webhook updates).

Run: python -m app.bot.runner
"""
from __future__ import annotations

import asyncio

from aiogram import Bot
from aiogram.client.default import DefaultBotProperties
from sqlalchemy import select

from app.bot.dispatch import (
    build_tenant_dispatcher,
    get_constructor_bot,
    get_constructor_dp,
)
from app.core.config import settings
from app.core.enums import TenantStatus
from app.core.logging import get_logger, setup_logging
from app.db.session import session_scope
from app.models.platform import Tenant
from app.services import telegram_service
from app.services.tenant_service import get_bot_token, tenant_webhook_path

log = get_logger("bot.runner")


async def _active_tenants() -> list[Tenant]:
    async with session_scope() as session:
        rows = await session.execute(
            select(Tenant).where(
                Tenant.status.in_([TenantStatus.ACTIVE, TenantStatus.DEMO_ACTIVE, TenantStatus.UNLIMITED]),
                Tenant.bot_token_encrypted.is_not(None),
            )
        )
        return list(rows.scalars())


async def run_polling() -> None:
    tasks = []

    if settings.constructor_bot_token:
        ctor_bot = get_constructor_bot()
        ctor_dp = get_constructor_dp()
        await ctor_bot.delete_webhook(drop_pending_updates=True)
        log.info("constructor bot polling")
        tasks.append(asyncio.create_task(ctor_dp.start_polling(ctor_bot, handle_signals=False)))

    for tenant in await _active_tenants():
        try:
            token = get_bot_token(tenant)
        except Exception:
            continue
        bot = Bot(token, default=DefaultBotProperties(parse_mode="HTML"))
        await bot.delete_webhook(drop_pending_updates=True)
        dp = build_tenant_dispatcher()  # own dispatcher per bot for polling
        log.info("tenant bot polling: @%s (%s)", tenant.bot_username, tenant.id)
        tasks.append(asyncio.create_task(dp.start_polling(bot, tenant_id=tenant.id, handle_signals=False)))

    if not tasks:
        log.warning("no bots to poll (configure CONSTRUCTOR_BOT_TOKEN and/or create tenants)")
        while True:
            await asyncio.sleep(3600)
    await asyncio.gather(*tasks)


async def register_webhooks_once() -> None:
    """Register constructor + per-tenant webhooks with Telegram. One-shot.

    Safe to call from api lifespan in webhook mode — survives transient
    Telegram errors per-tenant (logs and continues). New tenants register
    their own webhook via tenant_service on creation, so this only matters
    on cold start or for re-registration after a base-URL change.
    """
    base = (settings.webhook_base_url or "").rstrip("/")
    if not base:
        log.error("WEBHOOK_BASE_URL is required for webhook mode")
        return

    if settings.constructor_bot_token:
        try:
            bot = get_constructor_bot()
            url = f"{base}/tg/webhook/constructor"
            await bot.set_webhook(url, drop_pending_updates=True,
                                  allowed_updates=["message", "callback_query", "my_chat_member"])
            log.info("constructor webhook set: %s", url)
        except Exception as exc:
            log.warning("constructor webhook registration failed: %s", exc)

    for tenant in await _active_tenants():
        try:
            token = get_bot_token(tenant)
        except Exception:
            continue
        url = f"{base}{tenant_webhook_path(tenant.id, tenant.webhook_secret)}"
        try:
            await telegram_service.set_webhook(token, url, secret_token=tenant.webhook_secret)
            log.info("tenant webhook set: @%s", tenant.bot_username)
        except telegram_service.TelegramError as exc:
            log.warning("tenant webhook failed for %s: %s", tenant.id, exc)


async def run_webhook() -> None:
    """Standalone bot-process entrypoint for webhook mode.

    Production deploys (Fly/Render) prefer calling register_webhooks_once()
    from the api lifespan instead — drops a process and ~150MB of RSS.
    This entrypoint stays for completeness / parity with polling mode.
    """
    await register_webhooks_once()
    log.info("webhook mode active; FastAPI handles updates. Idling.")
    while True:
        await asyncio.sleep(3600)


async def main() -> None:
    setup_logging()
    if settings.bot_run_mode == "webhook":
        await run_webhook()
    else:
        await run_polling()


if __name__ == "__main__":
    asyncio.run(main())
