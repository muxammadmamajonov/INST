"""Test-wide environment bootstrap.

`app/config.py`'s ``Settings`` requires a few connection settings with no
defaults (DB/Redis URLs, Telegram bot token). Production and CI supply these via
the process environment or a repo-root ``.env``; the unit-level test suite never
opens a real socket (DB/Redis/Telegram are not touched), so we provide inert
dummy values here so ``Settings()`` can construct at import time.

``setdefault`` means an environment that already exports these — a developer's
shell or a CI job wired to an ephemeral Postgres (see #79) — wins; we only fill
the gaps. We deliberately do NOT set ``RUN_SCHEDULER`` so its default-True
behaviour stays under test (tests/test_worker.py).
"""
from __future__ import annotations

import os

os.environ.setdefault(
    "DATABASE_URL", "postgresql+asyncpg://test:test@localhost:5432/muddato_test"
)
os.environ.setdefault(
    "DATABASE_URL_SYNC", "postgresql+psycopg://test:test@localhost:5432/muddato_test"
)
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("TELEGRAM_BOT_TOKEN", "123456:TEST-TOKEN")
