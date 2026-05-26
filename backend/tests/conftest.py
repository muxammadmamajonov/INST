"""Test fixtures: in-memory async SQLite with the full schema."""
from __future__ import annotations

import os

# Configure the app for tests BEFORE importing any app module.
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite://")
os.environ.setdefault("ENCRYPTION_KEY", "Zml4ZWQtdGVzdC1rZXktMzItYnl0ZXMtbG9uZyEhMTI=")
os.environ.setdefault("JWT_SECRET", "test-secret")
os.environ.setdefault("APP_ENV", "development")

import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.models import Base


@pytest_asyncio.fixture
async def session() -> AsyncSession:
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    maker = async_sessionmaker(bind=engine, expire_on_commit=False, class_=AsyncSession)
    async with maker() as s:
        yield s
    await engine.dispose()


@pytest.fixture
def fernet_ok():
    """Ensure encryption works with the test key."""
    from app.core.encryption import decrypt, encrypt

    assert decrypt(encrypt("hello")) == "hello"
    return True
