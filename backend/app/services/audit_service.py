"""Audit logging for sensitive financial/admin operations (section 19)."""
from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ActorType
from app.models.platform import AuditLog


async def log_action(
    session: AsyncSession,
    *,
    action: str,
    actor_type: ActorType | str,
    actor_id: str | int | None = None,
    tenant_id: uuid.UUID | None = None,
    entity_type: str | None = None,
    entity_id: str | uuid.UUID | None = None,
    old_values: dict[str, Any] | None = None,
    new_values: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    entry = AuditLog(
        action=action,
        actor_type=str(actor_type),
        actor_id=str(actor_id) if actor_id is not None else None,
        tenant_id=tenant_id,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        old_values=old_values,
        new_values=new_values,
        ip_address=ip_address,
    )
    session.add(entry)
    await session.flush()
    return entry
