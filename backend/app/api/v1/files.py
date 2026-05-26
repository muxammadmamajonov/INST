"""Receipt/file preview proxy.

Streams a stored Telegram file through the API so the Mini App can preview
receipts. Uses the constructor token for platform files and the tenant bot token
for tenant files. Access is authenticated (any logged-in principal)."""
from __future__ import annotations

import uuid

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.api.deps import Principal, db_session, get_principal
from app.core.config import settings
from app.models.files import File
from app.models.platform import Tenant
from app.services import telegram_service
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/files", tags=["files"])


@router.get("/{file_id}/download")
async def download(file_id: uuid.UUID, session: AsyncSession = Depends(db_session),
                   principal: Principal = Depends(get_principal)):
    f = await session.get(File, file_id)
    if not f or not f.telegram_file_id:
        raise HTTPException(status_code=404, detail="file not found")

    # Tenant isolation: tenant principals can only read their own files.
    if principal.type == "tenant_admin" and f.tenant_id and str(principal.tenant_id) != f.tenant_id:
        raise HTTPException(status_code=403, detail="forbidden")

    if f.tenant_id:
        tenant = await session.get(Tenant, uuid.UUID(f.tenant_id))
        if not tenant or not tenant.bot_token_encrypted:
            raise HTTPException(status_code=404, detail="bot not found")
        from app.services.tenant_service import get_bot_token
        token = get_bot_token(tenant)
    else:
        token = settings.constructor_bot_token

    try:
        info = await telegram_service.get_file(token, f.telegram_file_id)
    except telegram_service.TelegramError:
        raise HTTPException(status_code=502, detail="telegram fetch failed")

    file_path = info.get("file_path")
    url = f"https://api.telegram.org/file/bot{token}/{file_path}"

    async def _stream():
        async with httpx.AsyncClient(timeout=30) as client:
            async with client.stream("GET", url) as r:
                async for chunk in r.aiter_bytes():
                    yield chunk

    return StreamingResponse(_stream(), media_type=f.mime_type or "application/octet-stream")
