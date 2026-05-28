"""Owner analytics endpoints (Round 24).

``GET /tenant/reports/{aging,cashflow,staff-performance,products,ltv,margin}``

Each endpoint returns JSON by default, or a downloadable file when
``?format=csv|xlsx|pdf`` is passed. Computed results are cached in Redis for
5 minutes (keyed by tenant + report + params) — these aggregations are
read-heavy and don't need to be real-time for a dashboard.

Owner/manager only: sales staff don't see margin / commission data.
"""
from __future__ import annotations

import csv
import io
from datetime import date, timedelta
from typing import Annotated, Any, Callable, Literal
from uuid import UUID

import orjson
from fastapi import APIRouter, Depends, Query
from fastapi.encoders import jsonable_encoder
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import get_redis
from app.db import get_db
from app.models import Tenant, TenantUser
from app.services import reports as svc

from .tenant import _require_owner_or_manager, resolve_tenant

router = APIRouter(prefix="/tenant/reports", tags=["reports"])

CACHE_TTL = 300  # 5 minutes
Fmt = Literal["json", "csv", "xlsx", "pdf"]


async def _cached(tenant_id: UUID, name: str, params: str,
                  compute: Callable[[], Any]) -> dict:
    """Return a JSON-encodable dict, served from Redis when warm."""
    rds = get_redis()
    key = f"report:{tenant_id}:{name}:{params}"
    try:
        hit = await rds.get(key)
        if hit:
            return orjson.loads(hit)
    except Exception:  # noqa: BLE001 — cache is best-effort, never fatal
        pass
    data = jsonable_encoder(await compute())
    try:
        await rds.set(key, orjson.dumps(data), ex=CACHE_TTL)
    except Exception:  # noqa: BLE001
        pass
    return data


# ── export helpers ───────────────────────────────────────────────────────────

def _csv_bytes(columns: list[tuple[str, str]], rows: list[dict]) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([label for _, label in columns])
    for r in rows:
        w.writerow([r.get(k, "") for k, _ in columns])
    return buf.getvalue().encode("utf-8-sig")  # BOM → Excel reads UTF-8


def _xlsx_bytes(title: str, columns: list[tuple[str, str]], rows: list[dict]) -> bytes:
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.title = title[:31] or "Report"
    ws.append([label for _, label in columns])
    for r in rows:
        ws.append([r.get(k, "") for k, _ in columns])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def _pdf_bytes(title: str, columns: list[tuple[str, str]], rows: list[dict]) -> bytes:
    from html import escape

    from weasyprint import HTML

    head = "".join(f"<th>{escape(label)}</th>" for _, label in columns)
    body = "".join(
        "<tr>" + "".join(f"<td>{escape(str(r.get(k, '')))}</td>" for k, _ in columns) + "</tr>"
        for r in rows
    )
    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>
      body {{ font-family: 'DejaVu Sans', sans-serif; font-size: 11px; color: #1c1f29; }}
      h1 {{ font-size: 16px; margin: 0 0 12px; }}
      table {{ border-collapse: collapse; width: 100%; }}
      th, td {{ border: 1px solid #d9d4c7; padding: 5px 8px; text-align: left; }}
      th {{ background: #f3efe6; }}
      .meta {{ color: #8a8676; font-size: 10px; margin-bottom: 10px; }}
    </style></head><body>
      <h1>{escape(title)}</h1>
      <div class="meta">{date.today().isoformat()} · Muddato</div>
      <table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>
    </body></html>"""
    return HTML(string=html).write_pdf()


def _export(fmt: Fmt, name: str, title: str,
            columns: list[tuple[str, str]], rows: list[dict]) -> StreamingResponse:
    if fmt == "csv":
        data, media, ext = _csv_bytes(columns, rows), "text/csv", "csv"
    elif fmt == "xlsx":
        data = _xlsx_bytes(title, columns, rows)
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        ext = "xlsx"
    else:  # pdf
        data, media, ext = _pdf_bytes(title, columns, rows), "application/pdf", "pdf"
    fname = f"{name}-{date.today().isoformat()}.{ext}"
    return StreamingResponse(
        io.BytesIO(data), media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


# ── endpoints ────────────────────────────────────────────────────────────────

@router.get("/aging")
async def report_aging(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    format: Fmt = "json",
):
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    data = await _cached(tenant.id, "aging", "v1",
                         lambda: svc.aging(db, tenant.id))
    if format == "json":
        return data
    b = data["buckets"]
    labels = {"b0_30": "0–30", "b31_60": "31–60", "b61_90": "61–90", "b90_plus": "90+"}
    rows = [{"bucket": labels[k], "count": b[k]["count"], "outstanding": b[k]["outstanding"]}
            for k in ("b0_30", "b31_60", "b61_90", "b90_plus")]
    return _export(format, "aging", "Aging report",
                   [("bucket", "Kun"), ("count", "Soni"), ("outstanding", "Qarz")], rows)


@router.get("/cashflow")
async def report_cashflow(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    granularity: Literal["day", "week", "month"] = "day",
    format: Fmt = "json",
):
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    to = date_to or date.today()
    frm = date_from or (to - timedelta(days=30))
    params = f"{frm}:{to}:{granularity}"
    data = await _cached(tenant.id, "cashflow", params,
                         lambda: svc.cashflow(db, tenant.id, date_from=frm, date_to=to,
                                              granularity=granularity))
    if format == "json":
        return data
    return _export(format, "cashflow", "Cashflow report",
                   [("period", "Sana"), ("count", "To'lovlar"), ("amount", "Summa")],
                   data["series"])


@router.get("/staff-performance")
async def report_staff(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    format: Fmt = "json",
):
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    data = await _cached(tenant.id, "staff", "v1",
                         lambda: svc.staff_performance(db, tenant.id))
    if format == "json":
        return data
    return _export(format, "staff-performance", "Sotuvchilar samaradorligi",
                   [("name", "Sotuvchi"), ("sales_count", "Sotuvlar"),
                    ("volume", "Hajm"), ("commission_rate_pct", "Stavka %"),
                    ("commission", "Komissiya")],
                   data["staff"])


@router.get("/products")
async def report_products(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    format: Fmt = "json",
):
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    data = await _cached(tenant.id, "products", "v1",
                         lambda: svc.products(db, tenant.id))
    if format == "json":
        return data
    return _export(format, "products", "Mahsulotlar bo'yicha",
                   [("brand", "Brend"), ("category", "Kategoriya"),
                    ("qty", "Soni"), ("revenue", "Tushum")],
                   data["rows"])


@router.get("/ltv")
async def report_ltv(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = Query(default=20, ge=1, le=200),
    format: Fmt = "json",
):
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    data = await _cached(tenant.id, "ltv", f"limit={limit}",
                         lambda: svc.ltv(db, tenant.id, limit=limit))
    if format == "json":
        return data
    return _export(format, "ltv", "Mijoz LTV",
                   [("name", "Mijoz"), ("phone", "Telefon"), ("contracts", "Shartnomalar"),
                    ("lifetime_value", "LTV"), ("paid", "To'langan")],
                   data["customers"])


@router.get("/margin")
async def report_margin(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    format: Fmt = "json",
):
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    data = await _cached(tenant.id, "margin", "v1",
                         lambda: svc.margin(db, tenant.id))
    if format == "json":
        return data
    rows = [{"metric": k, "value": v} for k, v in data.items()]
    return _export(format, "margin", "Margina (foyda)",
                   [("metric", "Ko'rsatkich"), ("value", "Qiymat")], rows)
