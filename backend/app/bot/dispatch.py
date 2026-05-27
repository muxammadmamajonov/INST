"""Multi-bot aiogram wiring.

- ONE constructor Dispatcher + Bot.
- ONE tenant Dispatcher (shared handlers) + a cache of per-tenant Bot instances.
Webhook ingress (app.api.v1.tg.webhooks) calls feed_constructor_update /
feed_tenant_update. FSM state is kept in Redis so it survives across stateless
webhook calls."""
from __future__ import annotations

import uuid

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.fsm.storage.memory import MemoryStorage

from app.core.config import settings
from app.core.logging import get_logger
from app.db.session import session_scope
from app.models.platform import Tenant
from app.services.tenant_service import get_bot_token

log = get_logger("bot.dispatch")


def _storage():
    try:
        from aiogram.fsm.storage.redis import RedisStorage

        return RedisStorage.from_url(settings.redis_url)
    except Exception as exc:  # pragma: no cover
        log.warning("Redis FSM storage unavailable (%s); using in-memory storage", exc)
        return MemoryStorage()


# --- Constructor ---
_constructor_bot: Bot | None = None
_constructor_dp: Dispatcher | None = None


def build_constructor_dispatcher() -> Dispatcher:
    from app.bot.constructor.router import router as constructor_router
    from app.bot.middlewares import RateLimitMiddleware
    from app.bot.middlewares.lang import LanguageMiddleware

    dp = Dispatcher(storage=_storage())
    # LanguageMiddleware must run before any handler so `lang` is injected.
    dp.message.middleware(LanguageMiddleware())
    dp.callback_query.middleware(LanguageMiddleware())
    dp.message.middleware(RateLimitMiddleware())
    dp.include_router(constructor_router)
    return dp


def get_constructor_bot() -> Bot:
    global _constructor_bot
    if _constructor_bot is None:
        if not settings.constructor_bot_token:
            raise RuntimeError("CONSTRUCTOR_BOT_TOKEN not configured")
        _constructor_bot = Bot(
            settings.constructor_bot_token,
            default=DefaultBotProperties(parse_mode="HTML"),
        )
    return _constructor_bot


def get_constructor_dp() -> Dispatcher:
    global _constructor_dp
    if _constructor_dp is None:
        _constructor_dp = build_constructor_dispatcher()
    return _constructor_dp


# --- Tenant ---
_tenant_dp: Dispatcher | None = None
_tenant_bots: dict[str, Bot] = {}


def build_tenant_dispatcher() -> Dispatcher:
    from app.bot.middlewares import RateLimitMiddleware, TenantContextMiddleware
    from app.bot.tenant.router import router as tenant_router

    dp = Dispatcher(storage=_storage())
    dp.message.middleware(TenantContextMiddleware())
    dp.callback_query.middleware(TenantContextMiddleware())
    dp.message.middleware(RateLimitMiddleware())
    dp.include_router(tenant_router)
    return dp


def get_tenant_dp() -> Dispatcher:
    global _tenant_dp
    if _tenant_dp is None:
        _tenant_dp = build_tenant_dispatcher()
    return _tenant_dp


async def get_tenant_bot(tenant_id: uuid.UUID) -> Bot | None:
    key = str(tenant_id)
    if key in _tenant_bots:
        return _tenant_bots[key]
    async with session_scope() as session:
        tenant = await session.get(Tenant, tenant_id)
        if not tenant or not tenant.bot_token_encrypted:
            return None
        token = get_bot_token(tenant)
    bot = Bot(token, default=DefaultBotProperties(parse_mode="HTML"))
    _tenant_bots[key] = bot
    return bot


# --- Webhook ingress ---
async def feed_constructor_update(update: dict) -> None:
    dp = get_constructor_dp()
    bot = get_constructor_bot()
    await dp.feed_raw_update(bot, update)


async def feed_tenant_update(tenant_id: uuid.UUID, update: dict) -> None:
    bot = await get_tenant_bot(tenant_id)
    if not bot:
        log.warning("no bot for tenant %s", tenant_id)
        return
    dp = get_tenant_dp()
    await dp.feed_raw_update(bot, update, tenant_id=tenant_id)
