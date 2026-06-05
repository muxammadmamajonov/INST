"""Database engine, session factory, and declarative base."""
from __future__ import annotations

from collections.abc import AsyncIterator
from contextvars import ContextVar
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import MetaData, event, text
from sqlalchemy.ext.asyncio import (
    AsyncAttrs,
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase, Session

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


# ── Row-level-security scope (#95) ───────────────────────────────────────────
#
# A tenant request runs its DB work under the RLS-subject ``muddato_app`` role
# with ``app.tenant_id`` pinned, so the database — not just the app's WHERE
# clauses — enforces tenant isolation. Two mechanisms keep that scope in place:
#
#   1. ``_apply_rls_scope`` is called by resolve_tenant once the tenant is known;
#      it pins the scope on the *current* transaction.
#   2. The ``after_begin`` listener re-pins it on every *subsequent* transaction
#      (a request that commits mid-way starts a fresh transaction whose SET LOCAL
#      state is gone — without this, late queries would lose their tenant scope).
#
# The contextvar carries the tenant id across both. Platform / scheduler /
# webhook paths never call resolve_tenant, so the var stays None and their work
# runs as ``postgres`` (which bypasses RLS) — unchanged. All of this is inert
# unless ``settings.rls_enabled`` is on.

_request_tenant_id: ContextVar[str | None] = ContextVar("rls_tenant_id", default=None)

_RLS_ROLE = "muddato_app"


def _rls_set_local_sql(tenant_id: str) -> list[tuple[str, dict[str, str]]]:
    """The (sql, params) pairs that scope a transaction to ``tenant_id``: assume
    the restricted role, then bind app.tenant_id via ``set_config`` (SET ... =
    can't take a bind param; set_config can, keeping the id injection-safe)."""
    return [
        (f"SET LOCAL ROLE {_RLS_ROLE}", {}),
        ("SELECT set_config('app.tenant_id', :tid, true)", {"tid": str(tenant_id)}),
    ]


async def _apply_rls_scope(session: AsyncSession, tenant_id: object) -> None:
    """Pin the current request's RLS scope on ``session``'s open transaction and
    remember it (contextvar) so after_begin can re-pin it after later commits."""
    tid = str(tenant_id)
    _request_tenant_id.set(tid)
    if not settings.rls_enabled:
        return
    for sql, params in _rls_set_local_sql(tid):
        await session.execute(text(sql), params)


@event.listens_for(Session, "after_begin")
def _rls_reapply_on_begin(session: object, transaction: object, connection: Any) -> None:
    """Re-pin the tenant scope whenever a new transaction begins (e.g. after a
    mid-request commit). Runs synchronously inside the async greenlet, so it can
    emit SQL on the sync connection proxy."""
    if not settings.rls_enabled:
        return
    tid = _request_tenant_id.get()
    if not tid:
        return
    try:
        UUID(tid)  # canonical-UUID guard makes the inline value injection-safe
    except (ValueError, TypeError):
        return
    connection.exec_driver_sql(f"SET LOCAL ROLE {_RLS_ROLE}")
    connection.exec_driver_sql(f"SELECT set_config('app.tenant_id', '{tid}', true)")


def new_uuid() -> str:
    """String UUIDs to match the JSON wire format and Supabase conventions."""
    return str(uuid4())


__all__: tuple[str, ...] = (
    "Base",
    "SessionLocal",
    "_apply_rls_scope",
    "engine",
    "get_db",
    "new_uuid",
)


# Convenience re-export so `from app.db import Any` doesn't surprise import sorters.
_AnyMarker: Any = None
