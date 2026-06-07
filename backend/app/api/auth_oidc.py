"""Telegram OIDC (OpenID Connect) login flow.

This is the **modern** auth path. The legacy iframe widget at
``oauth.telegram.org/auth?bot_id=…&embed=1`` shows a "deprecated" notice when
the bot's domain isn't registered with @BotFather — and even when it is, the
embed UX is awkward and Telegram is actively migrating users to OIDC.

OIDC requires the operator to register **Allowed URLs** in @BotFather:
  - Origin:       https://muddato.uz
  - Redirect URI: https://muddato.uz/auth/callback

Then Web Login → BotFather hands over a ``client_id`` + ``client_secret``
which we use here.

Flow:

  1. Browser: POST /auth/telegram/start          → { authorize_url, state }
                ↓ frontend `window.location.href = authorize_url`
  2. Telegram oauth.telegram.org/auth?…         → user authorizes
  3. Telegram → redirect_uri?code=…&state=…
  4. Browser: POST /auth/telegram/callback {code, state}
                → backend exchanges code at oauth.telegram.org/token
                → decodes id_token (HS256 with client_secret)
                → upserts User, mints our JWT
                → returns { token }
  5. Browser: stores JWT, navigates to /app

Spec references:
  - https://core.telegram.org/widgets/login
  - https://core.telegram.org/bots/telegram-login
"""
from __future__ import annotations

import base64
import hashlib
import logging
import secrets
from typing import Annotated
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from jose import JWTError
from jose import jwt as jose_jwt
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import _upsert_user
from app.config import settings
from app.core.redis import get_redis
from app.core.security import issue_token
from app.db import get_db
from app.schemas.auth import LoginResponse

log = logging.getLogger("muddato.auth.oidc")
router = APIRouter(prefix="/auth", tags=["auth"])

AUTHORIZE_URL = "https://oauth.telegram.org/auth"
TOKEN_URL     = "https://oauth.telegram.org/token"
SCOPES        = "openid"
STATE_TTL_SECONDS = 600  # 10 min — plenty for the user to authorize

INT64_MAX = 2**63 - 1  # users.telegram_id is BIGINT — values above this overflow


def _telegram_id_from_claims(claims: dict) -> int:
    """Resolve the genuine Telegram user id from id_token claims.

    A real Telegram user id always fits in int64. Telegram's OIDC ``sub`` is
    sometimes an *opaque, per-client* subject identifier that exceeds int64 —
    feeding it straight into the BIGINT ``telegram_id`` column raises a DB
    DataError (the original 500). So we scan the common claim names and accept
    the first value that is a valid positive int64; otherwise we fail with a
    clean 4xx and log the full claim set for diagnosis.
    """
    for key in ("sub", "id", "user_id", "telegram_id", "uid"):
        raw = claims.get(key)
        if raw is None:
            continue
        try:
            val = int(raw)
        except (TypeError, ValueError):
            continue
        if 0 < val <= INT64_MAX:
            return val
    log.error("oidc.telegram_id_unresolved claims=%r", claims)
    raise HTTPException(status.HTTP_400_BAD_REQUEST, "telegram_id_unresolved")


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _pkce_pair() -> tuple[str, str]:
    """Generate a PKCE verifier + S256 challenge."""
    verifier = _b64url(secrets.token_bytes(32))
    challenge = _b64url(hashlib.sha256(verifier.encode()).digest())
    return verifier, challenge


# ── Endpoints ────────────────────────────────────────────────────────────────

class StartResponse(BaseModel):
    authorize_url: str
    state: str


@router.post("/telegram/start", response_model=StartResponse, summary="OIDC: begin login")
async def telegram_start() -> StartResponse:
    """Mint a one-shot OIDC state + PKCE pair, stash verifier in Redis, return
    the Telegram authorize URL for the frontend to redirect to."""
    if not settings.telegram_login_client_id:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "client_id_unset")

    state = _b64url(secrets.token_bytes(24))
    nonce = _b64url(secrets.token_bytes(16))
    verifier, challenge = _pkce_pair()
    redirect_uri = f"{settings.frontend_url.rstrip('/')}/auth/callback"

    # Park the verifier server-side keyed by state. Telegram echoes back state
    # so we can recover the verifier without trusting the client.
    rds = get_redis()
    try:
        await rds.setex(
            f"oidc:state:{state}",
            STATE_TTL_SECONDS,
            f"{verifier}|{redirect_uri}|{nonce}",
        )
    except Exception as e:  # transient Upstash/Redis outage — fail clean, not 500
        log.warning("oidc.start_redis_unavailable err=%s", e)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "auth_store_unavailable") from e

    params = {
        "client_id":             settings.telegram_login_client_id,
        "redirect_uri":          redirect_uri,
        "response_type":         "code",
        "scope":                 SCOPES,
        "state":                 state,
        "nonce":                 nonce,
        "code_challenge":        challenge,
        "code_challenge_method": "S256",
    }
    return StartResponse(
        authorize_url=f"{AUTHORIZE_URL}?{urlencode(params)}",
        state=state,
    )


class CallbackRequest(BaseModel):
    code:  str
    state: str


@router.post("/telegram/callback", response_model=LoginResponse, summary="OIDC: finish login")
async def telegram_callback(
    payload: CallbackRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> LoginResponse:
    """Exchange ``code`` for an id_token at Telegram's token endpoint, verify
    the JWT signature with our client_secret, and mint our own session JWT."""
    if not (settings.telegram_login_client_id and settings.telegram_login_client_secret):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "oidc_credentials_unset")

    rds = get_redis()
    try:
        stashed = await rds.get(f"oidc:state:{payload.state}")
    except Exception as e:
        log.warning("oidc.callback_redis_unavailable err=%s", e)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "auth_store_unavailable") from e
    if not stashed:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "state_expired_or_unknown")
    await rds.delete(f"oidc:state:{payload.state}")  # one-shot

    verifier, redirect_uri, expected_nonce = stashed.split("|", 2)

    # Token exchange — Basic auth = base64(client_id:client_secret), per RFC 6749.
    basic = base64.b64encode(
        f"{settings.telegram_login_client_id}:{settings.telegram_login_client_secret}".encode()
    ).decode()
    form = {
        "grant_type":    "authorization_code",
        "code":          payload.code,
        "redirect_uri":  redirect_uri,
        "code_verifier": verifier,
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as http:
            r = await http.post(
                TOKEN_URL,
                data=form,
                headers={
                    "Authorization": f"Basic {basic}",
                    "Accept":        "application/json",
                },
            )
    except httpx.HTTPError as e:
        # (#147) Network failure reaching the IdP token endpoint → 502, not a 500.
        log.warning("oidc.token_exchange_unreachable err=%s", type(e).__name__)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "token_exchange_unreachable") from e
    if r.status_code >= 400:
        log.warning("oidc.token_exchange_failed status=%s body=%s", r.status_code, r.text[:500])
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            f"token_exchange_failed: {r.status_code} {r.text[:300]}",
        )
    try:
        tokens = r.json()
    except Exception as e:
        log.warning("oidc.token_response_not_json body=%s", r.text[:300])
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "token_response_not_json") from e
    if not isinstance(tokens, dict):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "token_response_unexpected")
    log.info("oidc.token_response keys=%s", list(tokens.keys()))

    id_token = tokens.get("id_token")
    if not id_token:
        # Fallback: Telegram's OIDC sometimes returns the user data INSIDE the
        # `access_token` as a JWT (or as a userinfo object directly in the body).
        # Try those paths before giving up.
        candidate = tokens.get("access_token")
        if candidate and isinstance(candidate, str) and candidate.count(".") == 2:
            id_token = candidate
            log.info("oidc.using_access_token_as_id_token")
        elif "user" in tokens or "id" in tokens or "sub" in tokens:
            # Userinfo-ish body — synthesize a fake claims dict and skip JWT verify.
            log.info("oidc.using_userinfo_body keys=%s", list(tokens.keys()))
            return await _login_from_userinfo(db, tokens, expected_nonce)
        else:
            # (#144) Log only the response KEYS — str(tokens) leaks access_token/id_token.
            log.warning("oidc.id_token_missing keys=%s", list(tokens.keys()))
            raise HTTPException(
                status.HTTP_401_UNAUTHORIZED,
                f"id_token_missing: telegram returned {list(tokens.keys())}",
            )

    # Verify + decode the id_token. Telegram signs id_tokens HS256 with the
    # client_secret as the HMAC key.
    try:
        claims = jose_jwt.decode(
            id_token,
            settings.telegram_login_client_secret,
            algorithms=["HS256"],
            audience=settings.telegram_login_client_id,
            options={"verify_aud": True, "verify_iss": False},
        )
    except JWTError as e:
        # FAIL CLOSED (#66). Never fall back to unverified claims — accepting a
        # JWT whose signature/audience we could not verify is a textbook auth
        # bypass: if the token-endpoint response is influenced (MITM, spoofed
        # endpoint, misconfig) an attacker forges identity. A legitimately
        # issued Telegram id_token (HS256 over client_secret) verifies here;
        # anything else is rejected outright.
        log.warning("oidc.id_token_verify_failed err=%s", type(e).__name__)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "id_token_invalid") from e

    # Reject (don't just log) a present-but-wrong nonce — it means this id_token
    # was not minted for this browser session (replay/confusion). A *missing*
    # nonce is still tolerated (some Telegram installs drop it; code+state+PKCE
    # already bind the session), but a *mismatched* one is rejected.
    if claims.get("nonce") and claims["nonce"] != expected_nonce:
        log.warning("oidc.nonce_mismatch — rejecting")
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "nonce_mismatch")

    log.info("oidc.claims keys=%s", list(claims.keys()))
    tg_id = _telegram_id_from_claims(claims)

    user = await _upsert_user(
        db,
        telegram_id=tg_id,
        username=claims.get("preferred_username"),
        first_name=claims.get("given_name") or claims.get("name"),
        last_name=claims.get("family_name"),
        photo_url=claims.get("picture"),
        language_code=claims.get("locale"),
    )
    return LoginResponse(token=issue_token(user_id=str(user.id)))


async def _login_from_userinfo(
    db: AsyncSession, body: dict, expected_nonce: str,
) -> LoginResponse:
    """Token endpoint returned a userinfo-shaped JSON instead of an id_token."""
    maybe_user = body.get("user")
    u = maybe_user if isinstance(maybe_user, dict) else body
    log.info("oidc.userinfo keys=%s id=%r sub=%r", list(u.keys()), u.get("id"), u.get("sub"))
    tg_id = _telegram_id_from_claims(u)
    user = await _upsert_user(
        db,
        telegram_id=tg_id,
        username=u.get("username") or u.get("preferred_username"),
        first_name=u.get("first_name") or u.get("given_name") or u.get("name"),
        last_name=u.get("last_name") or u.get("family_name"),
        photo_url=u.get("photo_url") or u.get("picture"),
        language_code=u.get("language_code") or u.get("locale"),
    )
    return LoginResponse(token=issue_token(user_id=str(user.id)))
