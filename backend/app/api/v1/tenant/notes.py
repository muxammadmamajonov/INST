"""Collection notes — owner/manager logs during overdue follow-up.

Tenant-scoped. Gated by plan feature `collection_notes` (currently on for
all tiers including Demo, but we keep the gate for future restriction).
"""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, tenant_context
from app.models.ops import CollectionNote
from app.models.platform import Tenant
from app.services import plan_service

router = APIRouter(prefix="/tenant/collection-notes", tags=["tenant:collection-notes"])

_KINDS = ("called", "promised", "unreachable", "guarantor", "other")


class NoteIn(BaseModel):
    client_id: uuid.UUID
    installment_id: Optional[uuid.UUID] = None
    kind: Literal["called", "promised", "unreachable", "guarantor", "other"]
    text: Optional[str] = None


class NoteOut(BaseModel):
    id: uuid.UUID
    client_id: uuid.UUID
    installment_id: Optional[uuid.UUID]
    kind: str
    text: Optional[str]
    author_id: Optional[str]
    created_at: datetime


async def _ensure_gate(session: AsyncSession, tenant_id: uuid.UUID) -> Tenant:
    tenant = await session.get(Tenant, tenant_id)
    if not plan_service.feature_gate(tenant.plan, "collection_notes"):
        raise HTTPException(status_code=402, detail={"code": "plan_feature_missing", "feature": "collection_notes"})
    return tenant


@router.get("", response_model=list[NoteOut])
async def list_notes(
    client_id: Optional[uuid.UUID] = None,
    installment_id: Optional[uuid.UUID] = None,
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    tenant_id, _ = ctx
    await _ensure_gate(session, tenant_id)
    stmt = select(CollectionNote).where(CollectionNote.tenant_id == tenant_id)
    if client_id:
        stmt = stmt.where(CollectionNote.client_id == client_id)
    if installment_id:
        stmt = stmt.where(CollectionNote.installment_id == installment_id)
    rows = (await session.execute(stmt.order_by(CollectionNote.created_at.desc()).limit(200))).scalars().all()
    return [NoteOut.model_validate(r, from_attributes=True) for r in rows]


@router.post("", response_model=NoteOut, status_code=201)
async def create_note(
    body: NoteIn,
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    tenant_id, p = ctx
    await _ensure_gate(session, tenant_id)
    if body.kind not in _KINDS:
        raise HTTPException(status_code=400, detail="invalid kind")
    note = CollectionNote(
        tenant_id=tenant_id, client_id=body.client_id,
        installment_id=body.installment_id, kind=body.kind, text=body.text,
        author_id=p.user_id,
    )
    session.add(note)
    await session.flush()
    return NoteOut.model_validate(note, from_attributes=True)


@router.delete("/{note_id}")
async def delete_note(
    note_id: uuid.UUID,
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    tenant_id, _ = ctx
    await _ensure_gate(session, tenant_id)
    note = await session.get(CollectionNote, note_id)
    if not note or note.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="not found")
    await session.delete(note)
    return {"ok": True}
