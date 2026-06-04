"""Readiness probe (#77).

``/health`` is *liveness* (the process is up). ``/ready`` (this module) is
*readiness* — it actively checks the DB + Redis so a machine with a dead
dependency reports not-ready and Fly stops routing traffic to it instead of
serving 500s. The two probe functions are split out so they're unit-testable
without booting the whole app.
"""
from __future__ import annotations

import logging

log = logging.getLogger("muddato.health")


async def check_db() -> bool:
    from sqlalchemy import text

    from app.db import engine
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return True
    except Exception:
        log.warning("health.db_unreachable", exc_info=True)
        return False


async def check_redis() -> bool:
    from app.core.redis import get_redis
    try:
        await get_redis().ping()
        return True
    except Exception:
        log.warning("health.redis_unreachable", exc_info=True)
        return False


async def readiness() -> tuple[bool, dict[str, str]]:
    """Return ``(all_ok, per-dependency status)`` — drives the ``/ready`` route."""
    db_ok = await check_db()
    redis_ok = await check_redis()
    checks = {"db": "ok" if db_ok else "down", "redis": "ok" if redis_ok else "down"}
    return (db_ok and redis_ok), checks
