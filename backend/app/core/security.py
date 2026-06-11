"""JWT session tokens — short-lived bearer issued after Telegram login.

(#P1-A) Tokens are now issued in both:
1. HttpOnly cookie (muddato.session) for browser clients — XSS-proof
2. Response body (LoginResponse.token) for non-browser clients (SDKs, CLIs)

Extraction is cookie-first: browser sends cookie automatically; SDKs use bearer token.
"""
from __future__ import annotations

import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from fastapi import Cookie, Depends, HTTPException, Response, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.models import User

ALGORITHM = "HS256"
# (#734) Reduce TTL from 14 days to 1 day — security best practice.
# Sessions auto-renew on activity; users re-auth every 24h if idle.
TOKEN_TTL = timedelta(days=1)
SESSION_COOKIE_NAME = "muddato.session"

bearer = OAuth2PasswordBearer(tokenUrl="/api/auth/telegram", auto_error=False)


def sign_receipt(blob_id: str) -> str:
    """Stable, unguessable capability token for a receipt blob.

    The receipt-serve endpoint is rendered directly via ``<img src>`` / ``<a
    href>``, which can't carry the bearer token, so access is gated by this
    HMAC instead. No expiry: the URL is stored once and only ever handed out
    inside authenticated API responses.
    """
    return hmac.new(
        settings.secret_key.encode(), f"receipt:{blob_id}".encode(), hashlib.sha256,
    ).hexdigest()[:32]


def verify_receipt_sig(blob_id: str, sig: str | None) -> bool:
    return bool(sig) and sig is not None and hmac.compare_digest(sign_receipt(blob_id), sig)


def issue_token(*, user_id: str, extra: dict | None = None) -> str:
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": user_id,
        "iat": int(now.timestamp()),
        "exp": int((now + TOKEN_TTL).timestamp()),
    }
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except JWTError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_token") from e


def set_session_cookie(response: Response, token: str) -> None:
    """Set an HttpOnly session cookie with OWASP-recommended settings.
    
    (#P1-A) HttpOnly prevents XSS from reading the token; Secure ensures
    HTTPS-only transmission in production; SameSite=Strict blocks CSRF.
    """
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=int(TOKEN_TTL.total_seconds()),
        secure=settings.is_production,  # HTTPS-only in production
        httponly=True,  # XSS-proof: JS cannot read this cookie
        samesite="strict",  # CSRF protection
        domain=None,  # Let the browser infer from request
        path="/",
    )


async def extract_token_from_request(
    cookie_token: Annotated[str | None, Cookie(alias=SESSION_COOKIE_NAME)] = None,
    bearer_token: Annotated[str | None, Depends(bearer)] = None,
) -> str | None:
    """Extract JWT from cookie (primary) or bearer token (fallback).
    
    Browser clients send the cookie automatically; non-browser clients
    (SDKs, CLIs, scripts) can use the Authorization: Bearer header.
    """
    # Cookie takes precedence — it's how browsers send the token
    if cookie_token:
        return cookie_token
    # Fallback to bearer token for non-browser clients
    if bearer_token:
        return bearer_token
    # No token found
    return None


async def current_user(
    token: Annotated[str | None, Depends(extract_token_from_request)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    import logging
    log = logging.getLogger("muddato.auth")

    if not token:
        log.warning("auth.401 missing_token")
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "missing_token")
    try:
        payload = decode_token(token)
    except HTTPException:
        # (#70) Never log token material — no prefix, no claims.
        log.warning("auth.401 invalid_token")
        raise
    user_id = payload.get("sub")
    if not user_id:
        log.warning("auth.401 bad_token")
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad_token")
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None:
        log.warning("auth.401 user_not_found user_id=%s", user_id)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "user_not_found")
    if not user.is_active:
        log.warning("auth.401 user_inactive user_id=%s", user_id)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "user_inactive")
    # (#123) Reject any token issued before the user's revocation epoch — this is
    # how "log out everywhere" / a leaked-token reset invalidates outstanding tokens
    # before their 14-day expiry.
    tvf = user.tokens_valid_from
    if tvf is not None:
        iat = payload.get("iat")
        if not isinstance(iat, int) or iat < int(tvf.timestamp()):
            log.warning("auth.401 token_revoked user_id=%s", user_id)
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "token_revoked")
    return user
