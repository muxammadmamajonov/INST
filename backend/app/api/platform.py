"""Platform-admin scoped endpoints — visible only to super_admin/support."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import current_user
from app.db import get_db
from app.models import (
    Installment, Payment, Plan, Tenant, TenantSubscription, TenantUser, User,
)
from app.models.enums import (
    InstallmentStatus, PaymentStatus, PlatformRole, TenantStatus,
)

router = APIRouter(prefix="/platform", tags=["platform"])


def _require_platform(user: User) -> None:
    if user.platform_role not in (PlatformRole.super_admin, PlatformRole.support):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "platform_only")


@router.get("/overview")
async def overview(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)

    tenants_total = (await db.execute(select(func.count(Tenant.id)))).scalar_one()
    by_status_rows = (await db.execute(
        select(Tenant.status, func.count(Tenant.id)).group_by(Tenant.status)
    )).all()
    by_status = {row[0].value: row[1] for row in by_status_rows}

    active_installments = (
        await db.execute(
            select(func.count(Installment.id)).where(Installment.status == InstallmentStatus.active)
        )
    ).scalar_one()
    pending_receipts = (
        await db.execute(
            select(func.count(Payment.id)).where(Payment.status == PaymentStatus.pending)
        )
    ).scalar_one()
    mrr_estimate = (
        await db.execute(
            select(func.coalesce(func.sum(Plan.price_monthly), 0))
            .select_from(Tenant)
            .join(Plan, Plan.code == Tenant.plan_code)
            .where(Tenant.status == TenantStatus.active)
        )
    ).scalar_one()

    return {
        "tenants_total": tenants_total,
        "tenants_by_status": {
            "active": by_status.get("active", 0),
            "demo": by_status.get("demo", 0),
            "suspended": by_status.get("suspended", 0),
            "blocked": by_status.get("blocked", 0),
        },
        "active_installments": active_installments,
        "pending_receipts": pending_receipts,
        "mrr_estimate_uzs": int(mrr_estimate or 0),
    }


@router.get("/tenants")
async def list_tenants(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> dict:
    _require_platform(user)
    q = select(Tenant).order_by(Tenant.created_at.desc())
    if status_filter:
        try:
            q = q.where(Tenant.status == TenantStatus(status_filter))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_status") from None
    rows = (await db.execute(q.offset(offset).limit(min(limit, 200)))).scalars().all()
    total = (await db.execute(select(func.count(Tenant.id)))).scalar_one()
    return {
        "items": [
            {
                "id": str(t.id),
                "slug": t.slug,
                "name": t.name,
                "status": t.status.value,
                "plan_code": t.plan_code.value,
                "locale": t.locale,
                "contact_phone": t.contact_phone,
                "created_at": t.created_at.isoformat(),
            }
            for t in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/plans")
async def list_plans(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(select(Plan).order_by(Plan.sort_order))).scalars().all()
    return {
        "items": [
            {
                "id": str(p.id),
                "code": p.code.value,
                "name_uz": p.name_uz, "name_ru": p.name_ru,
                "description_uz": p.description_uz, "description_ru": p.description_ru,
                "price_monthly": int(p.price_monthly or 0),
                "max_active_installments": p.max_active_installments,
                "features": p.features,
                "is_active": p.is_active,
            }
            for p in rows
        ],
    }


# Silence unused imports — kept available for future endpoints.
_ = (TenantSubscription, TenantUser)
