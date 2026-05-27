from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, require_platform
from app.core.enums import CatalogRequestStatus
from app.models.catalog import (
    CatalogRequest,
    GlobalBrand,
    GlobalCategory,
    GlobalModel,
    ProductTypeSchema,
    ProductTypeSchemaField,
)
from app.schemas.catalog import (
    BrandIn,
    BrandOut,
    CatalogRequestOut,
    CatalogRequestReview,
    CategoryIn,
    CategoryOut,
    ModelIn,
    ModelOut,
    ModelUpdate,
    ProductTypeSchemaIn,
    ProductTypeSchemaOut,
)
from app.schemas.common import Message
from app.services import catalog_service, notification_service

router = APIRouter(prefix="/platform/catalog", tags=["platform:catalog"])


# --- Categories ---
@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    return await catalog_service.list_categories(session, active_only=False)


@router.post("/categories", response_model=CategoryOut, status_code=201)
async def create_category(body: CategoryIn, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    return await catalog_service.create_category(session, name=body.name, name_ru=body.name_ru, parent_id=body.parent_id, schema_id=body.schema_id)


@router.get("/categories/{category_id}")
async def category_detail(category_id: uuid.UUID, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    cat = await session.get(GlobalCategory, category_id)
    if not cat:
        raise HTTPException(status_code=404, detail="category not found")
    brands = await catalog_service.list_brands(session, category_id=category_id, active_only=False)
    schema = await session.get(ProductTypeSchema, cat.schema_id) if cat.schema_id else None
    return {
        "id": str(cat.id), "name": cat.name, "name_ru": cat.name_ru, "slug": cat.slug,
        "is_active": cat.is_active,
        "schema": {"id": str(schema.id), "name": schema.name, "fields": [
            {"field_key": f.field_key, "field_label": f.field_label, "field_type": str(f.field_type),
             "required": f.required, "is_identity": f.is_identity} for f in schema.fields]} if schema else None,
        "brands": [{"id": str(b.id), "name": b.name} for b in brands],
    }


@router.patch("/categories/{category_id}", response_model=CategoryOut)
async def update_category(category_id: uuid.UUID, body: CategoryIn, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    cat = await session.get(GlobalCategory, category_id)
    if not cat:
        raise HTTPException(status_code=404, detail="category not found")
    if body.name:
        cat.name = body.name.strip()
    if body.name_ru is not None:
        cat.name_ru = body.name_ru
    if body.schema_id is not None:
        cat.schema_id = body.schema_id
    await session.flush()
    return cat


@router.delete("/categories/{category_id}", response_model=Message)
async def delete_category(category_id: uuid.UUID, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    cat = await session.get(GlobalCategory, category_id)
    if not cat:
        raise HTTPException(status_code=404, detail="category not found")
    await session.delete(cat)
    return Message(message="deleted")


# --- Brands ---
@router.get("/brands", response_model=list[BrandOut])
async def list_brands(category_id: uuid.UUID | None = None, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    return await catalog_service.list_brands(session, category_id=category_id, active_only=False)


@router.post("/brands", response_model=BrandOut, status_code=201)
async def create_brand(body: BrandIn, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    return await catalog_service.create_brand(session, name=body.name, name_ru=body.name_ru, category_ids=body.category_ids)


@router.get("/brands/{brand_id}")
async def brand_detail(brand_id: uuid.UUID, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    brand = await session.get(GlobalBrand, brand_id)
    if not brand:
        raise HTTPException(status_code=404, detail="brand not found")
    cat_ids = await catalog_service.brand_category_ids(session, brand_id)
    models = await catalog_service.list_models(session, brand_id=brand_id, active_only=False)
    return {
        "id": str(brand.id), "name": brand.name, "slug": brand.slug, "is_active": brand.is_active,
        "category_ids": [str(c) for c in cat_ids],
        "models": [{"id": str(m.id), "name": m.name} for m in models],
    }


@router.patch("/brands/{brand_id}")
async def update_brand(brand_id: uuid.UUID, body: BrandIn, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    brand = await session.get(GlobalBrand, brand_id)
    if not brand:
        raise HTTPException(status_code=404, detail="brand not found")
    if body.name:
        brand.name = body.name.strip()
    if body.name_ru is not None:
        brand.name_ru = body.name_ru or None
    await catalog_service.set_brand_categories(session, brand_id, body.category_ids)
    return {"ok": True}


@router.delete("/brands/{brand_id}", response_model=Message)
async def delete_brand(brand_id: uuid.UUID, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    brand = await session.get(GlobalBrand, brand_id)
    if not brand:
        raise HTTPException(status_code=404, detail="brand not found")
    await session.delete(brand)  # cascades to its models
    return Message(message="deleted")


# --- Models (full CRUD + variants) ---
@router.get("/models", response_model=list[ModelOut])
async def list_models(
    brand_id: uuid.UUID | None = None,
    category_id: uuid.UUID | None = None,
    session: AsyncSession = Depends(db_session),
    _: Principal = Depends(require_platform),
):
    return await catalog_service.list_models(
        session, brand_id=brand_id, category_id=category_id, active_only=False,
    )


@router.post("/models", response_model=ModelOut, status_code=201)
async def create_model(body: ModelIn, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    m = await catalog_service.create_model(
        session, brand_id=body.brand_id, name=body.name, default_category_id=body.default_category_id,
        schema_id=body.schema_id, variant_attributes=[v.model_dump() for v in body.variant_attributes])
    if body.name_ru:
        m.name_ru = body.name_ru
        await session.flush()
    return m


@router.get("/models/{model_id}", response_model=ModelOut)
async def get_model(model_id: uuid.UUID, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    model = await session.get(GlobalModel, model_id)
    if not model:
        raise HTTPException(status_code=404, detail="model not found")
    return model


@router.patch("/models/{model_id}", response_model=ModelOut)
async def update_model(model_id: uuid.UUID, body: ModelUpdate, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    model = await session.get(GlobalModel, model_id)
    if not model:
        raise HTTPException(status_code=404, detail="model not found")
    va = [v.model_dump() for v in body.variant_attributes] if body.variant_attributes is not None else None
    return await catalog_service.update_model(session, model, name=body.name, name_ru=body.name_ru, variant_attributes=va, is_active=body.is_active)


@router.delete("/models/{model_id}", response_model=Message)
async def delete_model(model_id: uuid.UUID, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    model = await session.get(GlobalModel, model_id)
    if not model:
        raise HTTPException(status_code=404, detail="model not found")
    await session.delete(model)
    return Message(message="deleted")


# --- Product type schemas (dynamic attributes) ---
@router.get("/schemas", response_model=list[ProductTypeSchemaOut])
async def list_schemas(session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    rows = await session.execute(select(ProductTypeSchema).order_by(ProductTypeSchema.name))
    return list(rows.scalars())


@router.post("/schemas", response_model=ProductTypeSchemaOut, status_code=201)
async def create_schema(body: ProductTypeSchemaIn, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    schema = ProductTypeSchema(name=body.name, code=body.code, description=body.description)
    session.add(schema)
    await session.flush()
    for f in body.fields:
        session.add(ProductTypeSchemaField(schema_id=schema.id, **f.model_dump()))
    await session.flush()
    await session.refresh(schema)
    return schema


# --- Tenant catalog requests ---
@router.get("/requests", response_model=list[CatalogRequestOut])
async def list_requests(status: CatalogRequestStatus | None = None, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    stmt = select(CatalogRequest).order_by(CatalogRequest.created_at.desc())
    if status:
        stmt = stmt.where(CatalogRequest.status == status)
    return list((await session.execute(stmt)).scalars())


@router.post("/requests/{request_id}/approve", response_model=CatalogRequestOut)
async def approve_request(request_id: uuid.UUID, session: AsyncSession = Depends(db_session), p: Principal = Depends(require_platform)):
    req = await session.get(CatalogRequest, request_id)
    if not req:
        raise HTTPException(status_code=404, detail="request not found")
    req = await catalog_service.approve_request(session, req, actor_id=p.user_id or str(p.telegram_id))
    return req


@router.post("/requests/{request_id}/reject", response_model=CatalogRequestOut)
async def reject_request(request_id: uuid.UUID, body: CatalogRequestReview, session: AsyncSession = Depends(db_session), p: Principal = Depends(require_platform)):
    req = await session.get(CatalogRequest, request_id)
    if not req:
        raise HTTPException(status_code=404, detail="request not found")
    return await catalog_service.reject_request(session, req, comment=body.comment or "", actor_id=p.user_id or str(p.telegram_id))
