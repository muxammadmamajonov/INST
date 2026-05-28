"""Tenant settings — single rich document per tenant.

Frontend renders this as 4-5 sub-pages but the API is a single GET + a
single PATCH (or per-section PATCH for finer control). PATCH only touches
the fields you pass; missing fields are left alone.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.tenant import resolve_tenant, _require_owner_or_manager
from app.db import get_db
from app.models import Tenant, TenantSettings, TenantUser

router = APIRouter(prefix="/tenant", tags=["tenant.settings"])

CalcFormula = Literal["none", "annuity", "differentiated", "markup"]
ReminderTarget = Literal["owner", "channel", "both"]


# ── pydantic ────────────────────────────────────────────────────────────

class BusinessProfileIn(BaseModel):
    business_name:    str | None = None
    logo_url:         str | None = None
    address:          str | None = None
    contact_phone:    str | None = None
    contact_email:    str | None = None
    contact_telegram: str | None = None
    business_hours:   dict | None = None
    currency:         str | None = None
    default_locale:   str | None = None
    receipt_footer:   str | None = None


class RemindersIn(BaseModel):
    reminder_target:             ReminderTarget | None = None
    reminder_channel_id:         str | None = None
    reminder_overdue_every_days: int | None = Field(default=None, ge=1, le=30)
    reminder_offsets_days:       list[int] | None = None
    reminder_templates:          dict | None = None
    notification_prefs:          dict | None = None


class CalcDefaultsIn(BaseModel):
    default_calc_formula:         CalcFormula | None = None
    default_markup_pct:           Decimal | None = Field(default=None, ge=0, le=200)
    default_max_months:           int | None = Field(default=None, ge=1, le=120)
    default_late_fee_pct_per_day: Decimal | None = Field(default=None, ge=0, le=10)
    default_min_down_pct:         Decimal | None = Field(default=None, ge=0, le=100)


class PaymentsIn(BaseModel):
    payment_methods:           dict | None = None
    click_merchant_id:         str | None = None
    click_service_id:          str | None = None
    click_secret_key:          str | None = None
    payme_merchant_id:         str | None = None
    payme_secret_key:          str | None = None
    card_payment_instructions: str | None = None


class TenantSettingsPatch(BaseModel):
    """Union patch — pass any combination of the four sub-sections."""
    profile:   BusinessProfileIn | None = None
    reminders: RemindersIn | None = None
    calc:      CalcDefaultsIn | None = None
    payments:  PaymentsIn | None = None


# ── helpers ─────────────────────────────────────────────────────────────

async def _get_or_create_settings(db: AsyncSession, tenant: Tenant) -> TenantSettings:
    s = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if s is None:
        s = TenantSettings(tenant_id=tenant.id)
        # Seed reminder templates with sensible Uzbek defaults.
        s.reminder_templates = {
            "before_due": "Salom, {customer_name}! {days_left} kun ichida {amount} UZS to'lash kerak. Shartnoma: {contract}",
            "due_today":  "Salom! Bugun to'lov sanasi: {amount} UZS. Chekni botga yuboring.",
            "overdue":    "Eslatma: {days_overdue} kun kechikdi. To'lash kerak: {amount} UZS.",
            "owner_overdue_alert": "{customer_name} ({phone}) {days_overdue} kun kechikdi. Shartnoma {contract}, qarz: {amount} UZS",
        }
        db.add(s)
        await db.commit()
        await db.refresh(s)
    return s


def _serialize(s: TenantSettings) -> dict:
    return {
        "profile": {
            "business_name":    s.business_name,
            "logo_url":         s.logo_url,
            "address":          s.address,
            "contact_phone":    s.contact_phone,
            "contact_email":    s.contact_email,
            "contact_telegram": s.contact_telegram,
            "business_hours":   s.business_hours or {},
            "currency":         s.currency,
            "default_locale":   s.default_locale,
            "receipt_footer":   s.receipt_footer,
        },
        "reminders": {
            "reminder_target":             s.reminder_target,
            "reminder_channel_id":         s.reminder_channel_id,
            "reminder_overdue_every_days": s.reminder_overdue_every_days,
            "reminder_offsets_days":       s.reminder_offsets_days or [],
            "reminder_templates":          s.reminder_templates or {},
            "notification_prefs":          s.notification_prefs or {},
        },
        "calc": {
            "default_calc_formula":         s.default_calc_formula,
            "default_markup_pct":           float(s.default_markup_pct or 0),
            "default_max_months":           s.default_max_months,
            "default_late_fee_pct_per_day": float(s.default_late_fee_pct_per_day or 0),
            "default_min_down_pct":         float(s.default_min_down_pct or 0),
        },
        "payments": {
            "payment_methods":           s.payment_methods or {},
            "click_merchant_id":         s.click_merchant_id,
            "click_service_id":          s.click_service_id,
            "click_secret_key":          _mask(s.click_secret_key),
            "payme_merchant_id":         s.payme_merchant_id,
            "payme_secret_key":          _mask(s.payme_secret_key),
            "card_payment_instructions": s.card_payment_instructions,
        },
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
    }


def _mask(secret: str | None) -> str | None:
    """Avoid leaking secrets back to the client — show only last 4 chars."""
    if not secret:
        return None
    return "*" * max(0, len(secret) - 4) + secret[-4:]


# ── endpoints ───────────────────────────────────────────────────────────

@router.get("/settings")
async def get_settings(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    s = await _get_or_create_settings(db, tenant)
    return _serialize(s)


@router.patch("/settings")
async def patch_settings(
    body: TenantSettingsPatch,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    s = await _get_or_create_settings(db, tenant)

    def _apply(group_obj: BaseModel | None) -> None:
        if group_obj is None:
            return
        for k, v in group_obj.model_dump(exclude_unset=True).items():
            # Don't overwrite stored secrets with their masked echo.
            if k.endswith("secret_key") and isinstance(v, str) and v.startswith("*"):
                continue
            setattr(s, k, v)

    _apply(body.profile)
    _apply(body.reminders)
    _apply(body.calc)
    _apply(body.payments)

    await db.commit()
    await db.refresh(s)
    return _serialize(s)


# ── tenant staff (a.k.a. team / invitations) ──────────────────────────

class StaffRow(BaseModel):
    id:                 str
    telegram_id:        int
    telegram_username:  str | None = None
    first_name:         str | None = None
    last_name:          str | None = None
    role:               str
    is_active:          bool
    last_seen_at:       str | None = None
    invitation_status:  str    # "active" | "pending" | "rejected"


class StaffInviteIn(BaseModel):
    telegram_id: int = Field(..., gt=0)
    role:        Literal["manager", "sales"] = "sales"
    first_name:  str | None = Field(default=None, max_length=64)


class StaffPatch(BaseModel):
    role:      Literal["owner", "manager", "sales"] | None = None
    is_active: bool | None = None


@router.get("/staff", response_model=list[StaffRow])
async def list_staff(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[StaffRow]:
    """Return all tenant_users for this tenant, joined with the User row."""
    from app.models import User
    tenant, _ = ctx
    rows = (await db.execute(
        select(TenantUser, User)
        .join(User, User.id == TenantUser.user_id)
        .where(TenantUser.tenant_id == tenant.id)
        .order_by(TenantUser.created_at.desc())
    )).all()
    return [
        StaffRow(
            id=str(tu.id),
            telegram_id=u.telegram_id,
            telegram_username=u.telegram_username,
            first_name=u.first_name,
            last_name=u.last_name,
            role=tu.role.value,
            is_active=tu.is_active,
            last_seen_at=u.last_seen_at.isoformat() if u.last_seen_at else None,
            invitation_status="active",
        )
        for (tu, u) in rows
    ]


@router.post("/staff", status_code=status.HTTP_201_CREATED)
async def invite_staff(
    body: StaffInviteIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    from app.models import User
    from app.models.enums import TenantRole
    tenant, membership = ctx
    _require_owner_or_manager(membership)

    # Upsert the user (they may not have logged in yet).
    user = (await db.execute(
        select(User).where(User.telegram_id == body.telegram_id)
    )).scalar_one_or_none()
    if user is None:
        user = User(
            telegram_id=body.telegram_id,
            first_name=body.first_name,
            is_active=True,
        )
        db.add(user); await db.flush()

    # Avoid duplicate memberships.
    existing = (await db.execute(
        select(TenantUser).where(
            TenantUser.tenant_id == tenant.id, TenantUser.user_id == user.id,
        )
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "already_a_member")

    tu = TenantUser(
        tenant_id=tenant.id,
        user_id=user.id,
        role=TenantRole(body.role),
        invited_by_id=membership.user_id,
        is_active=True,
    )
    db.add(tu)
    await db.commit()
    return {"id": str(tu.id), "user_id": str(user.id), "telegram_id": body.telegram_id}


@router.patch("/staff/{tu_id}")
async def update_staff(
    tu_id: UUID,
    body: StaffPatch,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    from app.models.enums import TenantRole
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    tu = (await db.execute(
        select(TenantUser).where(TenantUser.id == tu_id, TenantUser.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if tu is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "membership_not_found")
    # Only an owner can change roles or revoke owners.
    if body.role is not None:
        if membership.role != TenantRole.owner:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "owner_only_for_role_change")
        tu.role = TenantRole(body.role)
    if body.is_active is not None:
        tu.is_active = body.is_active
    await db.commit()
    return {"id": str(tu.id), "role": tu.role.value, "is_active": tu.is_active}


@router.delete("/staff/{tu_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_staff(
    tu_id: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    from app.models.enums import TenantRole
    tenant, membership = ctx
    if membership.role != TenantRole.owner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "owner_only")
    tu = (await db.execute(
        select(TenantUser).where(TenantUser.id == tu_id, TenantUser.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if tu is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "membership_not_found")
    if tu.role == TenantRole.owner:
        # Refuse to delete the last owner — at least one owner must remain.
        from sqlalchemy import func
        owners = (await db.execute(
            select(func.count(TenantUser.id)).where(
                TenantUser.tenant_id == tenant.id,
                TenantUser.role == TenantRole.owner,
                TenantUser.is_active.is_(True),
            )
        )).scalar_one()
        if owners <= 1:
            raise HTTPException(status.HTTP_409_CONFLICT, "cannot_remove_last_owner")
    await db.delete(tu)
    await db.commit()
