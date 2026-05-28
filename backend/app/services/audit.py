"""Audit-log helper.

A single ``record()`` call from a route handler appends a row to the
``audit_log`` table without committing — the caller's transaction will
flush it. This keeps the audit write inside the same unit-of-work as
the action it describes (so we don't get phantom audit rows for
operations that ultimately rolled back).

Round 18+'s daily cron will reuse this to log overdue marks, late-fee
applications and reminder sends.
"""
from __future__ import annotations

from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog


async def record(
    db: AsyncSession,
    *,
    action: str,
    tenant_id: UUID | None = None,
    actor_user_id: UUID | None = None,
    entity_type: str | None = None,
    entity_id: str | None = None,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
    ip: str | None = None,
    user_agent: str | None = None,
) -> None:
    """Append an audit row to ``db``'s pending unit-of-work.

    ``action`` is a short verb-noun like ``"tenant.create"`` or
    ``"customer.approve"``. Keep entries shape-stable so the platform
    audit page can group/filter without surprises.
    """
    db.add(AuditLog(
        tenant_id=tenant_id,
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        before_json=before,
        after_json=after,
        ip=ip,
        user_agent=user_agent,
    ))


__all__ = ("record",)
