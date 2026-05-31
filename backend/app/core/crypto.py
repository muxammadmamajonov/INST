"""Symmetric encryption for secrets stored at rest (payment provider keys).

The key is derived from ``SECRET_KEY`` so we don't introduce another managed
secret. Stored values are prefixed with ``enc:`` so reads can transparently
handle a mix of encrypted and legacy-plaintext rows during/after migration:

* ``encrypt_secret`` → ``"enc:" + <fernet token>``
* ``decrypt_secret`` → plaintext for an ``enc:`` value; the value unchanged for
  a legacy plaintext value; ``None`` if an ``enc:`` token fails to decrypt
  (e.g. SECRET_KEY changed) — callers treat that as "no secret", which fails
  closed rather than signing with garbage.
"""
from __future__ import annotations

import base64
import hashlib
import logging
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken

from app.config import settings

log = logging.getLogger("muddato.crypto")

_PREFIX = "enc:"


@lru_cache(maxsize=1)
def _fernet() -> Fernet:
    key = base64.urlsafe_b64encode(hashlib.sha256(settings.secret_key.encode()).digest())
    return Fernet(key)


def encrypt_secret(plaintext: str) -> str:
    return _PREFIX + _fernet().encrypt(plaintext.encode()).decode()


def is_encrypted(stored: str | None) -> bool:
    return bool(stored) and stored.startswith(_PREFIX)


def decrypt_secret(stored: str | None) -> str | None:
    if not stored:
        return stored
    if not stored.startswith(_PREFIX):
        return stored  # legacy plaintext — passthrough
    try:
        return _fernet().decrypt(stored[len(_PREFIX):].encode()).decode()
    except (InvalidToken, ValueError):
        log.error("crypto.decrypt_failed — secret unreadable (SECRET_KEY rotated?)")
        return None
