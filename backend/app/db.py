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


def _make_engine() -> AsyncEngine:
    url = settings.database_url
    # Supabase transaction pooler (port 6543) runs PgBouncer in transaction mode,
    # which forbids prepared statements. Disable asyncpg's caches and give every
    # ad-hoc statement a UUID-suffixed name so PgBouncer never sees a collision.
    connect_args: dict[str, object] = {}
    if "+asyncpg" in url and ("6543" in url or "pooler.supabase.com" in url):
        connect_args = {
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
            "prepared_statement_name_func": lambda: f"__asyncpg_{uuid4().hex}__",
        }
    return create_async_engine(
        url,
        pool_size=5,
        max_overflow=5,
        pool_pre_ping=True,
        echo=False,
        connect_args=connect_args,
    )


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
_AnyMarker: Any = None  # noqa: F841
