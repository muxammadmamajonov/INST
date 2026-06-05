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

import pytest
import pytest_asyncio


@pytest_asyncio.fixture
async def async_client():
    """An httpx client bound to the ASGI app — no network, no lifespan, no DB.

    Suitable for HTTP auth-gate tests (#79): a protected route's auth dependency
    (app.core.security.current_user) raises 401 for a missing/garbage token
    *before* the endpoint runs any DB query, so these are fast and DB-free.
    """
    import httpx
    from httpx import ASGITransport

    from app.main import app

    transport = ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client


def _pg_test_url() -> str | None:
    """Async PG URL for the integration tier, or None to skip. Set in CI by the
    `integration` job (a postgres service); unset locally → tests skip."""
    import os as _os

    return _os.environ.get("TEST_DATABASE_URL")


@pytest_asyncio.fixture
async def migrated_db():
    """Async engine on TEST_DATABASE_URL with the REAL schema applied via
    ``alembic upgrade head`` — so the ``muddato_app`` role + RLS policies from
    migration r73 exist (the model-only ``isolation_ctx`` can't exercise those).

    Starts from a clean ``public`` schema each run (cluster roles persist; the
    migration is idempotent). Skips cleanly without a reachable test Postgres.
    """
    url = _pg_test_url()
    if not url:
        pytest.skip("TEST_DATABASE_URL not set — integration tier runs in CI")

    import asyncio

    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import create_async_engine

    engine = create_async_engine(url)
    try:
        async with engine.begin() as conn:
            await conn.execute(text("DROP SCHEMA IF EXISTS public CASCADE"))
            await conn.execute(text("CREATE SCHEMA public"))
    except Exception as exc:  # unreachable PG → skip rather than error the suite
        await engine.dispose()
        pytest.skip(f"test Postgres unreachable: {exc}")

    def _upgrade() -> None:
        from alembic.config import Config

        from alembic import command

        # env.py targets settings.database_url_sync; the integration job (+ local
        # runs) point that at the same test DB, so `upgrade` migrates this schema.
        command.upgrade(Config("alembic.ini"), "head")

    await asyncio.to_thread(_upgrade)
    try:
        yield engine
    finally:
        # Leave a clean, empty public schema so a following fixture (e.g. the
        # model-only isolation_ctx) isn't tripped by migration-built constraints
        # its metadata.drop_all can't order. Cluster roles persist (idempotent).
        try:
            async with engine.begin() as conn:
                await conn.execute(text("DROP SCHEMA IF EXISTS public CASCADE"))
                await conn.execute(text("CREATE SCHEMA public"))
        finally:
            await engine.dispose()


@pytest_asyncio.fixture
async def isolation_ctx():
    """Ephemeral schema on TEST_DATABASE_URL with a get_db override and two seeded
    tenants (A, B) — each an owner user + one customer. Yields (client, ctx) where
    ctx carries the seeded ids and an auth header for user A. Skips cleanly when no
    reachable test Postgres is configured (the integration tier runs in CI). (#79)
    """
    url = _pg_test_url()
    if not url:
        pytest.skip("TEST_DATABASE_URL not set — integration tier runs in CI")

    import httpx
    from httpx import ASGITransport
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app.core.security import issue_token
    from app.db import Base, get_db
    from app.main import app
    from app.models import Customer, Tenant, TenantUser, User
    from app.models.enums import TenantRole

    engine = create_async_engine(url)
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)   # idempotent: clean any prior run
            await conn.run_sync(Base.metadata.create_all)
    except Exception as exc:  # unreachable PG → skip rather than error the suite
        await engine.dispose()
        pytest.skip(f"test Postgres unreachable: {exc}")

    Session = async_sessionmaker(engine, expire_on_commit=False)

    async def _override_get_db():
        async with Session() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        async with Session() as s:
            ta, tb = Tenant(slug="tenant-a", name="Tenant A"), Tenant(slug="tenant-b", name="Tenant B")
            s.add_all([ta, tb])
            await s.flush()
            ua, ub = User(telegram_id=100001), User(telegram_id=100002)
            s.add_all([ua, ub])
            await s.flush()
            ca = Customer(tenant_id=ta.id, full_name="Alice A", phone="+998900000001")
            cb = Customer(tenant_id=tb.id, full_name="Bob B", phone="+998900000002")
            s.add_all([
                TenantUser(tenant_id=ta.id, user_id=ua.id, role=TenantRole.owner),
                TenantUser(tenant_id=tb.id, user_id=ub.id, role=TenantRole.owner),
                ca, cb,
            ])
            await s.flush()  # assigns ca.id / cb.id
            ctx = {
                "tenant_a": str(ta.id), "tenant_b": str(tb.id),
                "customer_a": str(ca.id), "customer_b": str(cb.id),
                "auth_a": {"Authorization": f"Bearer {issue_token(user_id=str(ua.id))}"},
            }
            await s.commit()

        async with httpx.AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as client:
            yield client, ctx
    finally:
        app.dependency_overrides.pop(get_db, None)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)
        await engine.dispose()
