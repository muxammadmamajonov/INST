"""Database engine, session factory, and declarative base."""
from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Any
from uuid import uuid4

from sqlalchemy import MetaData
from sqlalchemy.ext.asyncio import (
    AsyncAttrs,
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

# Predictable naming convention so Alembic autogenerates stable names.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(AsyncAttrs, DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def _is_transaction_pooler(url: str) -> bool:
    """Supabase transaction pooler (port 6543) runs in transaction mode, which
    forbids prepared statements + session-level GUCs."""
    return "+asyncpg" in url and ("6543" in url or "pooler.supabase.com" in url)


def _engine_kwargs(url: str) -> dict[str, object]:
    """Engine kwargs derived from settings — the connection-budget + timeout
    knobs live here so they're env-driven and unit-testable (#68)."""
    connect_args: dict[str, object] = {
        # asyncpg client-side per-query timeout (seconds). Pooler-safe and the
        # primary guard: it cancels a query stuck on a slow scan OR a lock wait,
        # freeing the connection so it can't pile up.
        "command_timeout": settings.db_statement_timeout_ms / 1000,
    }
    if _is_transaction_pooler(url):
        # Disable asyncpg's caches + give every statement a unique name so the
        # pooler never sees a prepared-statement collision.
        connect_args.update({
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
            "prepared_statement_name_func": lambda: f"__asyncpg_{uuid4().hex}__",
        })
    else:
        # Direct/session connection: also enforce server-side ceilings (the
        # transaction pooler forbids these session params; on the pooler set
        # them at the Supabase role level instead — see docs/RUNBOOK.md).
        connect_args["server_settings"] = {
            "statement_timeout": str(settings.db_statement_timeout_ms),
            "lock_timeout": str(settings.db_lock_timeout_ms),
        }
    return {
        "pool_size": settings.db_pool_size,
        "max_overflow": settings.db_max_overflow,
        "pool_pre_ping": True,
        "pool_recycle": 1800,   # recycle every 30 min so the pooler doesn't hand back a dead conn
        "echo": False,
        "connect_args": connect_args,
    }


def _make_engine() -> AsyncEngine:
    return create_async_engine(settings.database_url, **_engine_kwargs(settings.database_url))


engine: AsyncEngine = _make_engine()
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_db() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency yielding a request-scoped session."""
    async with SessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise


def new_uuid() -> str:
    """String UUIDs to match the JSON wire format and Supabase conventions."""
    return str(uuid4())


__all__: tuple[str, ...] = (
    "Base",
    "SessionLocal",
    "engine",
    "get_db",
    "new_uuid",
)


# Convenience re-export so `from app.db import Any` doesn't surprise import sorters.
_AnyMarker: Any = None
