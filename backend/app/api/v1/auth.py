"""Authentication: hybrid Telegram-initData + email/password (super-admin).

- Mini App surfaces POST /auth/telegram with the WebApp initData. The bot that
  launched the app determines which token validates the signature:
    * bot_scope=constructor -> CONSTRUCTOR_BOT_TOKEN (super-admin / business owner)
    * bot_scope=tenant      -> that tenant's bot token (tenant-admin / client)
- Super-admin web also supports POST /auth/login (email+password).
"""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.enums import PlatformRole, TenantStatus
from app.core.security import (
    InitDataError,
    create_access_token,
    create_refresh_token,
    decode_token,
    validate_init_data,
    verify_password,
)
from app.api.deps import bearer, db_session
from app.models.platform import PlatformUser, Tenant
from app.models.tenant import Client, TenantAdmin
from app.schemas.auth import (
    LoginIn,
    Membership,
    PrincipalOut,
    RefreshIn,
    TelegramAuthIn,
    TokenOut,
)
from app.services.tenant_service import get_bot_token

router = APIRouter(prefix="/auth", tags=["auth"])


def _build_tokens(*, ptype: str, role: str | None, telegram_id: int | None, user_id: str | None,
                  tenant_id: uuid.UUID | None, name: str | None) -> tuple[str, str, PrincipalOut]:
    claims = {
        "ptype": ptype,
        "role": role,
        "tg": telegram_id,
        "uid": user_id,
        "tid": str(tenant_id) if tenant_id else None,
        "name": name,
    }
    subject = user_id or (str(telegram_id) if telegram_id else "anon")
    access = create_access_token(subject, claims)
    refresh = create_refresh_token(subject, {**claims, "type_hint": "refresh"})
    principal = PrincipalOut(
        type=ptype, role=role, telegram_id=telegram_id, user_id=user_id,
        tenant_id=tenant_id, name=name,
    )
    return access, refresh, principal


async def _owner_memberships(session: AsyncSession, telegram_id: int) -> list[Membership]:
    rows = await session.execute(
        select(Tenant).where(
            Tenant.owner_telegram_id == telegram_id,
            Tenant.status != TenantStatus.DELETED,
        )
    )
    out = []
    for t in rows.scalars():
        out.append(Membership(tenant_id=t.id, business_name=t.business_name, role="owner", status=str(t.status)))
    return out


@router.post("/telegram", response_model=TokenOut)
async def telegram_auth(body: TelegramAuthIn, session: AsyncSession = Depends(db_session)) -> TokenOut:
    if body.bot_scope == "tenant":
        if not body.tenant_id:
            raise HTTPException(status_code=400, detail="tenant_id required for tenant scope")
        tenant = await session.get(Tenant, body.tenant_id)
        if not tenant or tenant.status == TenantStatus.DELETED:
            raise HTTPException(status_code=404, detail="tenant not found")
        token = get_bot_token(tenant)
        try:
            fields = validate_init_data(body.init_data, token)
        except InitDataError as exc:
            raise HTTPException(status_code=401, detail=f"invalid initData: {exc}")
        user = json.loads(fields.get("user", "{}"))
        tg = int(user.get("id"))
        name = " ".join(filter(None, [user.get("first_name"), user.get("last_name")]))

        admin = await session.scalar(
            select(TenantAdmin).where(
                TenantAdmin.tenant_id == tenant.id,
                TenantAdmin.telegram_id == tg,
                TenantAdmin.is_active.is_(True),
            )
        )
        if admin:
            a, r, p = _build_tokens(ptype="tenant_admin", role=str(admin.role), telegram_id=tg,
                                    user_id=str(admin.id), tenant_id=tenant.id, name=admin.full_name or name)
            return TokenOut(access_token=a, refresh_token=r, principal=p)

        client = await session.scalar(
            select(Client).where(Client.tenant_id == tenant.id, Client.telegram_id == tg)
        )
        if client:
            a, r, p = _build_tokens(ptype="client", role="client", telegram_id=tg,
                                    user_id=str(client.id), tenant_id=tenant.id, name=client.full_name)
            return TokenOut(access_token=a, refresh_token=r, principal=p)

        raise HTTPException(status_code=403, detail="not linked to this tenant")

    # --- constructor scope ---
    if not settings.constructor_bot_token:
        raise HTTPException(status_code=503, detail="constructor bot not configured")
    try:
        fields = validate_init_data(body.init_data, settings.constructor_bot_token)
    except InitDataError as exc:
        raise HTTPException(status_code=401, detail=f"invalid initData: {exc}")
    user = json.loads(fields.get("user", "{}"))
    tg = int(user.get("id"))
    name = " ".join(filter(None, [user.get("first_name"), user.get("last_name")]))

    # Platform user?
    pu = await session.scalar(select(PlatformUser).where(PlatformUser.telegram_id == tg, PlatformUser.is_active.is_(True)))
    if pu or tg in settings.owner_telegram_ids:
        role = PlatformRole.OWNER.value if (tg in settings.owner_telegram_ids or (pu and pu.role == PlatformRole.OWNER)) else (pu.role if pu else PlatformRole.ADMIN.value)
        a, r, p = _build_tokens(ptype="platform", role=str(role), telegram_id=tg,
                                user_id=str(pu.id) if pu else None, tenant_id=None, name=(pu.full_name if pu else name))
        return TokenOut(access_token=a, refresh_token=r, principal=p)

    # Business owner managing their subscription/bots.
    memberships = await _owner_memberships(session, tg)
    first_tenant = memberships[0].tenant_id if memberships else None
    a, r, p = _build_tokens(ptype="tenant_admin", role="owner", telegram_id=tg, user_id=None,
                            tenant_id=first_tenant, name=name)
    return TokenOut(access_token=a, refresh_token=r, principal=p, memberships=memberships)


class TelegramWebLoginIn(BaseModel):
    """Payload from Telegram Login Widget — exactly the fields the JS widget
    sends to its callback. We require the hash + auth_date and verify the
    HMAC-SHA256 against the constructor bot token."""
    id: int
    first_name: str | None = None
    last_name: str | None = None
    username: str | None = None
    photo_url: str | None = None
    auth_date: int
    hash: str


def _telegram_signature_matches(data: dict, secret_source: str) -> bool:
    """Check the Telegram-login hash against one specific signing secret.

    Per https://core.telegram.org/widgets/login#checking-authorization:
      secret_key        = SHA256(secret_source)
      data_check_string = "\\n".join(sorted("key=value" for k,v in data if k != "hash"))
      hash_expected     = HMAC-SHA256(data_check_string, secret_key).hex()
    """
    import hashlib, hmac as _hmac
    received_hash = data.get("hash") or ""
    pairs = [f"{k}={v}" for k, v in data.items() if k != "hash" and v is not None and v != ""]
    pairs.sort()
    data_check_string = "\n".join(pairs)
    secret = hashlib.sha256(secret_source.encode()).digest()
    expected = _hmac.new(secret, data_check_string.encode(), hashlib.sha256).hexdigest()
    return _hmac.compare_digest(received_hash, expected)


def _verify_telegram_login(data: dict, bot_token: str) -> bool:
    """Verify Telegram-login HMAC against either signing secret.

    Telegram rolled out a new OAuth flow that uses BotFather's new
    `client_secret` instead of the raw bot token. The widget script is
    `oauth.telegram.org/js/telegram-login.js?5` (vs the legacy
    `telegram.org/js/telegram-widget.js`). Payload format is identical, only
    the HMAC secret changes.

    We accept either signature so the swap doesn't lock anyone out:
      1) Try the new client_secret (TELEGRAM_OAUTH_CLIENT_SECRET env var).
      2) Fall back to the legacy bot_token.
    """
    # 1) New OAuth client_secret path.
    client_secret = getattr(settings, "telegram_oauth_client_secret", "") or ""
    if client_secret and _telegram_signature_matches(data, client_secret):
        return True
    # 2) Legacy bot-token path (kept for safety during the transition).
    if bot_token and _telegram_signature_matches(data, bot_token):
        return True
    return False


@router.post("/telegram-web", response_model=TokenOut)
async def telegram_web_login(body: TelegramWebLoginIn, session: AsyncSession = Depends(db_session)) -> TokenOut:
    """Telegram Login Widget callback — for the muddato.uz landing page.

    Security:
      - HMAC over all fields except `hash`, keyed by SHA256(bot_token).
      - auth_date must be within 5 minutes (replay protection).
      - User must already exist as a PlatformUser, TenantAdmin, or
        platform-owner telegram_id. We do NOT auto-create accounts —
        unknown telegram_ids get 403. Tenant-admin lookup uses the most
        recent ACTIVE TenantAdmin row for the telegram_id.
    """
    if not settings.constructor_bot_token:
        raise HTTPException(status_code=503, detail="constructor bot not configured")

    # Drop None / empty fields before signing — Telegram does the same.
    payload = body.model_dump(exclude_none=True)
    if not _verify_telegram_login(payload, settings.constructor_bot_token):
        raise HTTPException(status_code=401, detail="invalid Telegram signature")

    # Replay-protection: reject if auth_date too old (5-min window).
    now = int(datetime.now(tz=timezone.utc).timestamp())
    if abs(now - body.auth_date) > 300:
        raise HTTPException(status_code=401, detail="auth_date too old")

    tg = int(body.id)
    name = " ".join(filter(None, [body.first_name, body.last_name])) or body.username or ""

    # Platform user / owner first (highest privilege).
    pu = await session.scalar(
        select(PlatformUser).where(PlatformUser.telegram_id == tg, PlatformUser.is_active.is_(True))
    )
    if pu or tg in settings.owner_telegram_ids:
        role = PlatformRole.OWNER.value if (tg in settings.owner_telegram_ids or (pu and pu.role == PlatformRole.OWNER)) else (pu.role if pu else PlatformRole.ADMIN.value)
        a, r, p = _build_tokens(
            ptype="platform", role=str(role), telegram_id=tg,
            user_id=str(pu.id) if pu else None, tenant_id=None,
            name=(pu.full_name if pu else name),
        )
        return TokenOut(access_token=a, refresh_token=r, principal=p)

    # Tenant owner with memberships?
    memberships = await _owner_memberships(session, tg)
    if memberships:
        a, r, p = _build_tokens(
            ptype="tenant_admin", role="owner", telegram_id=tg, user_id=None,
            tenant_id=memberships[0].tenant_id, name=name,
        )
        return TokenOut(access_token=a, refresh_token=r, principal=p, memberships=memberships)

    # Tenant admin? (linked via TenantAdmin.telegram_id, most recent ACTIVE)
    admin = await session.scalar(
        select(TenantAdmin).where(
            TenantAdmin.telegram_id == tg, TenantAdmin.is_active.is_(True),
        ).order_by(TenantAdmin.created_at.desc())
    )
    if admin:
        a, r, p = _build_tokens(
            ptype="tenant_admin", role=str(admin.role), telegram_id=tg,
            user_id=str(admin.id), tenant_id=admin.tenant_id,
            name=admin.full_name or name,
        )
        return TokenOut(access_token=a, refresh_token=r, principal=p)

    # Unknown user — never auto-create here.
    raise HTTPException(
        status_code=403,
        detail="No MuddatoBot account linked to this Telegram. Open @MuddatoBot to create one.",
    )


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn, session: AsyncSession = Depends(db_session)) -> TokenOut:
    user = await session.scalar(select(PlatformUser).where(PlatformUser.email == body.email.lower().strip()))
    if not user or not user.password_hash or not verify_password(body.password, user.password_hash) or not user.is_active:
        raise HTTPException(status_code=401, detail="invalid credentials")
    a, r, p = _build_tokens(ptype="platform", role=str(user.role), telegram_id=user.telegram_id,
                            user_id=str(user.id), tenant_id=None, name=user.full_name)
    return TokenOut(access_token=a, refresh_token=r, principal=p)


@router.post("/refresh", response_model=TokenOut)
async def refresh(body: RefreshIn, session: AsyncSession = Depends(db_session)) -> TokenOut:
    import jwt as _jwt
    try:
        data = decode_token(body.refresh_token)
    except _jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="invalid refresh token")
    if data.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="not a refresh token")
    tid = data.get("tid")
    a, r, p = _build_tokens(
        ptype=data.get("ptype", ""), role=data.get("role"), telegram_id=data.get("tg"),
        user_id=data.get("uid"), tenant_id=uuid.UUID(tid) if tid else None, name=data.get("name"),
    )
    return TokenOut(access_token=a, refresh_token=r, principal=p)


class SwitchTenantIn(BaseModel):
    tenant_id: uuid.UUID


@router.post("/switch-tenant", response_model=TokenOut)
async def switch_tenant(body: SwitchTenantIn, session: AsyncSession = Depends(db_session),
                        creds=Depends(bearer)) -> TokenOut:
    """Business owner mints a token scoped to one of their tenants."""
    try:
        data = decode_token(creds.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="invalid token")
    tg = data.get("tg")
    if not tg:
        raise HTTPException(status_code=401, detail="invalid token")
    tenant = await session.get(Tenant, body.tenant_id)
    if not tenant or tenant.owner_telegram_id != tg:
        raise HTTPException(status_code=403, detail="not your tenant")
    a, r, p = _build_tokens(ptype="tenant_admin", role="owner", telegram_id=tg, user_id=None,
                            tenant_id=tenant.id, name=data.get("name"))
    return TokenOut(access_token=a, refresh_token=r, principal=p)


class ProfileUpdateIn(BaseModel):
    full_name: str


@router.patch("/me", response_model=TokenOut)
async def update_me(body: ProfileUpdateIn, session: AsyncSession = Depends(db_session),
                    creds=Depends(bearer)) -> TokenOut:
    """Edit own display name. Returns a fresh token carrying the new name."""
    try:
        data = decode_token(creds.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="invalid token")
    name = body.full_name.strip()
    ptype, uid = data.get("ptype"), data.get("uid")
    if ptype == "platform" and uid:
        u = await session.get(PlatformUser, uuid.UUID(uid))
        if u:
            u.full_name = name
    elif ptype == "tenant_admin" and uid:
        admin = await session.get(TenantAdmin, uuid.UUID(uid))
        if admin:
            admin.full_name = name
    tid = data.get("tid")
    a, r, p = _build_tokens(ptype=ptype or "", role=data.get("role"), telegram_id=data.get("tg"),
                            user_id=uid, tenant_id=uuid.UUID(tid) if tid else None, name=name)
    return TokenOut(access_token=a, refresh_token=r, principal=p)


class LanguageIn(BaseModel):
    language: str  # "uz" | "ru"


@router.post("/me/language")
async def set_my_language(body: LanguageIn, creds=Depends(bearer)) -> dict:
    """Persist the user's language preference.

    Stored in bot_user_prefs (telegram_id → language) so the constructor
    bot uses the same language as the web Mini App. Token is required so
    we can read the user's telegram_id without trusting the request body.
    """
    from app.services import bot_prefs_service

    try:
        data = decode_token(creds.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="invalid token")
    tg = data.get("tg")
    if not tg:
        raise HTTPException(status_code=401, detail="invalid token")
    saved = await bot_prefs_service.set_language(int(tg), body.language)
    return {"language": saved}


if settings.app_env != "production":
    class DevAuthIn(BaseModel):
        telegram_id: int = 1
        scope: str = "platform"            # platform | tenant_admin | client
        tenant_id: uuid.UUID | None = None
        role: str = "owner"
        name: str = "Dev User"

    @router.post("/dev", response_model=TokenOut)
    async def dev_auth(body: DevAuthIn) -> TokenOut:
        """DEV ONLY: mint a token without Telegram. Disabled in production."""
        ptype = "platform" if body.scope == "platform" else body.scope
        a, r, p = _build_tokens(ptype=ptype, role=body.role, telegram_id=body.telegram_id,
                                user_id=None, tenant_id=body.tenant_id, name=body.name)
        return TokenOut(access_token=a, refresh_token=r, principal=p)
