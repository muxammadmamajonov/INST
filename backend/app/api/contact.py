"""Public contact form — forwards submissions to the Muddato support channel."""
from __future__ import annotations

import logging
from datetime import UTC, datetime

from aiogram.exceptions import TelegramAPIError
from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.api.bot import _bot
from app.config import settings
from app.core.ratelimit import public_form_limit

router = APIRouter(prefix="/contact", tags=["contact"])
logger = logging.getLogger("muddato.contact")

CHANNEL_ID = -1003916712263  # Muddato support channel


class ContactSubmission(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    contact: str = Field(min_length=4, max_length=128)
    contact_kind: str = Field(pattern="^(phone|email)$")
    message: str | None = Field(default=None, max_length=2000)
    locale: str = Field(default="uz", pattern="^(uz|ru)$")


@router.post("/submit", status_code=status.HTTP_202_ACCEPTED, dependencies=[public_form_limit()])
async def submit_contact(body: ContactSubmission, request: Request) -> dict:
    """Format the form and post it into the Telegram support channel."""
    ts = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    ip = request.client.host if request.client else None
    ua = (request.headers.get("user-agent") or "").replace("<", "&lt;").replace(">", "&gt;")

    body_text = (body.message or "—").replace("<", "&lt;").replace(">", "&gt;")
    title_text = body.title.replace("<", "&lt;").replace(">", "&gt;")
    contact_text = body.contact.replace("<", "&lt;").replace(">", "&gt;")

    text = (
        f"<b>📥 Yangi murojaat</b>\n"
        f"\n"
        f"<b>Sarlavha:</b> {title_text}\n"
        f"<b>{'Telefon' if body.contact_kind == 'phone' else 'E-pochta'}:</b> {contact_text}\n"
        f"<b>Til:</b> {body.locale}\n"
        f"\n"
        f"<b>Xabar:</b>\n{body_text}\n"
        f"\n"
        f"<i>{ts} · {ip or '-'} · {ua[:80]}</i>"
    )

    try:
        await _bot.send_message(chat_id=CHANNEL_ID, text=text, parse_mode="HTML")
    except TelegramAPIError as e:
        logger.error("contact.send failed: %s", e)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "telegram_send_failed") from e

    return {"ok": True}


# Reference `settings` so the import isn't flagged unused (read lazily elsewhere).
_ = settings
