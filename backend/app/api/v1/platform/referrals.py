"""Platform admin: list / approve / reject referrals + edit referral settings."""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.models.referrals import Referral, ReferralReward
from app.services import referral_service, settings_service

router = APIRouter(prefix="/platform/referrals", tags=["platform:referrals"])


class ReferralOut(BaseModel):
    id: uuid.UUID
    inviter_telegram_id: int
    invitee_telegram_id: int
    invitee_tenant_id: Optional[uuid.UUID]
    status: str
    reject_reason: Optional[str]
    source: Optional[str]
    qualified_at: Optional[datetime]
    approved_at: Optional[datetime]
    rewarded_at: Optional[datetime]
    created_at: datetime


class ReferralRewardOut(BaseModel):
    id: uuid.UUID
    user_telegram_id: int
    referral_id: Optional[uuid.UUID]
    kind: str
    is_used: bool
    used_at: Optional[datetime]
    expires_at: Optional[datetime]
    created_at: datetime
    note: Optional[str]


@router.get("", response_model=list[ReferralOut])
async def list_referrals(
    status: Optional[str] = None,
    inviter: Optional[int] = None,
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    stmt = select(Referral).order_by(Referral.created_at.desc())
    if status:
        stmt = stmt.where(Referral.status == status)
    if inviter:
        stmt = stmt.where(Referral.inviter_telegram_id == inviter)
    rows = (await session.execute(stmt.limit(500))).scalars().all()
    return [ReferralOut.model_validate(r, from_attributes=True) for r in rows]


@router.get("/stats")
async def stats(
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    counts = dict((await session.execute(
        select(Referral.status, func.count(Referral.id)).group_by(Referral.status)
    )).all())
    rewards_total = await session.scalar(select(func.count(ReferralReward.id)))
    return {
        "by_status": {s: int(n) for s, n in counts.items()},
        "rewards_total": int(rewards_total or 0),
    }


class RejectIn(BaseModel):
    reason: str = "manual"


@router.post("/{referral_id}/reject")
async def reject(referral_id: uuid.UUID, body: RejectIn,
                 _: Principal = Depends(require_platform)):
    await referral_service.admin_reject(referral_id, body.reason)
    return {"ok": True}


@router.post("/{referral_id}/approve")
async def approve(referral_id: uuid.UUID, _: Principal = Depends(require_platform)):
    await referral_service.admin_approve(referral_id)
    return {"ok": True}


@router.get("/rewards", response_model=list[ReferralRewardOut])
async def list_rewards(
    user: Optional[int] = None,
    used: Optional[bool] = None,
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    stmt = select(ReferralReward).order_by(ReferralReward.created_at.desc())
    if user:
        stmt = stmt.where(ReferralReward.user_telegram_id == user)
    if used is not None:
        stmt = stmt.where(ReferralReward.is_used == used)
    rows = (await session.execute(stmt.limit(500))).scalars().all()
    return [ReferralRewardOut.model_validate(r, from_attributes=True) for r in rows]


@router.post("/rewards/{reward_id}/mark_used")
async def mark_reward_used(reward_id: uuid.UUID, _: Principal = Depends(require_platform)):
    await referral_service.admin_mark_reward_used(reward_id)
    return {"ok": True}


# --- settings ----------------------------------------------------------------
_SETTING_KEYS = [
    "ref_enabled",
    "ref_qualifying_days",
    "ref_tier1_threshold", "ref_tier1_kind",
    "ref_tier2_threshold", "ref_tier2_kind",
    "ref_tier3_threshold", "ref_tier3_kind",
    "constructor_bot_username",
]


@router.get("/settings")
async def get_settings_view(
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
) -> dict:
    out: dict[str, str | None] = {}
    for k in _SETTING_KEYS:
        out[k] = await settings_service.get_setting(session, k, None)
    return out


class SettingsIn(BaseModel):
    values: dict[str, str]


@router.put("/settings")
async def update_settings_view(
    body: SettingsIn,
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
) -> dict:
    for k, v in body.values.items():
        if k not in _SETTING_KEYS:
            raise HTTPException(status_code=400, detail=f"unknown key: {k}")
        await settings_service.set_setting(session, k, v)
    return await get_settings_view(session=session, _=_)  # type: ignore[arg-type]
