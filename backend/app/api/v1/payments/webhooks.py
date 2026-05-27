"""Payment-provider webhook endpoints.

Public URLs (no auth — provider is identified by signature/Basic-auth INSIDE
the body/headers, not by JWT):

    POST /api/v1/payments/webhook/payme    JSON-RPC 2.0, Basic auth header
    POST /api/v1/payments/webhook/click    form-urlencoded, sign_string field

Both routes are intentionally unauthenticated at the FastAPI level. Auth is
delegated to the provider service (which verifies its own signature).

These endpoints are excluded from rate-limiting in the middleware so that
load tests / sandbox callbacks don't get throttled.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import db_session
from app.core.logging import get_logger
from app.services import click_service, payme_service

log = get_logger("payments.webhook")
router = APIRouter(prefix="/payments/webhook", tags=["payments:webhook"])


@router.post("/payme")
async def payme_webhook(
    request: Request,
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(db_session),
):
    """Payme JSON-RPC 2.0 endpoint. Auth via `Authorization: Basic ...`."""
    try:
        body = await request.json()
    except Exception:
        log.warning("payme: malformed JSON")
        return {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
    return await payme_service.handle(session, body, authorization)


@router.post("/click")
async def click_webhook(
    request: Request,
    session: AsyncSession = Depends(db_session),
):
    """Click PREPARE/COMPLETE endpoint. Form-urlencoded body, signed."""
    form = await request.form()
    body = {k: v for k, v in form.multi_items()}
    return await click_service.handle(session, body)
