from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, tenant_context
from app.models.products import Product
from app.schemas.common import Page
from app.schemas.products import ProductIn, ProductOut, ProductUpdate
from app.services import product_service
from app.services.errors import DomainError

router = APIRouter(prefix="/tenant/products", tags=["tenant:products"])


@router.get("", response_model=Page[ProductOut])
async def list_products(
    q: str | None = None,
    category_id: uuid.UUID | None = None,
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    tenant_id, _ = ctx
    stmt = select(Product).where(Product.tenant_id == tenant_id)
    if q:
        stmt = stmt.where(func.lower(Product.name).like(f"%{q.lower()}%"))
    if category_id:
        stmt = stmt.where(Product.category_id == category_id)
    total = await session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = await session.execute(stmt.order_by(Product.created_at.desc()).limit(size).offset((page - 1) * size))
    return Page(items=list(rows.scalars()), total=total or 0, page=page, size=size)


@router.post("", response_model=ProductOut, status_code=201)
async def create_product(body: ProductIn, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                         session: AsyncSession = Depends(db_session)):
    tenant_id, p = ctx
    # Plan limit gate (server-side authoritative).
    from app.models.platform import Tenant
    from app.services import plan_service
    tenant_obj = await session.get(Tenant, tenant_id)
    try:
        await plan_service.enforce_limit(session, tenant_obj, "product")
    except plan_service.LimitError as e:
        raise HTTPException(status_code=402, detail={"code": "plan_limit_reached", "kind": e.kind, "limit": e.limit})
    try:
        return await product_service.create_product(
            session, tenant_id,
            name=body.name, category_id=body.category_id, brand_id=body.brand_id, model_id=body.model_id,
            sku=body.sku, description=body.description, base_price=body.base_price, currency=body.currency,
            image_file_id=body.image_file_id, quantity=body.quantity, dynamic_attrs=body.dynamic_attrs,
            actor_id=p.user_id or str(p.telegram_id),
        )
    except DomainError as exc:
        raise HTTPException(status_code=exc.http_status, detail=exc.message)


@router.get("/search-identity", response_model=list[ProductOut])
async def search_by_identity(value: str, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                             session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    identities = await product_service.find_by_identity(session, tenant_id, value)
    product_ids = [i.product_id for i in identities]
    if not product_ids:
        return []
    rows = await session.execute(select(Product).where(Product.id.in_(product_ids)))
    return list(rows.scalars())


@router.get("/{product_id}", response_model=ProductOut)
async def get_product(product_id: uuid.UUID, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                      session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    product = await session.get(Product, product_id)
    if not product or product.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="product not found")
    return product


@router.patch("/{product_id}", response_model=ProductOut)
async def update_product(product_id: uuid.UUID, body: ProductUpdate, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                         session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    product = await session.get(Product, product_id)
    if not product or product.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="product not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(product, k, v)
    await session.flush()
    return product
