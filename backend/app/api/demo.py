"""Demo-intent flow.

Landing visitors fill in a short form and get a deep-link to @MuddatoBot.
We stash the form data in Redis with a 24 h TTL; the bot's ``/start`` handler
redeems it and provisions a Tenant + 7-day trial subscription.
"""
from __future__ import annotations

import json
import secrets
import string
import time
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.ratelimit import public_form_limit
from app.core.redis import get_redis
from app.core.validators import UzPhone
from app.db import get_db
from app.services.demo_plan import get_config as get_demo_config

router = APIRouter(prefix="/demo", tags=["demo"])

# Redis key namespace for pending demo intents.
_INTENT_PREFIX = "muddato:demo_intent:"
INTENT_TTL_SECONDS = 24 * 60 * 60   # 24 h


def _make_slug(length: int = 8) -> str:
    alphabet = string.ascii_lowercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


class DemoIntentRequest(BaseModel):
    business_name: str = Field(min_length=2, max_length=120)
    owner_name: str = Field(min_length=2, max_length=80)
    phone: UzPhone = Field(min_length=4, max_length=32)
    # Any real plan code from the catalog (starter/business/pro/flex/…); the demo
    # form sends the code from GET /plans/public. Kept loose on purpose so it
    # never 422s when the catalog changes — provisioning falls back if unknown.
    plan_code: str = Field(default="", max_length=40)
    locale: str = Field(default="uz", pattern="^(uz|ru)$")
    referrer: str | None = Field(default=None, max_length=120)


class DemoIntentResponse(BaseModel):
    slug: str
    telegram_url: str
    expires_in_seconds: int = INTENT_TTL_SECONDS
    trial_days: int = 14


@router.post("/intent", response_model=DemoIntentResponse, dependencies=[public_form_limit()])
async def create_intent(
    body: DemoIntentRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DemoIntentResponse:
    redis = get_redis()
    slug = _make_slug()
    # (#195) Trial length comes from the demo_plan config — the single source of
    # truth — so the landing form, the intent, the bot message and provisioning all
    # agree (was a hardcoded 7 here vs 14 in config + marketing copy).
    trial_days = int((await get_demo_config(db)).get("trial_days") or 14)

    payload = {
        **body.model_dump(),
        "created_at": int(time.time()),
        "trial_days": trial_days,
        "ip": request.client.host if request.client else None,
        "user_agent": request.headers.get("user-agent"),
    }
    await redis.set(
        _INTENT_PREFIX + slug,
        json.dumps(payload, ensure_ascii=False),
        ex=INTENT_TTL_SECONDS,
    )

    bot_username = settings.telegram_bot_username.lstrip("@")
    return DemoIntentResponse(
        slug=slug,
        telegram_url=f"https://t.me/{bot_username}?start=demo_{slug}",
        trial_days=trial_days,
    )


@router.get("/intent/{slug}")
async def peek_intent(slug: str) -> dict:
    """Inspect an intent (used by the bot handler to redeem)."""
    raw = await get_redis().get(_INTENT_PREFIX + slug)
    if not raw:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "intent_not_found")
    return json.loads(raw)


async def consume_intent(slug: str) -> dict | None:
    """Pop the intent atomically — returns None if it doesn't exist or already consumed."""
    redis = get_redis()
    key = _INTENT_PREFIX + slug
    # GETDEL is atomic on Redis 6.2+.
    raw = await redis.getdel(key)
    return json.loads(raw) if raw else None


__all__ = ("INTENT_TTL_SECONDS", "consume_intent", "router")
