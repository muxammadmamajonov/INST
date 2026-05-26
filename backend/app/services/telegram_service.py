"""Thin async client for the Telegram Bot API.

Used for: validating BotFather tokens (getMe), registering webhooks, and sending
messages/media from the worker (notifications, reminders, broadcasts/ads).

The aiogram bots use their own Bot instances for interactive handling; this
service is for backend/worker-initiated calls where spinning up aiogram is
unnecessary. Never logs raw tokens.
"""
from __future__ import annotations

from dataclasses import dataclass

import httpx

from app.core.logging import get_logger

log = get_logger("telegram")

API = "https://api.telegram.org/bot{token}/{method}"
_TIMEOUT = httpx.Timeout(20.0, connect=10.0)


class TelegramError(Exception):
    pass


@dataclass
class BotInfo:
    id: int
    username: str
    first_name: str


async def _call(token: str, method: str, payload: dict | None = None) -> dict:
    url = API.format(token=token, method=method)
    async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
        resp = await client.post(url, json=payload or {})
    data = resp.json()
    if not data.get("ok"):
        # Do not include the token in any error surface.
        raise TelegramError(f"{method} failed: {data.get('description', 'unknown error')}")
    return data["result"]


async def validate_token(token: str) -> BotInfo:
    """Call getMe to verify a BotFather token and return identity."""
    result = await _call(token, "getMe")
    return BotInfo(
        id=result["id"],
        username=result.get("username", ""),
        first_name=result.get("first_name", ""),
    )


async def set_webhook(token: str, url: str, secret_token: str | None = None) -> bool:
    payload: dict = {
        "url": url,
        "allowed_updates": ["message", "callback_query", "my_chat_member"],
        "drop_pending_updates": True,
    }
    if secret_token:
        payload["secret_token"] = secret_token
    return await _call(token, "setWebhook", payload) is True


async def delete_webhook(token: str) -> bool:
    return await _call(token, "deleteWebhook", {"drop_pending_updates": False}) is True


async def get_webhook_info(token: str) -> dict:
    return await _call(token, "getWebhookInfo")


async def send_message(token: str, chat_id: int | str, text: str, **kwargs) -> dict:
    payload = {"chat_id": chat_id, "text": text, "parse_mode": "HTML", **kwargs}
    return await _call(token, "sendMessage", payload)


async def send_photo(token: str, chat_id: int | str, photo: str, caption: str = "", **kwargs) -> dict:
    payload = {"chat_id": chat_id, "photo": photo, "caption": caption, "parse_mode": "HTML", **kwargs}
    return await _call(token, "sendPhoto", payload)


async def send_document(token: str, chat_id: int | str, document: str, caption: str = "", **kwargs) -> dict:
    payload = {"chat_id": chat_id, "document": document, "caption": caption, **kwargs}
    return await _call(token, "sendDocument", payload)


async def get_file(token: str, file_id: str) -> dict:
    return await _call(token, "getFile", {"file_id": file_id})
