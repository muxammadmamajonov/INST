from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, tenant_context
from app.models.platform import Tenant
from app.models.tenant import Client
from app.schemas.clients import ClientIn, ClientOut, ClientUpdate, InviteOut
from app.schemas.common import Page
from app.services import invite_service

router = APIRouter(prefix="/tenant/clients", tags=["tenant:clients"])


@router.get("", response_model=Page[ClientOut])
async def list_clients(
    q: str | None = None,
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=500),  # higher cap so selector pickers can load many
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    tenant_id, _ = ctx
    stmt = select(Client).where(Client.tenant_id == tenant_id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Client.full_name).like(like), Client.phone.like(f"%{q}%")))
    total = await session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = await session.execute(stmt.order_by(Client.created_at.desc()).limit(size).offset((page - 1) * size))
    return Page(items=list(rows.scalars()), total=total or 0, page=page, size=size)


@router.get("/risk")
async def bulk_risk(
    ids: str = "",   # comma-separated client UUIDs
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    """Bulk-compute risk for many clients in one round-trip.

    Gated by plan feature `risk_scoring`. Returns {client_id: {level, ...}}.
    """
    tenant_id, _ = ctx
    # Plan gate.
    from app.models.platform import Tenant
    from app.services import plan_service, risk_service
    tenant = await session.get(Tenant, tenant_id)
    if not plan_service.feature_gate(tenant.plan, "risk_scoring"):
        return {"items": {}, "gated": True}
    if not ids:
        return {"items": {}}
    cids = []
    for chunk in ids.split(","):
        chunk = chunk.strip()
        if not chunk:
            continue
        try:
            cids.append(uuid.UUID(chunk))
        except ValueError:
            continue
    scores = await risk_service.compute_bulk(session, tenant_id, cids)
    return {
        "items": {
            str(cid): {"level": s.level, "overdue_count": s.overdue_count,
                       "max_days_late": s.max_days_late, "unpaid": float(s.unpaid_amount),
                       "reason": s.reason}
            for cid, s in scores.items()
        },
    }


def _full_name(first: str | None, last: str | None) -> str:
    return " ".join(p for p in [(first or "").strip(), (last or "").strip()] if p).strip()


@router.post("", response_model=ClientOut, status_code=201)
async def create_client(body: ClientIn, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                        session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    # Plan limit gate (server-side authoritative).
    from app.models.platform import Tenant
    from app.services import plan_service
    tenant = await session.get(Tenant, tenant_id)
    try:
        await plan_service.enforce_limit(session, tenant, "client")
    except plan_service.LimitError as e:
        raise HTTPException(status_code=402, detail={"code": "plan_limit_reached", "kind": e.kind, "limit": e.limit})
    client = Client(
        tenant_id=tenant_id,
        first_name=body.first_name.strip(),
        last_name=(body.last_name or "").strip() or None,
        full_name=_full_name(body.first_name, body.last_name),
        phone=body.phone, notes=body.notes, status=body.status,
    )
    session.add(client)
    await session.flush()
    return client


async def _get(session: AsyncSession, tenant_id: uuid.UUID, client_id: uuid.UUID) -> Client:
    client = await session.get(Client, client_id)
    if not client or client.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="client not found")
    return client


@router.get("/{client_id}", response_model=ClientOut)
async def get_client(client_id: uuid.UUID, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                     session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    return await _get(session, tenant_id, client_id)


@router.patch("/{client_id}", response_model=ClientOut)
async def update_client(client_id: uuid.UUID, body: ClientUpdate, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                        session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    client = await _get(session, tenant_id, client_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(client, k, v)
    # Keep full_name in sync with first/last.
    if body.first_name is not None or body.last_name is not None:
        client.full_name = _full_name(client.first_name, client.last_name)
    await session.flush()
    return client


@router.post("/{client_id}/invite", response_model=InviteOut)
async def create_invite(client_id: uuid.UUID, installment_id: uuid.UUID | None = None,
                        ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                        session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    await _get(session, tenant_id, client_id)
    invite, token = await invite_service.create_invite(session, tenant_id=tenant_id, client_id=client_id, installment_id=installment_id)
    tenant = await session.get(Tenant, tenant_id)
    deep_link = invite_service.build_deep_link(tenant.bot_username or "bot", token)
    return InviteOut(invite_id=invite.id, token=token, deep_link=deep_link, expires_at=invite.expires_at)
