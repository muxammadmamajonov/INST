"""Platform admin: promo codes — create/list/disable.

Redemption logic (apply to a tenant's next charge) is wired separately when
the billing job runs; promo_redemptions records actual uses.
"""
from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.models.promos import PromoCode

router = APIRouter(prefix="/platform/promos", tags=["platform:promos"])


class PromoIn(BaseModel):
    code: str
    kind: str  # percent | fixed | free_days
    value: Decimal
    currency: Optional[str] = None
    audience: str = "all"
    max_redemptions: Optional[int] = None
    max_per_user: int = 1
    starts_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    note: Optional[str] = None


class PromoOut(PromoIn):
    id: uuid.UUID
    is_active: bool
    created_at: datetime


@router.get("", response_model=list[PromoOut])
async def list_promos(
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    rows = (await session.execute(
        select(PromoCode).order_by(PromoCode.created_at.desc())
    )).scalars().all()
    return [PromoOut.model_validate(r, from_attributes=True) for r in rows]


@router.post("", response_model=PromoOut, status_code=201)
async def create_promo(
    body: PromoIn,
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    if body.kind not in ("percent", "fixed", "free_days"):
        raise HTTPException(status_code=400, detail="invalid kind")
    if body.audience not in ("all", "non_tenant", "active_tenants", "new_signups"):
        raise HTTPException(status_code=400, detail="invalid audience")
    row = PromoCode(
        code=body.code.upper().strip(),
        kind=body.kind, value=body.value, currency=body.currency,
        audience=body.audience, max_redemptions=body.max_redemptions,
        max_per_user=body.max_per_user, starts_at=body.starts_at,
        expires_at=body.expires_at, note=body.note,
    )
    session.add(row)
    try:
        await session.flush()
    except Exception as exc:
        raise HTTPException(status_code=409, detail=f"code conflict: {exc}")
    return PromoOut.model_validate(row, from_attributes=True)


@router.patch("/{promo_id}", response_model=PromoOut)
async def update_promo(
    promo_id: uuid.UUID,
    body: dict,
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    row = await session.get(PromoCode, promo_id)
    if not row:
        raise HTTPException(status_code=404, detail="not found")
    for k in ("is_active", "audience", "max_redemptions", "max_per_user",
              "starts_at", "expires_at", "note", "currency", "value", "kind"):
        if k in body:
            setattr(row, k, body[k])
    await session.flush()
    return PromoOut.model_validate(row, from_attributes=True)


@router.delete("/{promo_id}")
async def delete_promo(
    promo_id: uuid.UUID,
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    row = await session.get(PromoCode, promo_id)
    if not row:
        raise HTTPException(status_code=404, detail="not found")
    await session.delete(row)
    return {"ok": True}
