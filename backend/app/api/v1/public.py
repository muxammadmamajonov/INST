"""Public, unauthenticated endpoints used by the marketing site.

These power the muddato.uz landing page (and any future public pages).
Keep this surface minimal and read-only — anything that needs auth
belongs under /platform, /tenant, /client, /me.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import db_session
from app.models.platform import Plan
from app.schemas.plans import PlanOut

router = APIRouter(prefix="/public", tags=["public"])


@router.get("/plans", response_model=list[PlanOut])
async def list_public_plans(session: AsyncSession = Depends(db_session)) -> list[Plan]:
    """All visible-to-the-public plans, ordered for marketing display."""
    stmt = (
        select(Plan)
        .where(Plan.is_active.is_(True))
        .order_by(Plan.sort_order, Plan.price)
    )
    return list((await session.execute(stmt)).scalars())
