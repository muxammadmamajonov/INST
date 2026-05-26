from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException
from slugify import slugify
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.models.platform import Plan
from app.schemas.common import Message
from app.schemas.plans import PlanIn, PlanOut, PlanUpdate

router = APIRouter(prefix="/platform/plans", tags=["platform:plans"])


@router.get("", response_model=list[PlanOut])
async def list_plans(include_inactive: bool = False, session: AsyncSession = Depends(db_session),
                     _: Principal = Depends(require_platform)):
    stmt = select(Plan).order_by(Plan.sort_order, Plan.price)
    if not include_inactive:
        stmt = stmt.where(Plan.is_active.is_(True))
    return list((await session.execute(stmt)).scalars())


@router.post("", response_model=PlanOut, status_code=201)
async def create_plan(body: PlanIn, session: AsyncSession = Depends(db_session),
                      _: Principal = Depends(require_platform)):
    slug = body.slug or slugify(body.name)
    if await session.scalar(select(Plan.id).where(Plan.slug == slug)):
        raise HTTPException(status_code=409, detail="plan slug already exists")
    plan = Plan(**body.model_dump(exclude={"slug"}), slug=slug)
    session.add(plan)
    await session.flush()
    return plan


@router.get("/{plan_id}", response_model=PlanOut)
async def get_plan(plan_id: uuid.UUID, session: AsyncSession = Depends(db_session),
                   _: Principal = Depends(require_platform)):
    plan = await session.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="plan not found")
    return plan


@router.patch("/{plan_id}", response_model=PlanOut)
async def update_plan(plan_id: uuid.UUID, body: PlanUpdate, session: AsyncSession = Depends(db_session),
                      _: Principal = Depends(require_platform)):
    plan = await session.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="plan not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(plan, k, v)
    await session.flush()
    return plan


@router.delete("/{plan_id}", response_model=Message)
async def delete_plan(plan_id: uuid.UUID, hard: bool = False, session: AsyncSession = Depends(db_session),
                      _: Principal = Depends(require_platform)):
    """Soft-deactivate by default; `?hard=true` permanently deletes (only if no
    tenant references the plan)."""
    plan = await session.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="plan not found")
    if hard:
        from app.models.platform import Tenant
        in_use = await session.scalar(select(Tenant.id).where(Tenant.plan_id == plan_id))
        if in_use:
            raise HTTPException(status_code=409, detail="plan is in use by tenants; deactivate instead")
        await session.delete(plan)
        return Message(message="plan deleted")
    plan.is_active = False
    await session.flush()
    return Message(message="plan deactivated")
