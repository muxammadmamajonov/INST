"""JWT session tokens — short-lived bearer issued after Telegram login."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Annotated, Any

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.models import User

ALGORITHM = "HS256"
TOKEN_TTL = timedelta(days=14)

bearer = OAuth2PasswordBearer(tokenUrl="/api/auth/telegram", auto_error=False)


def issue_token(*, user_id: str, extra: dict | None = None) -> str:
    now = datetime.now(timezone.utc)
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


async def current_user(
    token: Annotated[str | None, Depends(bearer)],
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
        log.warning("auth.401 invalid_token token_prefix=%s", token[:16])
        raise
    user_id = payload.get("sub")
    if not user_id:
        log.warning("auth.401 bad_token claims=%s", payload)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad_token")
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None:
        log.warning("auth.401 user_not_found user_id=%s", user_id)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "user_not_found")
    if not user.is_active:
        log.warning("auth.401 user_inactive user_id=%s", user_id)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "user_inactive")
    return user
