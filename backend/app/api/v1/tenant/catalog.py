"""Tenant-facing catalog: browse global entities, resolve dynamic schema, and
request missing entries (created globally only after platform approval)."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, tenant_context
from app.models.catalog import CatalogRequest
from app.schemas.catalog import (
    BrandOut,
    CatalogRequestIn,
    CatalogRequestOut,
    CategoryOut,
    ModelOut,
    ProductTypeSchemaOut,
)
from app.services import catalog_service, product_service

router = APIRouter(prefix="/tenant/catalog", tags=["tenant:catalog"])


@router.get("/categories", response_model=list[CategoryOut])
async def categories(_ctx=Depends(tenant_context), session: AsyncSession = Depends(db_session)):
    return await catalog_service.list_categories(session)


@router.get("/brands", response_model=list[BrandOut])
async def brands(category_id: uuid.UUID | None = None, _ctx=Depends(tenant_context), session: AsyncSession = Depends(db_session)):
    return await catalog_service.list_brands(session, category_id=category_id)


@router.get("/models", response_model=list[ModelOut])
async def models(
    brand_id: uuid.UUID | None = None,
    category_id: uuid.UUID | None = None,
    _ctx=Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
):
    return await catalog_service.list_models(session, brand_id=brand_id, category_id=category_id)


@router.get("/schema", response_model=ProductTypeSchemaOut | None)
async def resolve_schema(category_id: uuid.UUID | None = None, model_id: uuid.UUID | None = None,
                         _ctx=Depends(tenant_context), session: AsyncSession = Depends(db_session)):
    """Return the dynamic-field schema for the selected category/model so the
    frontend can render the right product form."""
    return await product_service.resolve_schema(session, category_id=category_id, model_id=model_id)


@router.get("/requests", response_model=list[CatalogRequestOut])
async def my_requests(ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                      session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    rows = await session.execute(
        select(CatalogRequest).where(CatalogRequest.tenant_id == tenant_id).order_by(CatalogRequest.created_at.desc())
    )
    return list(rows.scalars())


@router.post("/requests", response_model=CatalogRequestOut, status_code=201)
async def create_request(body: CatalogRequestIn, ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
                         session: AsyncSession = Depends(db_session)):
    tenant_id, _ = ctx
    return await catalog_service.create_request(
        session, tenant_id=tenant_id, entity_type=body.entity_type, name=body.name,
        payload=body.payload, note=body.note,
    )
