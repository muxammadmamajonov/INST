"""Serve customer-uploaded receipt images.

The receipt bytes live in ``receipt_blobs``; ``payments.receipt_image_url``
stores a short, HMAC-signed capability URL pointing here. Access is gated by
the signature (not the bearer token) because the URL is rendered directly via
``<img src>`` / ``<a href>``, which can't send the Authorization header. The
signed URL is only ever returned inside authenticated API responses.
"""
from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import verify_receipt_sig
from app.db import get_db
from app.models import ReceiptBlob

router = APIRouter(prefix="/receipts", tags=["receipts"])


def receipt_url(blob_id: str) -> str:
    """Relative capability URL (same-origin via the Pages proxy)."""
    from app.core.security import sign_receipt
    return f"/api/receipts/{blob_id}?s={sign_receipt(blob_id)}"


@router.get("/{blob_id}")
async def serve_receipt(
    blob_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    s: Annotated[str | None, Query()] = None,
) -> Response:
    if not verify_receipt_sig(str(blob_id), s):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "bad_signature")
    blob = (await db.execute(
        select(ReceiptBlob).where(ReceiptBlob.id == blob_id)
    )).scalar_one_or_none()
    if blob is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "receipt_not_found")
    return Response(
        content=blob.data,
        media_type=blob.content_type or "image/jpeg",
        headers={"Cache-Control": "private, max-age=86400"},
    )
