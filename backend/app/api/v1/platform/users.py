"""Platform admin: manage end-of-funnel bot users who haven't created a tenant.

These are people who opened @MuddatoBot, picked a language (and maybe started
the Add Bot flow), but never finished. Useful for re-engagement broadcasts.
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.models.bot_prefs import BotUserPrefs
from app.models.platform import Tenant

router = APIRouter(prefix="/platform/users", tags=["platform:users"])


@router.get("")
async def list_bot_users(
    q: Optional[str] = None,
    only_non_tenant: bool = True,
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    """List people who have interacted with the constructor bot.

    `only_non_tenant=true` excludes anyone who already owns a tenant — useful
    when you want a broadcast/promo audience of "haven't signed up yet".
    """
    stmt = select(BotUserPrefs).order_by(BotUserPrefs.updated_at.desc())
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(
            func.lower(BotUserPrefs.first_name).like(like),
            func.lower(BotUserPrefs.last_name).like(like),
            func.lower(BotUserPrefs.username).like(like),
            BotUserPrefs.phone.like(f"%{q}%"),
        ))
    if only_non_tenant:
        tenant_owners = select(Tenant.owner_telegram_id).where(Tenant.owner_telegram_id.isnot(None))
        stmt = stmt.where(~BotUserPrefs.telegram_id.in_(tenant_owners))

    total = await session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = (await session.execute(
        stmt.limit(size).offset((page - 1) * size)
    )).scalars().all()
    return {
        "items": [
            {
                "telegram_id": r.telegram_id,
                "first_name": r.first_name,
                "last_name": r.last_name,
                "username": r.username,
                "phone": r.phone,
                "language": r.language,
                "last_seen_at": r.last_seen_at,
                "created_at": r.created_at,
            }
            for r in rows
        ],
        "total": int(total or 0),
        "page": page,
        "size": size,
    }
