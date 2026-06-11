"""Telegram-based authentication."""
from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.ratelimit import login_limit, signup_limit
from app.core.security import current_user, issue_token
from app.core.telegram_auth import (
    TelegramLoginPayload,
    WebAppInitData,
    verify_init_data,
    verify_login,
    verify_oauth_result,
)
from app.core.validators import UzPhoneOpt
from app.db import get_db
from app.models import TenantSettings, TenantUser, User
from app.schemas.auth import LoginResponse, MeResponse, MeTenant

router = APIRouter(prefix="/auth", tags=["auth"])


async def _upsert_user(
    db: AsyncSession,
    *,
    telegram_id: int,
    username: str | None,
    first_name: str | None,
    last_name: str | None,
    photo_url: str | None,
    language_code: str | None = None,
) -> User:
    user = (await db.execute(select(User).where(User.telegram_id == telegram_id))).scalar_one_or_none()
    if user is None:
        user = User(
            telegram_id=telegram_id,
            telegram_username=username,
            first_name=first_name,
            last_name=last_name,
            photo_url=photo_url,
            locale=("ru" if (language_code or "").startswith("ru") else "uz"),
        )
        db.add(user)
    else:
        if username:    user.telegram_username = username
        if first_name:  user.first_name = first_name
        if last_name:   user.last_name = last_name
        if photo_url:   user.photo_url = photo_url
    user.last_seen_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/telegram", response_model=LoginResponse, dependencies=[login_limit()])
async def telegram_login(
    payload: TelegramLoginPayload,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> LoginResponse:
    """Login Widget (browser) — verifies the legacy HMAC scheme."""
    if not verify_login(payload, bot_token=settings.telegram_bot_token):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "telegram_hmac_failed")

    user = await _upsert_user(
        db,
        telegram_id=payload.id, username=payload.username,
        first_name=payload.first_name, last_name=payload.last_name,
        photo_url=payload.photo_url,
    )
    token = issue_token(user_id=str(user.id))
    # (#P1-A) Set HttpOnly cookie for browser clients
    from app.core.security import set_session_cookie
    set_session_cookie(response, token)
    return LoginResponse(token=token)


class WebAppLoginRequest(BaseModel):
    init_data: str


class OAuthCallbackRequest(BaseModel):
    """`tgAuthResult` payload decoded by the frontend callback page."""
    id: int
    auth_date: int
    hash: str = Field(min_length=32, max_length=2048)   # JWTs are long
    first_name: str | None = None
    last_name: str | None = None
    username: str | None = None
    photo_url: str | None = None
    language_code: str | None = None
    phone_number: str | None = None


def _looks_like_jwt(s: str) -> bool:
    return s.count(".") == 2 and len(s) > 60


@router.post("/telegram/oauth", response_model=LoginResponse, dependencies=[login_limit()])
async def telegram_oauth(
    payload: OAuthCallbackRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> LoginResponse:
    """OAuth 2.0 / Login Widget flow.

    Accepts three shapes:
      • Legacy Login Widget — {id, first_name, ..., hash}; verify HMAC of bot_token
      • OAuth widget JSON   — same shape; HMAC of client_secret as fallback
      • OIDC id_token       — `hash` holds the JWT; verify HS256 with client_secret
    """
    data = payload.model_dump(exclude_none=True)
    raw_hash = payload.hash

    verified = False
    if _looks_like_jwt(raw_hash):
        from jose import JWTError
        from jose import jwt as jose_jwt
        client_secret = settings.telegram_login_client_secret
        if not client_secret:
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "client_secret_unset")
        try:
            # Telegram OIDC tokens are signed HS256 with the client_secret as the key.
            claims = jose_jwt.decode(
                raw_hash, client_secret, algorithms=["HS256"],
                audience=settings.telegram_login_client_id,
                options={"verify_aud": True, "verify_iss": False},
            )
        except JWTError as e:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"telegram_oidc_invalid: {e}") from e
        # Trust the claims — overwrite local fields with the canonical values.
        payload.id = int(claims.get("sub", payload.id))
        payload.first_name = claims.get("given_name") or claims.get("name") or payload.first_name
        payload.last_name  = claims.get("family_name") or payload.last_name
        payload.username   = claims.get("preferred_username") or payload.username
        payload.photo_url  = claims.get("picture") or payload.photo_url
        payload.phone_number = claims.get("phone_number") or payload.phone_number
        verified = True
    else:
        verified = verify_oauth_result(
            data,
            bot_token=settings.telegram_bot_token,
            client_secret=settings.telegram_login_client_secret,
        )

    if not verified:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "telegram_oauth_hmac_failed")

    user = await _upsert_user(
        db,
        telegram_id=payload.id, username=payload.username,
        first_name=payload.first_name, last_name=payload.last_name,
        photo_url=payload.photo_url, language_code=payload.language_code,
    )
    return LoginResponse(token=issue_token(user_id=str(user.id)))


class SignupRequest(OAuthCallbackRequest):
    """Self-service signup — an OAuth callback payload plus the business name.

    Verifies the Telegram identity exactly like ``/auth/oauth``, then provisions
    a 14-day trial tenant with the caller as owner. Idempotent: if the user
    already owns a tenant, no new tenant is created.
    """
    business_name: str = Field(min_length=2, max_length=120)
    locale: str = Field(default="uz", pattern="^(uz|ru)$")


class SignupResponse(LoginResponse):
    tenant_slug: str
    created: bool


@router.post("/signup", response_model=SignupResponse, status_code=status.HTTP_201_CREATED, dependencies=[signup_limit()])
async def signup(
    payload: SignupRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> SignupResponse:
    """Telegram OAuth → user → 14-day trial tenant (owner = caller)."""
    data = payload.model_dump(exclude_none=True, exclude={"business_name", "locale"})
    raw_hash = payload.hash

    verified = False
    if _looks_like_jwt(raw_hash):
        from jose import JWTError
        from jose import jwt as jose_jwt
        client_secret = settings.telegram_login_client_secret
        if not client_secret:
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "client_secret_unset")
        try:
            claims = jose_jwt.decode(
                raw_hash, client_secret, algorithms=["HS256"],
                audience=settings.telegram_login_client_id,
                options={"verify_aud": True, "verify_iss": False},
            )
        except JWTError as e:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"telegram_oidc_invalid: {e}") from e
        payload.id = int(claims.get("sub", payload.id))
        payload.first_name = claims.get("given_name") or claims.get("name") or payload.first_name
        payload.last_name = claims.get("family_name") or payload.last_name
        payload.username = claims.get("preferred_username") or payload.username
        payload.photo_url = claims.get("picture") or payload.photo_url
        payload.phone_number = claims.get("phone_number") or payload.phone_number
        verified = True
    else:
        verified = verify_oauth_result(
            data,
            bot_token=settings.telegram_bot_token,
            client_secret=settings.telegram_login_client_secret,
        )

    if not verified:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "telegram_oauth_hmac_failed")

    user = await _upsert_user(
        db,
        telegram_id=payload.id, username=payload.username,
        first_name=payload.first_name, last_name=payload.last_name,
        photo_url=payload.photo_url, language_code=payload.language_code,
    )

    # Idempotent: reuse an existing owned tenant rather than provisioning a 2nd.
    from app.models.enums import TenantRole
    existing = (await db.execute(
        select(TenantUser).where(
            TenantUser.user_id == user.id,
            TenantUser.role == TenantRole.owner,
            TenantUser.is_active.is_(True),
        )
    )).scalars().first()
    if existing is not None:
        tenant = await existing.awaitable_attrs.tenant
        return SignupResponse(
            token=issue_token(user_id=str(user.id)),
            tenant_slug=tenant.slug, created=False,
        )

    from app.services.onboarding import provision_tenant_from_intent
    # (#209) A platform operator must not self-provision a customer tenant.
    if user.platform_role is not None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "platform_admin_cannot_create_tenant")
    tenant = await provision_tenant_from_intent(
        db, user=user,
        intent={
            "business_name": payload.business_name,
            "plan_code": "trial",
            "locale": payload.locale,
            "phone": payload.phone_number,
        },
    )
    return SignupResponse(
        token=issue_token(user_id=str(user.id)),
        tenant_slug=tenant.slug, created=True,
    )


class ProvisionTrialRequest(BaseModel):
    """Authenticated self-service: turn a logged-in user into a tenant owner.

    Paired with the browser OIDC login flow — the signup page captures the
    business name, sends the user through Telegram login, then calls this with
    a bearer token to provision the 14-day trial. Idempotent.
    """
    business_name: str = Field(min_length=2, max_length=120)
    owner_name: str | None = Field(default=None, max_length=120)
    phone: UzPhoneOpt = Field(default=None, max_length=32)
    # The plan the owner is interested in (stored for sales follow-up). The
    # trial itself is always a 14-day trial regardless.
    # Stored as the owner's interested plan (real catalog code from /plans/public).
    # Loose validation so a new/renamed plan never 422s the wizard.
    plan_code: str | None = Field(default=None, max_length=40)
    locale: str = Field(default="uz", pattern="^(uz|ru)$")
    # Onboarding wizard — segment + acquisition attribution.
    business_type: str | None = Field(default=None, max_length=48)
    business_type_other: str | None = Field(default=None, max_length=120)
    how_found: str | None = Field(default=None, max_length=48)
    how_found_other: str | None = Field(default=None, max_length=120)


class ProvisionTrialResponse(BaseModel):
    tenant_slug: str
    created: bool


@router.post("/provision-trial", response_model=ProvisionTrialResponse)
async def provision_trial(
    payload: ProvisionTrialRequest,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ProvisionTrialResponse:
    """Provision a 14-day trial tenant for the current user (owner = caller)."""
    from app.models.enums import TenantRole

    # Capture the owner's name/phone on their profile (don't overwrite existing).
    if payload.owner_name and not user.first_name:
        user.first_name = payload.owner_name.strip()
    if payload.phone and not user.phone:
        user.phone = payload.phone.strip()

    existing = (await db.execute(
        select(TenantUser).where(
            TenantUser.user_id == user.id,
            TenantUser.role == TenantRole.owner,
            TenantUser.is_active.is_(True),
        )
    )).scalars().first()
    if existing is not None:
        await db.commit()
        tenant = await existing.awaitable_attrs.tenant
        return ProvisionTrialResponse(tenant_slug=tenant.slug, created=False)

    from app.services.onboarding import provision_tenant_from_intent
    # (#209) A platform operator must not self-provision a customer tenant.
    if user.platform_role is not None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "platform_admin_cannot_create_tenant")
    tenant = await provision_tenant_from_intent(
        db, user=user,
        intent={
            "business_name": payload.business_name,
            "plan_code": "trial",
            "locale": payload.locale,
            "interested_plan": payload.plan_code,
            "contact_phone": payload.phone,
            "business_type": payload.business_type,
            "business_type_other": payload.business_type_other,
            "how_found": payload.how_found,
            "how_found_other": payload.how_found_other,
        },
    )
    await db.commit()
    return ProvisionTrialResponse(tenant_slug=tenant.slug, created=True)


# Upper bound on the per-tenant bot tokens checked per login. The fallback runs a
# decrypt + HMAC per token on an UNAUTHENTICATED (rate-limited, but fail-open if
# Redis is down) endpoint, so an attacker's garbage initData must not amplify into
# an unbounded full-table scan. Generous for launch scale; beyond it, switch to a
# tenant hint (start_param) → single-token lookup instead of iterating.
_MAX_TENANT_BOT_TOKEN_CHECKS = 500


async def _verify_webapp_initdata(db: AsyncSession, init_data: str) -> WebAppInitData | None:
    """Verify Mini-App initData against the platform bot token, then fall back to
    any configured per-tenant bot token (#59).

    A tenant's own @BotFather bot (tenant_settings.bot_token) opens the same WebApp
    but Telegram signs the initData HMAC with the TENANT's token. Checking only the
    platform token would 401 every tenant-bot user ('telegram_initdata_invalid' →
    the 'something went wrong' card). The fallback is reached only when the platform
    token doesn't match (a genuine tenant-bot login) and is bounded by
    ``_MAX_TENANT_BOT_TOKEN_CHECKS`` so a forged initData can't cause an unbounded
    crypto scan.
    """
    parsed = verify_init_data(init_data, bot_token=settings.telegram_bot_token)
    if parsed is not None:
        return parsed
    tokens = (await db.execute(
        select(TenantSettings.bot_token_ciphertext)
        .where(TenantSettings.bot_token_ciphertext.is_not(None))
        .limit(_MAX_TENANT_BOT_TOKEN_CHECKS)
    )).scalars().all()
    for token in tokens:
        if token and (parsed := verify_init_data(init_data, bot_token=token)) is not None:
            return parsed
    return None


@router.post("/telegram/webapp", response_model=LoginResponse, dependencies=[login_limit()])
async def telegram_webapp_login(
    body: WebAppLoginRequest,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> LoginResponse:
    """Mini-App initData — verifies the WebApp HMAC against the platform or the
    originating tenant's bot token (#59)."""
    parsed = await _verify_webapp_initdata(db, body.init_data)
    if parsed is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "telegram_initdata_invalid")

    u = parsed.user
    user = await _upsert_user(
        db,
        telegram_id=u.id, username=u.username,
        first_name=u.first_name, last_name=u.last_name,
        photo_url=u.photo_url, language_code=u.language_code,
    )
    token = issue_token(user_id=str(user.id))
    # (#P1-A) Set HttpOnly cookie for browser clients
    from app.core.security import set_session_cookie
    set_session_cookie(response, token)
    return LoginResponse(token=token)



@router.delete("/logout", status_code=status.HTTP_200_OK)
async def logout(
    user: Annotated[User, Depends(current_user)],
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, str]:
    """(#734) Logout — revoke all outstanding tokens and clear the session cookie.
    
    Returns 200 + clears the muddato.session cookie so the browser doesn't resend it.
    The revocation epoch persists — old tokens remain invalid until re-auth.
    """
    # Revoke all outstanding tokens by bumping the revocation epoch
    user.tokens_valid_from = datetime.now(UTC)
    await db.commit()
    
    # Clear the session cookie (value='', max_age=0 tells the browser to delete it)
    from app.core.security import SESSION_COOKIE_NAME
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        domain=None,
    )
    
    return {"message": "logged out"}

@router.get("/debug", tags=["auth"])
async def auth_debug(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Inspect what the bearer token decodes to — for diagnosing 401 storms.

    (#131) Disabled in production: it's unauthenticated and echoes decoded JWT
    claims + user PII (telegram_id, platform_role, token prefix), a recon/info-leak
    surface. Available only in local/staging.
    """
    if settings.is_production:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    from app.core.security import decode_token
    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        return {"ok": False, "error": "no_bearer", "header": auth[:40]}
    token = auth.split(" ", 1)[1]
    try:
        payload = decode_token(token)
    except HTTPException as e:
        return {"ok": False, "error": "decode_failed", "detail": e.detail, "token_prefix": token[:20]}
    user_id = payload.get("sub")
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    return {
        "ok": True,
        "token_claims": payload,
        "user_id_from_token": user_id,
        "user_found": user is not None,
        "user_is_active": user.is_active if user else None,
        "telegram_id": user.telegram_id if user else None,
        "platform_role": user.platform_role.value if user and user.platform_role else None,
        "tenants_count": len(list(await user.awaitable_attrs.memberships)) if user else 0,
    }


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
async def logout_all(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """(#123) Revoke every outstanding session token for the caller, including this
    one — bumps the user's revocation epoch so all tokens with an earlier ``iat`` are
    rejected. The client must re-authenticate."""
    user.tokens_valid_from = datetime.now(UTC)
    await db.commit()


@router.get("/me", response_model=MeResponse, response_model_by_alias=True)
async def me(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> MeResponse:
    rows = (
        await db.execute(
            select(TenantUser).where(TenantUser.user_id == user.id, TenantUser.is_active.is_(True))
        )
    ).scalars().all()

    tenants: list[MeTenant] = []
    for membership in rows:
        tenant = await membership.awaitable_attrs.tenant
        if tenant is None:
            continue
        tenants.append(
            MeTenant(
                id=tenant.id, slug=tenant.slug, name=tenant.name,
                role=membership.role.value, status=tenant.status.value, plan_code=tenant.plan_code,
                trial_ends_at=tenant.trial_ends_at.isoformat() if tenant.trial_ends_at else None,
            )
        )

    return MeResponse(
        id=user.id,
        telegram_id=user.telegram_id,
        telegram_username=user.telegram_username,
        first_name=user.first_name,
        last_name=user.last_name,
        photo_url=user.photo_url,
        phone=user.phone,
        email=user.email,
        birthdate=user.birthdate.isoformat() if user.birthdate else None,
        gender=user.gender,
        locale=user.locale,
        platform_role=user.platform_role.value if user.platform_role else None,
        tenants=tenants,
    )


class ProfileUpdateIn(BaseModel):
    first_name: str | None = Field(default=None, max_length=64)
    last_name: str | None = Field(default=None, max_length=64)
    phone: UzPhoneOpt = Field(default=None, max_length=32)
    email: str | None = Field(default=None, max_length=255)
    birthdate: str | None = None  # ISO date "YYYY-MM-DD" or "" to clear
    gender: str | None = None     # "male" | "female" | "" to clear
    locale: str | None = Field(default=None, max_length=8)


@router.patch("/me", response_model=MeResponse, response_model_by_alias=True)
async def update_me(
    body: ProfileUpdateIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> MeResponse:
    """Self-service profile update — the signed-in user edits their own fields."""
    data = body.model_dump(exclude_unset=True)

    if "first_name" in data:
        user.first_name = (data["first_name"] or "").strip() or None
    if "last_name" in data:
        user.last_name = (data["last_name"] or "").strip() or None
    if "phone" in data:
        user.phone = (data["phone"] or "").strip() or None
    if "email" in data:
        user.email = (data["email"] or "").strip() or None
    if "locale" in data and data["locale"] in {"uz", "ru"}:
        user.locale = data["locale"]
    if "gender" in data:
        g = (data["gender"] or "").strip().lower()
        if g in {"male", "female"}:
            user.gender = g
        elif g == "":
            user.gender = None
        else:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_gender")
    if "birthdate" in data:
        raw = (data["birthdate"] or "").strip()
        if raw == "":
            user.birthdate = None
        else:
            try:
                user.birthdate = date.fromisoformat(raw)
            except ValueError:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid_birthdate") from None

    await db.flush()
    await db.commit()
    return await me(user=user, db=db)
