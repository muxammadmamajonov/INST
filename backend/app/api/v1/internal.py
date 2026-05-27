"""Internal endpoints — small surface used by the frontend to report
client-side crashes and similar telemetry.

Crashes are recorded in `audit_logs` with action="client_error" so they
surface in the existing superadmin Audit page (no new table, no extra UI
to build). Rate-limited per-IP via the existing middleware.

Public to anonymous callers because the very situations we want to capture
(login flow crashes, landing-page bundle exceptions) happen before there's
a JWT — but the payload size is bounded and the action string is fixed,
so the blast radius is limited.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import db_session
from app.models.platform import AuditLog
from app.schemas.common import Message

router = APIRouter(prefix="/internal", tags=["internal"])
log = logging.getLogger(__name__)


class ClientErrorIn(BaseModel):
    scope: str = Field(default="app", max_length=16)
    message: str = Field(max_length=400)
    stack: str | None = Field(default=None, max_length=4000)
    component_stack: str | None = Field(default=None, max_length=4000)
    path: str | None = Field(default=None, max_length=255)
    principal: str | None = Field(default=None, max_length=32)
    lang: str | None = Field(default=None, max_length=8)
    ua: str | None = Field(default=None, max_length=400)
    ts: str | None = Field(default=None, max_length=40)


@router.post("/client-errors", response_model=Message)
async def report_client_error(
    body: ClientErrorIn,
    request: Request,
    session: AsyncSession = Depends(db_session),
) -> Message:
    """Record a client-side crash. Returns 200 even on validation issues so
    the boundary's "best-effort" reporter never sees a 4xx that might
    re-trigger the error path."""
    try:
        ip = request.client.host if request.client else None
        entry = AuditLog(
            actor_type="client",
            actor_id=None,
            tenant_id=None,
            action="client_error",
            entity_type="frontend",
            entity_id=body.scope,
            old_values=None,
            new_values={
                "message": body.message,
                "stack": body.stack,
                "component_stack": body.component_stack,
                "path": body.path,
                "principal": body.principal,
                "lang": body.lang,
                "ua": body.ua,
                "ts": body.ts,
            },
            ip_address=ip,
        )
        session.add(entry)
        await session.flush()
        log.warning("client_error scope=%s path=%s msg=%s", body.scope, body.path, body.message[:200])
    except Exception:  # noqa: BLE001
        # Never let the crash reporter itself raise.
        log.exception("failed to persist client error")
    return Message(message="ok")
