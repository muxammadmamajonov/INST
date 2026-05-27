"""Tenant report exports — installments / payments / clients / overdue.

URL pattern:
   GET /api/v1/tenant/reports/{kind}.{ext}
   kind ∈ {installments, payments, clients, overdue}
   ext  ∈ {csv, xlsx}

The kind+ext are part of the URL (not query params) so browsers save the
download with the right filename automatically.
"""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, tenant_context
from app.models.tenant import TenantSettings
from app.services import report_service

router = APIRouter(prefix="/tenant/reports", tags=["tenant:reports"])


_COLLECTORS = {
    "installments": (report_service.installments_rows, report_service.headers_installments),
    "payments":     (report_service.payments_rows,     report_service.headers_payments),
    "clients":      (report_service.clients_rows,      report_service.headers_clients),
    "overdue":      (report_service.overdue_rows,      report_service.headers_overdue),
}


async def _tenant_lang(session: AsyncSession, tenant_id: uuid.UUID) -> str:
    from sqlalchemy import select as _sel
    ts = await session.scalar(_sel(TenantSettings).where(TenantSettings.tenant_id == tenant_id))
    return (ts.language if ts else "uz") or "uz"


@router.get("/{kind}.{ext}")
async def export(
    kind: Literal["installments", "payments", "clients", "overdue"],
    ext: Literal["csv", "xlsx"],
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    if kind not in _COLLECTORS:
        raise HTTPException(status_code=404, detail="unknown report")
    tenant_id, _ = ctx
    collector, headers_fn = _COLLECTORS[kind]
    rows = await collector(session, tenant_id)
    headers = headers_fn(await _tenant_lang(session, tenant_id))

    stamp = datetime.utcnow().strftime("%Y%m%d")
    name = f"{kind}-{stamp}.{ext}"

    if ext == "csv":
        body = report_service.to_csv(rows, headers)
        mime = "text/csv; charset=utf-8"
    else:
        body = report_service.to_xlsx(rows, headers, sheet_name=kind.capitalize())
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    return Response(
        content=body,
        media_type=mime,
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
