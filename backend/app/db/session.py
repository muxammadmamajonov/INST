"""Async SQLAlchemy engine + session factory.

Works identically against local Docker Postgres and Supabase/external Postgres —
only DATABASE_URL changes. No Supabase-specific features are used.
"""
from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import settings

# Supabase's transaction pooler (pgbouncer) doesn't support prepared-statement
# caching; disabling it keeps us compatible with both direct PG and the pooler.
_connect_args = {}
if "pooler.supabase.com" in settings.database_url or "+asyncpg" in settings.database_url:
    _connect_args = {"statement_cache_size": 0} if "+asyncpg" in settings.database_url else {}

engine = create_async_engine(
    settings.database_url,
    echo=False,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
    connect_args=_connect_args,
)

SessionLocal = async_sessionmaker(
    bind=engine,
    expire_on_commit=False,
    autoflush=False,
    class_=AsyncSession,
)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency. One session per request."""
    async with SessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


@asynccontextmanager
async def session_scope() -> AsyncGenerator[AsyncSession, None]:
    """For bots/worker: explicit transactional scope."""
    async with SessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
