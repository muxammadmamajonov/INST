"""Tenant settings — single rich document per tenant.

Frontend renders this as 4-5 sub-pages but the API is a single GET + a
single PATCH (or per-section PATCH for finer control). PATCH only touches
the fields you pass; missing fields are left alone.
"""
from __future__ import annotations

import logging
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Literal, cast
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.tenant import _require_owner_or_manager, resolve_tenant
from app.config import settings as app_settings
from app.db import get_db
from app.models import Plan, Tenant, TenantSettings, TenantUser

log = logging.getLogger("muddato.tenant_settings")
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
    # Segment — lives on Tenant (not TenantSettings); handled specially below.
    business_type:       str | None = None
    business_type_other: str | None = None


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
    early_payoff_discount_pct:    Decimal | None = Field(default=None, ge=0, le=50)
    commission_rate_pct:          Decimal | None = Field(default=None, ge=0, le=100)


class PaymentsIn(BaseModel):
    payment_methods:           dict | None = None
    click_merchant_id:         str | None = None
    click_service_id:          str | None = None
    click_secret_key:          str | None = None
    payme_merchant_id:         str | None = None
    payme_secret_key:          str | None = None
    card_payment_instructions: str | None = None


class RiskNetworkIn(BaseModel):
    risk_network_opt_in: bool | None = None


class SmsConfigIn(BaseModel):
    sms_budget_uzs_per_month: int | None = Field(default=None, ge=0, le=100_000_000)
    sms_sender_alpha:         str | None = Field(default=None, max_length=16)


class TenantSettingsPatch(BaseModel):
    """Union patch — pass any combination of the sub-sections."""
    profile:       BusinessProfileIn | None = None
    reminders:     RemindersIn | None = None
    calc:          CalcDefaultsIn | None = None
    payments:      PaymentsIn | None = None
    customer_form: CustomerFormIn | None = None
    product_form:  ProductFormIn | None = None
    risk:          RiskNetworkIn | None = None
    sms:           SmsConfigIn | None = None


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


class CustomerFormIn(BaseModel):
    """Custom field definitions controlled by the tenant."""
    fields:       list[dict] | None = None
    auto_approve: bool | None = None


class ProductFormIn(BaseModel):
    """Named, typed catalog attribute definitions controlled by the tenant."""
    fields: list[dict] | None = None


# Sensible out-of-the-box catalog fields for a phone shop. Returned whenever
# the tenant hasn't customised their own — so the product form is never blank.
DEFAULT_PRODUCT_FIELDS: list[dict] = [
    {"key": "brand",   "label": "Brend",      "type": "text",   "required": True,  "order": 0},
    {"key": "model",   "label": "Model",      "type": "text",   "required": True,  "order": 1},
    {"key": "storage", "label": "Xotira",     "type": "text",   "required": False, "order": 2},
    {"key": "color",   "label": "Rang",       "type": "text",   "required": False, "order": 3},
    {"key": "imei1",   "label": "IMEI 1",     "type": "imei",   "required": True,  "max_length": 14, "order": 4},
    {"key": "imei2",   "label": "IMEI 2",     "type": "imei",   "required": False, "max_length": 14, "order": 5},
]


class BotConfigIn(BaseModel):
    bot_mode: Literal["shared", "tenant"] | None = None
    # Raw bot token; we'll validate via getMe, then store ciphertext.
    bot_token: str | None = None


def _serialize(s: TenantSettings, tenant: Tenant | None = None, *, plan_allows_bot: bool = False) -> dict:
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
            "business_type":       tenant.business_type if tenant else None,
            "business_type_other": tenant.business_type_other if tenant else None,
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
            "early_payoff_discount_pct":    float(getattr(s, "early_payoff_discount_pct", 0) or 0),
            "commission_rate_pct":          float(getattr(s, "commission_rate_pct", 0) or 0),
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
        "bot": {
            "bot_mode":         s.bot_mode,
            "bot_username":     s.bot_username,
            "bot_activated_at": s.bot_activated_at.isoformat() if s.bot_activated_at else None,
            # Don't echo the token back, only show "is set" hint
            "bot_token_set":    bool(s.bot_token_ciphertext),
            # (#39) Whether the tenant's PLAN permits a dedicated bot, so the UI can
            # mark the feature plan-locked UPFRONT instead of 403-ing after the
            # owner walks the wizard and pastes a token.
            "plan_allows_bot":  plan_allows_bot,
        },
        "customer_form": {
            "fields":       s.customer_form_fields or [],
            "auto_approve": s.auto_approve_customers,
        },
        "product_form": {
            "fields": s.product_form_fields or DEFAULT_PRODUCT_FIELDS,
        },
        "risk": {
            "risk_network_opt_in": bool(getattr(s, "risk_network_opt_in", False)),
        },
        "sms": {
            "sms_budget_uzs_per_month": int(getattr(s, "sms_budget_uzs_per_month", 0) or 0),
            "sms_sender_alpha":         getattr(s, "sms_sender_alpha", None),
        },
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
    }


def _mask(secret: str | None) -> str | None:
    """Avoid leaking secrets back to the client — show only last 4 chars."""
    if not secret:
        return None
    return "*" * max(0, len(secret) - 4) + secret[-4:]


# ── endpoints ───────────────────────────────────────────────────────────

async def _plan_allows_bot(db: AsyncSession, tenant: Tenant) -> bool:
    """(#39) True if the tenant's plan permits a dedicated Telegram bot (bot_mode='tenant')."""
    plan = (await db.execute(select(Plan).where(Plan.code == tenant.plan_code))).scalar_one_or_none()
    return bool(plan and plan.bot_mode == "tenant")


@router.get("/settings")
async def get_settings(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    s = await _get_or_create_settings(db, tenant)
    return _serialize(s, tenant, plan_allows_bot=await _plan_allows_bot(db, tenant))


@router.patch("/settings")
async def patch_settings(
    body: TenantSettingsPatch,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    s = await _get_or_create_settings(db, tenant)

    # business_type / business_type_other live on Tenant, not TenantSettings.
    if body.profile is not None:
        pdata = body.profile.model_dump(exclude_unset=True)
        if "business_type" in pdata:
            tenant.business_type = pdata.pop("business_type")
        if "business_type_other" in pdata:
            tenant.business_type_other = pdata.pop("business_type_other")

    def _apply(group_obj: BaseModel | None) -> None:
        if group_obj is None:
            return
        for k, v in group_obj.model_dump(exclude_unset=True).items():
            # Don't overwrite stored secrets with their masked echo.
            if k.endswith("secret_key") and isinstance(v, str) and v.startswith("*"):
                continue
            # (#84) Index the Payme secret by a blind HMAC so the webhook does an
            # O(1) lookup instead of decrypting every tenant's key — computed from
            # the plaintext, before the encrypt step just below.
            if k == "payme_secret_key" and isinstance(v, str):
                from app.core.crypto import blind_index
                s.payme_secret_bidx = blind_index(v, context="payme_secret") if v else None
            # Encrypt provider secrets at rest before storing.
            if k.endswith("secret_key") and isinstance(v, str) and v:
                from app.core.crypto import encrypt_secret
                v = encrypt_secret(v)
            # Handled on the Tenant row above — not a TenantSettings column.
            if k in ("business_type", "business_type_other"):
                continue
            setattr(s, k, v)

    _apply(body.profile)
    _apply(body.reminders)
    _apply(body.calc)
    _apply(body.payments)
    _apply(body.risk)
    _apply(body.sms)
    if body.customer_form:
        if body.customer_form.fields is not None:
            # Cap the number of custom fields by the tenant's plan. Trial
            # & Lite get 0 (only the built-in fields), Pro 20, Custom ~999.
            plan = (await db.execute(
                select(Plan).where(Plan.code == tenant.plan_code)
            )).scalar_one_or_none()
            cap = cast(int, plan.max_custom_fields) if plan else 0
            if len(body.customer_form.fields) > cap:
                raise HTTPException(
                    status.HTTP_402_PAYMENT_REQUIRED,
                    f"plan_custom_fields_limit:{cap}",
                )
            s.customer_form_fields = body.customer_form.fields
        if body.customer_form.auto_approve is not None:
            s.auto_approve_customers = body.customer_form.auto_approve

    if body.product_form and body.product_form.fields is not None:
        # Same plan cap as customer fields — Trial/Lite get the built-in
        # defaults only (cap 0), Pro 20, Custom ~999.
        plan = (await db.execute(
            select(Plan).where(Plan.code == tenant.plan_code)
        )).scalar_one_or_none()
        cap = cast(int, plan.max_custom_fields) if plan else 0
        if len(body.product_form.fields) > cap:
            raise HTTPException(
                status.HTTP_402_PAYMENT_REQUIRED,
                f"plan_custom_fields_limit:{cap}",
            )
        s.product_form_fields = body.product_form.fields

    await db.commit()
    await db.refresh(s)
    await db.refresh(tenant)
    return _serialize(s, tenant, plan_allows_bot=await _plan_allows_bot(db, tenant))


# ── tenant bot activation (Pro+ plans only) ────────────────────────────

@router.post("/settings/bot/activate")
async def activate_tenant_bot(
    body: BotConfigIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Validate the tenant's bot token via Telegram getMe, set its webhook
    to point at our /api/bot/t/<tenant_id>/webhook endpoint, save the
    bot_username + ciphertext for later use."""
    tenant, membership = ctx
    _require_owner_or_manager(membership)

    if not body.bot_token:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bot_token_required")

    plan = (await db.execute(select(Plan).where(Plan.code == tenant.plan_code))).scalar_one_or_none()
    if not plan or plan.bot_mode != "tenant":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "plan_does_not_allow_tenant_bot")

    # 1) Validate the token: getMe must succeed and return a bot.
    try:
        async with httpx.AsyncClient(timeout=10.0) as http:
            r = await http.get(f"https://api.telegram.org/bot{body.bot_token}/getMe")
    except httpx.HTTPError as e:
        # (#147) Can't reach Telegram → 502, not an unhandled 500.
        log.warning("tenant_bot_getMe_unreachable tenant=%s err=%s", tenant.id, type(e).__name__)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "telegram_unreachable") from e
    if r.status_code != 200:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"bot_invalid: {r.text[:200]}")
    data = r.json()
    if not data.get("ok") or not data.get("result", {}).get("is_bot"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "not_a_bot")
    bot_username = data["result"]["username"]

    # 2) Set webhook → backend's /api/bot/t/<tenant_id>/webhook. The
    #    secret_token is derived deterministically from SECRET_KEY +
    #    tenant_id so we can verify it on every incoming update without
    #    storing yet another secret per tenant. See app.api.bot._tenant_secret.
    from app.api.bot import _tenant_secret  # local import to dodge a circle
    webhook_url = f"{app_settings.backend_url.rstrip('/')}/api/bot/t/{tenant.id}/webhook"
    secret_token = _tenant_secret(tenant.id)
    try:
        async with httpx.AsyncClient(timeout=10.0) as http:
            r = await http.post(
                f"https://api.telegram.org/bot{body.bot_token}/setWebhook",
                data={
                    "url": webhook_url,
                    "secret_token": secret_token,
                    "drop_pending_updates": "true",
                    "allowed_updates": '["message","callback_query","my_chat_member"]',
                },
            )
        if r.status_code != 200 or not r.json().get("ok"):
            log.warning("tenant_bot_setWebhook_failed tenant=%s body=%s", tenant.id, r.text[:300])
            # Don't fail the whole activation — they can retry; the token is still saved.
    except httpx.HTTPError as e:
        # (#147) Network error reaching Telegram — non-fatal too (token saved; retry later).
        log.warning("tenant_bot_setWebhook_unreachable tenant=%s err=%s", tenant.id, type(e).__name__)

    # 3a) Register slash commands + chat menu so the new bot looks
    #     like @MuddatoBot from day one. Errors here are non-fatal
    #     (token validity is already proven by the getMe call above).
    try:
        async with httpx.AsyncClient(timeout=10.0) as http:
            await http.post(
                f"https://api.telegram.org/bot{body.bot_token}/setMyCommands",
                json={"commands": [
                    {"command": "start",  "description": "Boshlash"},
                    {"command": "login",  "description": "Hisobga kirish"},
                    {"command": "help",   "description": "Yordam"},
                ]},
            )
            await http.post(
                f"https://api.telegram.org/bot{body.bot_token}/setChatMenuButton",
                json={"menu_button": {
                    "type": "web_app",
                    "text": "Muddato'ni ochish",
                    "web_app": {"url": app_settings.frontend_url.rstrip("/")},
                }},
            )
    except Exception as e:
        log.warning("tenant_bot_setup_commands_failed: %s", e)

    # 3) Persist
    s = await _get_or_create_settings(db, tenant)
    s.bot_mode = "tenant"
    s.bot_token_ciphertext = body.bot_token   # encrypted at rest by EncryptedStr (#83)
    s.bot_username = bot_username
    s.bot_activated_at = datetime.now(UTC)

    from app.services import audit
    await audit.record(
        db, action="tenant.bot_activate", tenant_id=tenant.id,
        actor_user_id=membership.user_id, entity_type="tenant_settings",
        entity_id=str(tenant.id), after={"bot_username": bot_username},
    )
    await db.commit()
    await db.refresh(s)

    return {"ok": True, "bot_username": bot_username, "webhook_url": webhook_url}


@router.post("/settings/bot/deactivate")
async def deactivate_tenant_bot(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Revert to shared @MuddatoBot. We don't delete the bot upstream
    (tenant retains ownership) — just stop using it."""
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    s = await _get_or_create_settings(db, tenant)
    # Best-effort: unset the webhook on the tenant's bot so it doesn't
    # keep sending us updates we won't process.
    if s.bot_token_ciphertext:
        try:
            async with httpx.AsyncClient(timeout=5.0) as http:
                await http.post(f"https://api.telegram.org/bot{s.bot_token_ciphertext}/deleteWebhook")
        except Exception as e:
            log.warning("tenant_bot_unset_webhook_failed: %s", e)
    s.bot_mode = "shared"
    s.bot_token_ciphertext = None
    s.bot_username = None
    s.bot_activated_at = None
    await db.commit()

    # Drop the cached aiogram Bot so the next activate (possibly with a
    # different token) doesn't accidentally reuse this session.
    from app.api.bot import _invalidate_tenant_bot
    _invalidate_tenant_bot(tenant.id)

    return {"ok": True}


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
            invitation_status=tu.invitation_status,
        )
        for (tu, u) in rows
    ]


@router.post("/staff", status_code=status.HTTP_201_CREATED)
async def invite_staff(
    body: StaffInviteIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    from sqlalchemy import func as _f

    from app.models import User
    from app.models.enums import TenantRole
    tenant, membership = ctx
    _require_owner_or_manager(membership)

    # Plan cap (R39): a hard staff limit blocks; a soft limit with overage is
    # allowed (billed monthly). Counts only *active* members. Resolution of the
    # effective limit (plan + per-tenant overrides + demo config) lives in
    # plan_limits.
    from app.services import plan_limits
    active_count = (await db.execute(
        select(_f.count(TenantUser.id)).where(
            TenantUser.tenant_id == tenant.id,
            TenantUser.is_active.is_(True),
        )
    )).scalar_one()
    decision = await plan_limits.check_limit(db, tenant, "staff", int(active_count), 1)
    if not decision.allowed:
        raise HTTPException(
            status.HTTP_402_PAYMENT_REQUIRED,
            f"plan_staff_limit_reached:{decision.limit}",
        )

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
        # The owner seeded this row directly — they haven't logged in via
        # an invitation link yet, so the membership is "pending acceptance"
        # until the new user does ``/start`` against the bot.
        invitation_status="pending",
    )
    db.add(tu)
    await db.flush()
    from app.services import audit
    await audit.record(
        db, action="staff.invite", tenant_id=tenant.id,
        actor_user_id=membership.user_id, entity_type="tenant_user",
        entity_id=str(tu.id),
        after={"role": tu.role.value, "telegram_id": body.telegram_id},
    )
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
    from app.services import audit
    await audit.record(
        db, action="staff.revoke", tenant_id=tenant.id,
        actor_user_id=membership.user_id, entity_type="tenant_user",
        entity_id=str(tu.id),
        before={"role": tu.role.value, "user_id": str(tu.user_id)},
    )
    await db.delete(tu)
    await db.commit()


# ── Round 18 endpoints: reminder test send + holidays list ─────────────

class TestReminderIn(BaseModel):
    template_key: Literal["before_due", "due_today", "overdue", "owner_overdue_alert"]
    # Optional override of the stored template — lets the user preview an
    # in-flight edit without saving first.
    template_override: str | None = None


@router.post("/settings/reminders/test")
async def test_reminder_send(
    body: TestReminderIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Send the chosen reminder template to the *current user's* Telegram with
    fake but realistic placeholder values. Lets owners preview a template edit
    before it goes live to real customers.
    """
    tenant, membership = ctx
    _require_owner_or_manager(membership)

    from app.models import User
    from app.services.notifications import notify_user, render
    from app.services.scheduler import default_reminder_templates

    user = (await db.execute(select(User).where(User.id == membership.user_id))).scalar_one()
    if not user.telegram_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "user_has_no_telegram_id")

    s = await _get_or_create_settings(db, tenant)
    templates = (s.reminder_templates or {})
    tpl = (
        body.template_override
        or templates.get(body.template_key)
        or default_reminder_templates().get(body.template_key, "")
    )
    if not tpl:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "template_unset")

    ctx_vars = {
        "customer_name": user.first_name or "Test mijoz",
        "amount":        "850,000",
        "due_date":      "2026-06-03",
        "contract_number": "MDD-2026-000123",
        "remaining":     "2,550,000",
        "days_overdue":  "2",
        # Legacy placeholder names some tenant templates may still use.
        "days_left":     "3",
        "contract":      "MDD-2026-000123",
        "phone":         "+998901234567",
    }
    text = render(tpl, **ctx_vars)
    ok = await notify_user(
        db,
        user_id=user.id,
        tenant_id=tenant.id,
        kind="reminder.test",
        title=f"📋 Test: {body.template_key}",
        body=text,
        persist=False,
    )
    return {"sent": ok, "rendered": text}


@router.get("/settings/holidays")
async def list_tenant_holidays(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    year: int | None = None,
) -> list[dict]:
    """Read-only holiday list — used by the Settings → Reminders UI so the
    owner sees which days the cron will skip."""
    tenant, _ = ctx
    _ = tenant  # not used (holidays are platform-wide), kept for guard parity
    from app.models import Holiday

    q = select(Holiday).order_by(Holiday.holiday_date.asc())
    if year is not None:
        from datetime import date as _date
        q = q.where(
            Holiday.holiday_date >= _date(year, 1, 1),
            Holiday.holiday_date < _date(year + 1, 1, 1),
        )
    rows = (await db.execute(q)).scalars().all()
    return [
        {
            "date": h.holiday_date.isoformat(),
            "name_uz": h.name_uz,
            "name_ru": h.name_ru,
            "kind": h.kind,
        }
        for h in rows
    ]

