from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, tenant_context
from app.core.encryption import encrypt
from app.models.tenant import TenantPaymentCard, TenantSettings
from app.schemas.common import Message
from app.schemas.settings import CardIn, TenantCardOut, TenantSettingsOut, TenantSettingsUpdate

router = APIRouter(prefix="/tenant/settings", tags=["tenant:settings"])


@router.get("", response_model=TenantSettingsOut)
async def get_settings(ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                       session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    settings_row = await session.scalar(select(TenantSettings).where(TenantSettings.tenant_id == tenant_id))
    if not settings_row:
        settings_row = TenantSettings(tenant_id=tenant_id)
        session.add(settings_row)
        await session.flush()
    return settings_row


@router.put("", response_model=TenantSettingsOut)
async def update_settings(body: TenantSettingsUpdate, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                          session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    row = await session.scalar(select(TenantSettings).where(TenantSettings.tenant_id == tenant_id))
    if not row:
        row = TenantSettings(tenant_id=tenant_id)
        session.add(row)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    await session.flush()
    return row


# --- Tenant payment cards ---
@router.get("/cards", response_model=list[TenantCardOut])
async def list_cards(ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                     session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    rows = await session.execute(
        select(TenantPaymentCard).where(TenantPaymentCard.tenant_id == tenant_id).order_by(TenantPaymentCard.sort_order)
    )
    return list(rows.scalars())


@router.post("/cards", response_model=TenantCardOut, status_code=201)
async def create_card(body: CardIn, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                      session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    digits = "".join(ch for ch in body.card_number if ch.isdigit())
    card = TenantPaymentCard(
        tenant_id=tenant_id, title=body.title, card_number_encrypted=encrypt(body.card_number),
        card_last4=digits[-4:] if len(digits) >= 4 else None, card_holder=body.card_holder,
        card_type=body.card_type, bank=body.bank, currency=body.currency, is_active=body.is_active, is_default=body.is_default,
    )
    if body.is_default:
        await session.execute(
            select(TenantPaymentCard).where(TenantPaymentCard.tenant_id == tenant_id)
        )
    session.add(card)
    await session.flush()
    return card


@router.delete("/cards/{card_id}", response_model=Message)
async def delete_card(card_id: uuid.UUID, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                      session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    card = await session.get(TenantPaymentCard, card_id)
    if not card or card.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="card not found")
    await session.delete(card)
    return Message(message="deleted")
