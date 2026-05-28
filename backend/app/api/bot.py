"""HTTP handlers that the Telegram bot uses: webhook + management endpoints."""
from __future__ import annotations

import logging

from aiogram.types import MenuButtonWebApp, Update, WebAppInfo
from fastapi import APIRouter, Header, HTTPException, Request, status

from app.bot.main import build_bot, build_dispatcher, setup_commands
from app.config import settings

router = APIRouter(prefix="/bot", tags=["bot"])
logger = logging.getLogger("muddato.bot.api")

_bot = build_bot()
_dp = build_dispatcher()

WEBHOOK_PATH = "/api/bot/webhook"
SECRET_HEADER = "X-Telegram-Bot-Api-Secret-Token"


@router.post("/webhook", status_code=status.HTTP_200_OK)
async def telegram_webhook(
    request: Request,
    secret: str | None = Header(default=None, alias=SECRET_HEADER),
):
    """Receives Telegram updates. Configure with /api/bot/set-webhook."""
    expected_secret = settings.secret_key[:32]
    if secret != expected_secret:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad_secret")
    payload = await request.json()
    update = Update.model_validate(payload)
    await _dp.feed_update(_bot, update)
    return {"ok": True}


@router.post("/set-webhook")
async def set_webhook():
    """Idempotently register the webhook, slash commands, and chat menu button."""
    url = f"{settings.backend_url.rstrip('/')}{WEBHOOK_PATH}"
    expected_secret = settings.secret_key[:32]
    await _bot.set_webhook(
        url=url,
        secret_token=expected_secret,
        drop_pending_updates=True,
        allowed_updates=["message", "callback_query", "my_chat_member"],
    )
    await setup_commands(_bot)
    # Persistent menu button → opens the WebApp directly without typing /start.
    await _bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(
            text="Muddato'ni ochish",
            web_app=WebAppInfo(url=settings.frontend_url.rstrip("/")),
        ),
    )
    info = await _bot.get_webhook_info()
    return {
        "url": info.url,
        "pending": info.pending_update_count,
        "has_custom_certificate": info.has_custom_certificate,
        "menu_button_url": settings.frontend_url.rstrip("/"),
    }


@router.post("/delete-webhook")
async def delete_webhook():
    await _bot.delete_webhook(drop_pending_updates=True)
    return {"ok": True}


@router.get("/info")
async def webhook_info():
    info = await _bot.get_webhook_info()
    me = await _bot.get_me()
    return {
        "username": me.username,
        "webhook_url": info.url,
        "pending": info.pending_update_count,
        "last_error_message": info.last_error_message,
    }
