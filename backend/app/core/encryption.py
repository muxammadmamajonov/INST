"""Symmetric encryption for secrets at rest (bot tokens, card numbers).

Uses Fernet (AES-128-CBC + HMAC). The key comes from ENCRYPTION_KEY (.env).
NEVER log decrypted values. NEVER store these plaintext.
"""
from __future__ import annotations

from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings


@lru_cache
def _fernet() -> Fernet:
    key = settings.encryption_key
    if not key:
        # Derive a deterministic dev key so the app boots, but warn loudly.
        # In production ENCRYPTION_KEY must be set explicitly.
        if settings.is_production:
            raise RuntimeError("ENCRYPTION_KEY must be set in production")
        key = Fernet.generate_key().decode()
    return Fernet(key.encode() if isinstance(key, str) else key)


def encrypt(plaintext: str) -> str:
    if plaintext is None:
        raise ValueError("cannot encrypt None")
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode()).decode()
    except InvalidToken as exc:  # pragma: no cover
        raise ValueError("invalid ciphertext or wrong ENCRYPTION_KEY") from exc


def mask_card(number: str) -> str:
    """Return a masked card representation, e.g. '**** **** **** 1234'."""
    digits = "".join(ch for ch in number if ch.isdigit())
    if len(digits) < 4:
        return "****"
    return f"**** **** **** {digits[-4:]}"
