"""Auth primitives: password hashing, JWT, Telegram WebApp initData validation,
and invite-token hashing.

Auth model (per project decision): HYBRID.
  - Telegram Mini App surfaces authenticate via validated `initData` (HMAC).
  - Super-admin web also supports email+password -> JWT.
Both paths converge on a JWT containing the principal's identity + role/scope.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import parse_qsl

import jwt
from passlib.context import CryptContext

from app.core.config import settings

# pbkdf2_sha256: pure-stdlib, no native lib / 72-byte limitations. bcrypt kept
# as a verify-only fallback for any externally-created hashes.
_pwd = CryptContext(schemes=["pbkdf2_sha256", "bcrypt"], deprecated="auto")


# --------------------------------------------------------------------------
# Passwords
# --------------------------------------------------------------------------
def hash_password(raw: str) -> str:
    return _pwd.hash(raw)


def verify_password(raw: str, hashed: str) -> bool:
    try:
        return _pwd.verify(raw, hashed)
    except ValueError:  # pragma: no cover - malformed hash
        return False


# --------------------------------------------------------------------------
# JWT
# --------------------------------------------------------------------------
def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


def create_access_token(subject: str, claims: dict[str, Any] | None = None) -> str:
    payload: dict[str, Any] = {
        "sub": str(subject),
        "type": "access",
        "iat": int(_now().timestamp()),
        "exp": int((_now() + timedelta(minutes=settings.jwt_access_ttl_minutes)).timestamp()),
    }
    if claims:
        payload.update(claims)
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_refresh_token(subject: str, claims: dict[str, Any] | None = None) -> str:
    payload: dict[str, Any] = {
        "sub": str(subject),
        "type": "refresh",
        "iat": int(_now().timestamp()),
        "exp": int((_now() + timedelta(days=settings.jwt_refresh_ttl_days)).timestamp()),
    }
    if claims:
        payload.update(claims)
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict[str, Any]:
    """Raises jwt.PyJWTError on invalid/expired tokens."""
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])


# --------------------------------------------------------------------------
# Telegram WebApp initData validation
# --------------------------------------------------------------------------
class InitDataError(Exception):
    pass


def validate_init_data(init_data: str, bot_token: str, max_age_seconds: int = 86400) -> dict[str, str]:
    """Validate a Telegram Mini App `initData` string against `bot_token`.

    Returns the parsed fields (including a decoded `user` JSON string) on success.
    Raises InitDataError on failure.

    Algorithm (Telegram WebApps):
        secret_key   = HMAC_SHA256(key="WebAppData", msg=bot_token)
        check_hash   = HMAC_SHA256(key=secret_key, msg=data_check_string)
    """
    if not init_data:
        raise InitDataError("empty initData")
    if not bot_token:
        raise InitDataError("bot token not configured")

    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop("hash", None)
    if not received_hash:
        raise InitDataError("missing hash")

    data_check_string = "\n".join(f"{k}={pairs[k]}" for k in sorted(pairs))
    secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    computed = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(computed, received_hash):
        raise InitDataError("hash mismatch")

    auth_date = pairs.get("auth_date")
    if auth_date and auth_date.isdigit():
        age = time.time() - int(auth_date)
        if age > max_age_seconds:
            raise InitDataError("initData expired")

    return pairs


# --------------------------------------------------------------------------
# Invite tokens (tenant client deep-links)
# --------------------------------------------------------------------------
def generate_invite_token() -> str:
    """Short, URL-safe token suitable for `?start=` deep links (Telegram limits
    the start payload to 64 chars)."""
    return secrets.token_urlsafe(24)[:48]


def hash_invite_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def generate_webhook_secret() -> str:
    return secrets.token_urlsafe(32)
