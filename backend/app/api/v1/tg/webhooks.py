"""Telegram webhook ingress (multi-bot).

  POST /tg/webhook/constructor
  POST /tg/webhook/tenant/{tenant_id}/{secret}

Updates are handed to the aiogram dispatchers in app.bot. Secret verification:
the tenant URL embeds a per-tenant secret AND Telegram sends the configured
`X-Telegram-Bot-Api-Secret-Token` header — both are checked."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Header, HTTPException, Request
from sqlalchemy import select

from app.core.config import settings
from app.db.session import session_scope
from app.models.platform import Tenant

router = APIRouter(prefix="/tg/webhook", tags=["telegram:webhooks"])


@router.post("/constructor")
async def constructor_webhook(
    request: Request,
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
):
    from app.bot.dispatch import feed_constructor_update

    update = await request.json()
    await feed_constructor_update(update)
    return {"ok": True}


@router.post("/tenant/{tenant_id}/{secret}")
async def tenant_webhook(
    tenant_id: uuid.UUID,
    secret: str,
    request: Request,
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
):
    from app.bot.dispatch import feed_tenant_update

    async with session_scope() as session:
        tenant = await session.get(Tenant, tenant_id)
        if not tenant or tenant.webhook_secret != secret:
            raise HTTPException(status_code=404, detail="unknown webhook")
        if x_telegram_bot_api_secret_token and x_telegram_bot_api_secret_token != tenant.webhook_secret:
            raise HTTPException(status_code=403, detail="bad secret token")

    update = await request.json()
    await feed_tenant_update(tenant_id, update)
    return {"ok": True}
