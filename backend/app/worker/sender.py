"""Outbound delivery helpers used by worker jobs.

Resolves the correct bot token (constructor vs a specific tenant) and sends via
the lightweight telegram_service HTTP client (no aiogram needed in the worker)."""
from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.platform import Tenant
from app.services import telegram_service
from app.services.tenant_service import get_bot_token

_token_cache: dict[str, str] = {}


async def _tenant_token(session: AsyncSession, tenant_id: uuid.UUID) -> str | None:
    key = str(tenant_id)
    if key in _token_cache:
        return _token_cache[key]
    tenant = await session.get(Tenant, tenant_id)
    if not tenant or not tenant.bot_token_encrypted:
        return None
    token = get_bot_token(tenant)
    _token_cache[key] = token
    return token


async def send(
    session: AsyncSession,
    *,
    telegram_id: int,
    text: str,
    bot_scope: str = "tenant",
    tenant_id: uuid.UUID | None = None,
    photo: str | None = None,
    document: str | None = None,
) -> None:
    """Raises telegram_service.TelegramError on failure."""
    if bot_scope == "constructor":
        token = settings.constructor_bot_token
    else:
        if not tenant_id:
            raise telegram_service.TelegramError("tenant_id required")
        token = await _tenant_token(session, tenant_id)
    if not token:
        raise telegram_service.TelegramError("no bot token")

    if photo:
        await telegram_service.send_photo(token, telegram_id, photo, caption=text)
    elif document:
        await telegram_service.send_document(token, telegram_id, document, caption=text)
    else:
        await telegram_service.send_message(token, telegram_id, text)
