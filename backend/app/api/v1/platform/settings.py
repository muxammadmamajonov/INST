from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.core.encryption import encrypt
from app.models.platform import PlatformCard
from app.schemas.common import Message
from app.schemas.settings import CardIn, CardOut, PlatformSettingsUpdate
from app.services import settings_service

router = APIRouter(prefix="/platform/settings", tags=["platform:settings"])


@router.get("", response_model=dict)
async def get_settings(session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)) -> dict[str, Any]:
    return await settings_service.get_all(session)


@router.put("", response_model=dict)
async def update_settings(body: PlatformSettingsUpdate, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    return await settings_service.update_many(session, body.values)


# --- Platform payment cards ---
@router.get("/cards", response_model=list[CardOut])
async def list_cards(session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    rows = await session.execute(select(PlatformCard).order_by(PlatformCard.sort_order))
    return list(rows.scalars())


@router.post("/cards", response_model=CardOut, status_code=201)
async def create_card(body: CardIn, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    digits = "".join(ch for ch in body.card_number if ch.isdigit())
    card = PlatformCard(
        title=body.title,
        card_number_encrypted=encrypt(body.card_number),
        card_last4=digits[-4:] if len(digits) >= 4 else None,
        card_holder=body.card_holder,
        card_type=body.card_type,
        bank=body.bank,
        currency=body.currency,
        is_active=body.is_active,
    )
    session.add(card)
    await session.flush()
    return card


@router.delete("/cards/{card_id}", response_model=Message)
async def delete_card(card_id: uuid.UUID, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    card = await session.get(PlatformCard, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="card not found")
    await session.delete(card)
    return Message(message="deleted")
