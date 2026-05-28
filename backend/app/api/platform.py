"""Platform-admin scoped endpoints — visible only to super_admin/support."""
from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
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


# ── admins ─────────────────────────────────────────────────────────────────

@router.get("/admins")
async def list_admins(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(User).where(User.platform_role.is_not(None)).order_by(User.created_at.desc())
    )).scalars().all()
    return {
        "items": [
            {
                "id": str(u.id),
                "telegram_id": u.telegram_id,
                "telegram_username": u.telegram_username,
                "first_name": u.first_name,
                "last_name": u.last_name,
                "platform_role": u.platform_role.value if u.platform_role else None,
                "is_active": u.is_active,
                "last_seen_at": u.last_seen_at.isoformat() if u.last_seen_at else None,
                "created_at": u.created_at.isoformat(),
            }
            for u in rows
        ],
    }


# ── audit log ──────────────────────────────────────────────────────────────

from app.models import AuditLog  # noqa: E402


@router.get("/audit")
async def list_audit(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = 50, offset: int = 0,
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(AuditLog).order_by(AuditLog.created_at.desc()).offset(offset).limit(min(limit, 200))
    )).scalars().all()
    total = (await db.execute(select(func.count(AuditLog.id)))).scalar_one()
    return {
        "items": [
            {
                "id": str(a.id),
                "tenant_id": str(a.tenant_id) if a.tenant_id else None,
                "actor_user_id": str(a.actor_user_id) if a.actor_user_id else None,
                "action": a.action,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "ip": a.ip,
                "created_at": a.created_at.isoformat(),
            }
            for a in rows
        ],
        "total": total,
    }


# ── promo codes ────────────────────────────────────────────────────────────

from app.models import PromoCode  # noqa: E402
from decimal import Decimal


class PromoCodeIn(BaseModel):
    code: str = Field(min_length=2, max_length=32)
    description: str | None = None
    kind: str = Field(pattern="^(percent|fixed)$")
    value: Decimal
    max_uses: int | None = None
    valid_from: datetime | None = None
    valid_until: datetime | None = None


@router.get("/promos")
async def list_promos(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(PromoCode).order_by(PromoCode.created_at.desc())
    )).scalars().all()
    return {
        "items": [
            {
                "id": str(p.id),
                "code": p.code,
                "description": p.description,
                "kind": p.kind,
                "value": float(p.value or 0),
                "max_uses": p.max_uses,
                "used_count": p.used_count,
                "valid_from": p.valid_from.isoformat() if p.valid_from else None,
                "valid_until": p.valid_until.isoformat() if p.valid_until else None,
                "is_active": p.is_active,
            }
            for p in rows
        ],
    }


@router.post("/promos", status_code=status.HTTP_201_CREATED)
async def create_promo(
    body: PromoCodeIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    promo = PromoCode(**body.model_dump(exclude_unset=True))
    db.add(promo)
    await db.commit()
    await db.refresh(promo)
    return {"id": str(promo.id), "code": promo.code}


# ── ad campaigns ───────────────────────────────────────────────────────────

from app.models import AdCampaign  # noqa: E402


@router.get("/ads")
async def list_ads(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(AdCampaign).order_by(AdCampaign.created_at.desc())
    )).scalars().all()
    return {
        "items": [
            {
                "id": str(a.id),
                "name": a.name,
                "channel": a.channel,
                "status": a.status,
                "budget": int(a.budget or 0),
                "spent": int(a.spent or 0),
                "leads_count": a.leads_count,
                "converted_tenants": a.converted_tenants,
                "started_at": a.started_at.isoformat() if a.started_at else None,
                "ended_at": a.ended_at.isoformat() if a.ended_at else None,
            }
            for a in rows
        ],
    }


# ── referrals ──────────────────────────────────────────────────────────────

from app.models import Referral  # noqa: E402


@router.get("/referrals")
async def list_referrals(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(Referral).order_by(Referral.created_at.desc())
    )).scalars().all()
    return {
        "items": [
            {
                "id": str(r.id),
                "referrer_user_id": str(r.referrer_user_id),
                "referee_tenant_id": str(r.referee_tenant_id) if r.referee_tenant_id else None,
                "status": r.status,
                "credit_amount": float(r.credit_amount or 0),
                "notes": r.notes,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


# ── settings (singleton key/value) ─────────────────────────────────────────

from app.models import PlatformSetting  # noqa: E402


@router.get("/settings")
async def list_settings(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(PlatformSetting).order_by(PlatformSetting.key)
    )).scalars().all()
    return {
        "items": [
            {"key": s.key, "value": s.value, "description": s.description}
            for s in rows
        ],
    }


# Silence unused imports — kept available for future endpoints.
_ = (TenantSubscription, TenantUser)
