"""Audit log reader (platform admin).

The audit_logs table has been collecting writes for every billing /
tenant / payment / referral action. This endpoint exposes them, filtered
by tenant / action / actor / date range.
"""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.models.platform import AuditLog

router = APIRouter(prefix="/platform/audit", tags=["platform:audit"])


@router.get("")
async def list_audit(
    tenant_id: Optional[uuid.UUID] = None,
    action: Optional[str] = None,
    actor_id: Optional[str] = None,
    page: int = Query(1, ge=1),
    size: int = Query(50, ge=1, le=200),
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    stmt = select(AuditLog).order_by(AuditLog.created_at.desc())
    if tenant_id:
        stmt = stmt.where(AuditLog.tenant_id == tenant_id)
    if action:
        stmt = stmt.where(AuditLog.action.like(f"{action}%"))
    if actor_id:
        stmt = stmt.where(AuditLog.actor_id == actor_id)

    total = await session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = (await session.execute(stmt.limit(size).offset((page - 1) * size))).scalars().all()
    return {
        "items": [
            {
                "id": str(r.id),
                "action": r.action,
                "actor_type": str(r.actor_type.value if hasattr(r.actor_type, "value") else r.actor_type),
                "actor_id": r.actor_id,
                "tenant_id": str(r.tenant_id) if r.tenant_id else None,
                "entity_type": r.entity_type,
                "entity_id": str(r.entity_id) if r.entity_id else None,
                "old_values": r.old_values,
                "new_values": r.new_values,
                "created_at": r.created_at,
            }
            for r in rows
        ],
        "total": int(total or 0),
        "page": page,
        "size": size,
    }
