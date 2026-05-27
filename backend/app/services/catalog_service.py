"""Global catalog (platform-owned) + tenant catalog requests.

Tenants consume global categories/brands/models and may *request* missing ones;
only the platform owner creates global entities (section 5.5 / 6.5 / 7.3)."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from slugify import slugify
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ActorType, CatalogEntityType, CatalogRequestStatus
from app.models.catalog import (
    CatalogRequest,
    GlobalBrand,
    GlobalBrandCategory,
    GlobalCategory,
    GlobalModel,
)
from app.services import audit_service
from app.services.errors import ConflictError, NotFoundError, ValidationError


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


# --- Listing (tenant + platform read) ------------------------------------
async def list_categories(session: AsyncSession, *, active_only: bool = True) -> list[GlobalCategory]:
    stmt = select(GlobalCategory).order_by(GlobalCategory.sort_order, GlobalCategory.name)
    if active_only:
        stmt = stmt.where(GlobalCategory.is_active.is_(True))
    return list((await session.execute(stmt)).scalars())


async def list_brands(
    session: AsyncSession, *, category_id: uuid.UUID | None = None, active_only: bool = True
) -> list[GlobalBrand]:
    """List brands, optionally restricted to those linked to a category.

    Enforces the catalog hierarchy: e.g. Apple is linked to Phones/Laptops only,
    so it never appears under Cars.
    """
    stmt = select(GlobalBrand).order_by(GlobalBrand.name)
    if category_id:
        stmt = stmt.join(GlobalBrandCategory, GlobalBrandCategory.brand_id == GlobalBrand.id).where(
            GlobalBrandCategory.category_id == category_id
        )
    if active_only:
        stmt = stmt.where(GlobalBrand.is_active.is_(True))
    return list((await session.execute(stmt)).scalars())


async def brand_category_ids(session: AsyncSession, brand_id: uuid.UUID) -> list[uuid.UUID]:
    rows = await session.execute(
        select(GlobalBrandCategory.category_id).where(GlobalBrandCategory.brand_id == brand_id)
    )
    return [r[0] for r in rows]


async def set_brand_categories(session: AsyncSession, brand_id: uuid.UUID, category_ids: list[uuid.UUID]) -> None:
    """Replace the category links for a brand."""
    from sqlalchemy import delete

    await session.execute(delete(GlobalBrandCategory).where(GlobalBrandCategory.brand_id == brand_id))
    for cid in category_ids:
        session.add(GlobalBrandCategory(brand_id=brand_id, category_id=cid))
    await session.flush()


async def list_models(
    session: AsyncSession,
    *,
    brand_id: uuid.UUID | None = None,
    category_id: uuid.UUID | None = None,
    active_only: bool = True,
) -> list[GlobalModel]:
    """List models, optionally scoped by brand AND category.

    Required when a brand spans categories (Apple → Phones + Laptops + Tablets):
    without the category filter, picking "Phones → Apple" returns every Apple
    SKU, including iPads and MacBooks.
    """
    stmt = select(GlobalModel).order_by(GlobalModel.name)
    if brand_id:
        stmt = stmt.where(GlobalModel.brand_id == brand_id)
    if category_id:
        stmt = stmt.where(GlobalModel.default_category_id == category_id)
    if active_only:
        stmt = stmt.where(GlobalModel.is_active.is_(True))
    return list((await session.execute(stmt)).scalars())


# --- Platform create -----------------------------------------------------
async def create_category(session: AsyncSession, *, name: str, name_ru: str | None = None, parent_id: uuid.UUID | None = None, schema_id: uuid.UUID | None = None) -> GlobalCategory:
    cat = GlobalCategory(name=name.strip(), name_ru=name_ru, slug=_slug(name), parent_id=parent_id, schema_id=schema_id)
    session.add(cat)
    await session.flush()
    return cat


async def create_brand(session: AsyncSession, *, name: str, name_ru: str | None = None, category_ids: list[uuid.UUID] | None = None) -> GlobalBrand:
    brand = GlobalBrand(name=name.strip(), name_ru=name_ru, slug=_slug(name))
    session.add(brand)
    await session.flush()
    for cid in category_ids or []:
        session.add(GlobalBrandCategory(brand_id=brand.id, category_id=cid))
    await session.flush()
    return brand


async def update_brand(session: AsyncSession, brand: GlobalBrand, *, name: str | None = None,
                       name_ru: str | None = None, is_active: bool | None = None) -> GlobalBrand:
    if name is not None:
        brand.name = name.strip()
        brand.slug = _slug(name)
    if name_ru is not None:
        brand.name_ru = name_ru or None
    if is_active is not None:
        brand.is_active = is_active
    await session.flush()
    return brand


async def create_model(session: AsyncSession, *, brand_id: uuid.UUID, name: str, default_category_id: uuid.UUID | None = None, schema_id: uuid.UUID | None = None, variant_attributes: list | None = None) -> GlobalModel:
    if not await session.get(GlobalBrand, brand_id):
        raise NotFoundError("brand not found")
    model = GlobalModel(
        brand_id=brand_id, name=name.strip(), slug=_slug(name),
        default_category_id=default_category_id, schema_id=schema_id,
        variant_attributes=variant_attributes or [],
    )
    session.add(model)
    await session.flush()
    return model


async def update_model(session: AsyncSession, model: GlobalModel, *, name: str | None = None,
                       name_ru: str | None = None,
                       variant_attributes: list | None = None, is_active: bool | None = None) -> GlobalModel:
    if name is not None:
        model.name = name.strip()
        model.slug = _slug(name)
    if name_ru is not None:
        model.name_ru = name_ru or None
    if variant_attributes is not None:
        model.variant_attributes = variant_attributes
    if is_active is not None:
        model.is_active = is_active
    await session.flush()
    return model


def _slug(name: str) -> str:
    return slugify(name)[:160] or uuid.uuid4().hex[:8]


# --- Tenant requests -----------------------------------------------------
async def create_request(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    entity_type: CatalogEntityType,
    name: str,
    payload: dict | None = None,
    note: str | None = None,
) -> CatalogRequest:
    if not name or not name.strip():
        raise ValidationError("name is required")
    req = CatalogRequest(
        tenant_id=tenant_id,
        entity_type=entity_type,
        name=name.strip(),
        payload=payload or {},
        note=note,
        status=CatalogRequestStatus.PENDING,
    )
    session.add(req)
    await session.flush()
    return req


async def approve_request(session: AsyncSession, request: CatalogRequest, *, actor_id: str | None = None) -> CatalogRequest:
    if request.status != CatalogRequestStatus.PENDING:
        raise ConflictError("request is not pending")

    created_id: uuid.UUID
    if request.entity_type == CatalogEntityType.CATEGORY:
        entity = await create_category(session, name=request.name, name_ru=request.payload.get("name_ru"))
        created_id = entity.id
    elif request.entity_type == CatalogEntityType.BRAND:
        entity = await create_brand(session, name=request.name)
        created_id = entity.id
    elif request.entity_type == CatalogEntityType.MODEL:
        brand_id = request.payload.get("brand_id")
        if not brand_id:
            raise ValidationError("model request requires brand_id in payload")
        entity = await create_model(session, brand_id=uuid.UUID(str(brand_id)), name=request.name)
        created_id = entity.id
    else:  # pragma: no cover
        raise ValidationError("unknown entity type")

    request.status = CatalogRequestStatus.APPROVED
    request.created_entity_id = created_id
    request.reviewed_by = actor_id
    request.reviewed_at = _now()
    await session.flush()

    await audit_service.log_action(
        session, action="catalog_request.approved", actor_type=ActorType.PLATFORM_USER, actor_id=actor_id,
        tenant_id=request.tenant_id, entity_type="catalog_request", entity_id=request.id,
        new_values={"entity_type": str(request.entity_type), "created_entity_id": str(created_id)},
    )
    return request


async def reject_request(session: AsyncSession, request: CatalogRequest, *, comment: str, actor_id: str | None = None) -> CatalogRequest:
    if request.status != CatalogRequestStatus.PENDING:
        raise ConflictError("request is not pending")
    request.status = CatalogRequestStatus.REJECTED
    request.review_comment = comment
    request.reviewed_by = actor_id
    request.reviewed_at = _now()
    await session.flush()
    return request
