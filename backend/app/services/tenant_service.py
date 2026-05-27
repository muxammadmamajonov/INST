"""Tenant lifecycle: creation from BotFather token, webhook registration,
plan changes, status transitions, demo handling."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from slugify import slugify
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.encryption import decrypt, encrypt
from app.core.enums import ActorType, BotStatus, Currency, TenantStatus
from app.core.logging import get_logger
from app.core.security import generate_webhook_secret
from app.models.platform import Plan, Tenant
from app.models.tenant import TenantAdmin, TenantSettings
from app.services import audit_service, settings_service, telegram_service
from app.services.errors import ConflictError, NotFoundError, ValidationError

log = get_logger("tenant")


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


def tenant_webhook_path(tenant_id: uuid.UUID, secret: str) -> str:
    return f"/tg/webhook/tenant/{tenant_id}/{secret}"


async def _webhook_base(session: AsyncSession) -> str:
    override = await settings_service.get_setting(session, "webhook_base_url", "")
    return (override or settings.webhook_base_url or "").rstrip("/")


def get_bot_token(tenant: Tenant) -> str:
    if not tenant.bot_token_encrypted:
        raise ValidationError("tenant has no bot token")
    return decrypt(tenant.bot_token_encrypted)


async def _unique_slug(session: AsyncSession, name: str) -> str:
    base = slugify(name)[:120] or "tenant"
    slug = base
    i = 1
    while True:
        exists = await session.scalar(select(Tenant.id).where(Tenant.slug == slug))
        if not exists:
            return slug
        i += 1
        slug = f"{base}-{i}"


async def create_tenant_from_token(
    session: AsyncSession,
    *,
    business_name: str,
    bot_token: str,
    owner_telegram_id: int | None,
    owner_full_name: str | None = None,
    owner_phone: str | None = None,
    plan: Plan | None = None,
    as_demo: bool = True,
    language: str = "uz",
) -> Tenant:
    """Validate the token, create the tenant + owner admin + default settings,
    and register the webhook (or leave pending for polling mode)."""
    business_name = (business_name or "").strip()
    if not business_name:
        raise ValidationError("business name is required")

    # Never allow the platform's own constructor bot to be registered as a tenant.
    if bot_token.strip() == (settings.constructor_bot_token or "").strip():
        raise ConflictError(
            "Bu konstruktor botning tokeni. Tenant bot uchun @BotFather'da yangi bot oching."
        )

    # Validate token with Telegram (raises TelegramError on invalid token).
    info = await telegram_service.validate_token(bot_token)

    # One bot token == one tenant (by bot id). If already live, ask for a new bot.
    existing = await session.scalar(select(Tenant).where(Tenant.bot_id == info.id))
    if existing and existing.status != TenantStatus.DELETED:
        raise ConflictError(
            "Bu bot allaqachon platformada faol ishlayapti. "
            "@BotFather orqali yangi bot yarating va uning tokenini yuboring."
        )

    # Detect tokens already wired to a DIFFERENT system (webhook set elsewhere).
    base = await _webhook_base(session)
    try:
        info_wh = await telegram_service.get_webhook_info(bot_token)
        wh_url = (info_wh or {}).get("url") or ""
        host = base.split("//")[-1] if base else ""
        if wh_url and (not host or host not in wh_url):
            raise ConflictError(
                "Bu token boshqa joyda ishlatilmoqda (boshqa webhook o'rnatilgan). "
                "Iltimos, boshqa token yuboring yoki BotFatherda yangi bot oching."
            )
    except telegram_service.TelegramError:
        pass  # webhook info is best-effort; continue

    plan_currency = plan.currency if plan else Currency.UZS
    tenant = Tenant(
        business_name=business_name,
        slug=await _unique_slug(session, business_name),
        owner_telegram_id=owner_telegram_id,
        owner_full_name=owner_full_name,
        owner_phone=owner_phone,
        bot_token_encrypted=encrypt(bot_token),
        bot_id=info.id,
        bot_username=info.username,
        webhook_secret=generate_webhook_secret(),
        bot_status=BotStatus.PENDING,
        plan_id=plan.id if plan else None,
        billing_currency=plan_currency,
        ads_enabled=bool(plan and plan.platform_ads_enabled),
        language=language,
    )

    if as_demo:
        demo_days = (plan.demo_days if plan and plan.demo_available else None) or int(
            await settings_service.get_setting(session, "demo_days_default", 1)
        )
        tenant.status = TenantStatus.DEMO_ACTIVE
        tenant.demo_started_at = _now()
        tenant.demo_expires_at = _now() + timedelta(days=demo_days)
    else:
        tenant.status = TenantStatus.SUSPENDED  # awaiting first payment/activation

    session.add(tenant)
    await session.flush()

    # Owner admin record (linked to the constructor-bot Telegram user).
    session.add(
        TenantAdmin(
            tenant_id=tenant.id,
            telegram_id=owner_telegram_id,
            full_name=owner_full_name,
            phone=owner_phone,
            role="owner",
            is_active=True,
        )
    )
    # Default tenant settings.
    session.add(
        TenantSettings(
            tenant_id=tenant.id,
            business_name=business_name,
            language=language,
            default_currency=plan_currency,
            allowed_currencies=[plan_currency.value],
        )
    )
    await session.flush()

    await register_bot_webhook(session, tenant, bot_token=bot_token)

    # Referral hook — links any pending referral row to this tenant and bumps
    # state to `qualified` if a paid plan was attached at creation time.
    try:
        from app.services import referral_service
        await referral_service.on_tenant_created(session, tenant, plan)
    except Exception as exc:  # noqa: BLE001 — never crash tenant creation on referral bookkeeping
        log.warning("referral on_tenant_created hook failed for tenant %s: %s", tenant.id, exc)

    await audit_service.log_action(
        session,
        action="tenant.created",
        actor_type=ActorType.TENANT_ADMIN,
        actor_id=owner_telegram_id,
        tenant_id=tenant.id,
        entity_type="tenant",
        entity_id=tenant.id,
        new_values={"business_name": business_name, "bot_username": info.username, "demo": as_demo},
    )
    return tenant


async def register_bot_webhook(
    session: AsyncSession, tenant: Tenant, *, bot_token: str | None = None
) -> bool:
    """Register the Telegram webhook for a tenant bot.

    In polling mode (dev) we skip webhook registration; the polling runner picks
    the bot up by reading active tenants. Returns True if a webhook was set.
    """
    token = bot_token or get_bot_token(tenant)
    base = await _webhook_base(session)

    if settings.bot_run_mode == "polling" or not base:
        tenant.bot_status = BotStatus.ACTIVE  # polling runner will serve it
        await session.flush()
        return False

    url = f"{base}{tenant_webhook_path(tenant.id, tenant.webhook_secret)}"
    try:
        await telegram_service.set_webhook(token, url, secret_token=tenant.webhook_secret)
        tenant.bot_status = BotStatus.ACTIVE
        await session.flush()
        return True
    except telegram_service.TelegramError as exc:
        log.warning("webhook registration failed for tenant %s: %s", tenant.id, exc)
        tenant.bot_status = BotStatus.ERROR
        await session.flush()
        return False


async def change_plan(session: AsyncSession, tenant: Tenant, plan: Plan, *, actor_id: str | None = None) -> Tenant:
    old_plan_id = str(tenant.plan_id) if tenant.plan_id else None
    tenant.plan_id = plan.id
    # Ad-supported flag follows the plan. Upgrading off an ad plan disables ads.
    tenant.ads_enabled = bool(plan.platform_ads_enabled)
    await session.flush()
    await audit_service.log_action(
        session,
        action="tenant.plan_changed",
        actor_type=ActorType.PLATFORM_USER,
        actor_id=actor_id,
        tenant_id=tenant.id,
        entity_type="tenant",
        entity_id=tenant.id,
        old_values={"plan_id": old_plan_id},
        new_values={"plan_id": str(plan.id), "ads_enabled": tenant.ads_enabled},
    )
    return tenant


async def set_status(
    session: AsyncSession,
    tenant: Tenant,
    status: TenantStatus,
    *,
    actor_type: ActorType = ActorType.PLATFORM_USER,
    actor_id: str | None = None,
    reason: str | None = None,
) -> Tenant:
    old = tenant.status
    tenant.status = status
    if status == TenantStatus.SUSPENDED:
        tenant.suspended_at = _now()
    if status == TenantStatus.DELETED:
        tenant.deleted_at = _now()
        tenant.bot_status = BotStatus.DISABLED
    await session.flush()
    # Referral hook — reject any open referral if tenant goes inactive.
    try:
        from app.services import referral_service
        await referral_service.on_tenant_status_change(session, tenant)
    except Exception as exc:  # noqa: BLE001
        log.warning("referral on_tenant_status_change hook failed for tenant %s: %s", tenant.id, exc)
    await audit_service.log_action(
        session,
        action="tenant.status_changed",
        actor_type=actor_type,
        actor_id=actor_id,
        tenant_id=tenant.id,
        entity_type="tenant",
        entity_id=tenant.id,
        old_values={"status": str(old)},
        new_values={"status": str(status), "reason": reason},
    )

    # Notify the tenant owner/admins about the status change (constructor bot).
    if old != status:
        await _notify_status_change(session, tenant, status, reason)
    return tenant


_STATUS_MSG = {
    TenantStatus.ACTIVE: "🟢 Botingiz faollashtirildi. Endi normal ishlaydi.",
    TenantStatus.SUSPENDED: "🟠 Botingiz vaqtincha to'xtatildi. Iltimos, obunani to'lang.",
    TenantStatus.BLOCKED: "🔴 Botingiz bloklandi. Yordam uchun murojaat qiling.",
    TenantStatus.UNLIMITED: "🟣 Botingiz cheksiz rejimga o'tkazildi.",
    TenantStatus.DELETED: "⚫️ Botingiz o'chirildi.",
}


async def _notify_status_change(session: AsyncSession, tenant: Tenant, status: TenantStatus, reason: str | None) -> None:
    from app.services import notification_service

    body = _STATUS_MSG.get(status, f"Status: {status}")
    if reason:
        body += f"\nSabab: {reason}"
    # Owner (registered through the constructor bot).
    if tenant.owner_telegram_id:
        await notification_service.enqueue(
            session, telegram_id=tenant.owner_telegram_id, bot_scope="constructor",
            tenant_id=tenant.id, title="Bot status", body=body)
    # Other tenant admins reachable via the tenant bot.
    admins = await session.execute(
        select(TenantAdmin).where(
            TenantAdmin.tenant_id == tenant.id,
            TenantAdmin.telegram_id.is_not(None),
            TenantAdmin.is_active.is_(True),
        )
    )
    for a in admins.scalars():
        if a.telegram_id and a.telegram_id != tenant.owner_telegram_id and status != TenantStatus.DELETED:
            await notification_service.enqueue(
                session, telegram_id=a.telegram_id, bot_scope="tenant",
                tenant_id=tenant.id, title="Bot status", body=body)


async def get_tenant(session: AsyncSession, tenant_id: uuid.UUID) -> Tenant:
    tenant = await session.get(Tenant, tenant_id)
    if not tenant or tenant.status == TenantStatus.DELETED:
        raise NotFoundError("tenant not found")
    return tenant


async def get_tenant_by_bot_id(session: AsyncSession, bot_id: int) -> Tenant | None:
    return await session.scalar(select(Tenant).where(Tenant.bot_id == bot_id))


def is_operational(tenant: Tenant) -> bool:
    """Whether the tenant bot should serve normal operations."""
    return tenant.status in (
        TenantStatus.ACTIVE,
        TenantStatus.DEMO_ACTIVE,
        TenantStatus.UNLIMITED,
    )
