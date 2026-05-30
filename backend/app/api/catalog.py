"""Global product catalog endpoints.

Read endpoints (`GET /catalog/…`) are **public** — anyone (even unauthenticated
tenant signup flows) needs to see what models exist.

Write endpoints (`POST/PATCH/DELETE`) are platform-admin only.
"""
from __future__ import annotations

import secrets as pysecrets
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import current_user
from app.db import get_db
from app.models import CatalogBrand, CatalogCategory, CatalogModel, User
from app.models.enums import PlatformRole

router = APIRouter(prefix="/catalog", tags=["catalog"])


def _require_platform_admin(user: User) -> None:
    if user.platform_role not in (PlatformRole.super_admin, PlatformRole.support):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "platform_admin_only")


# ── media upload → archive.org (IAS3) ────────────────────────────────────────
# Uploads a single image to archive.org and returns its permanent public URL.
# The S3 secret lives only in settings (a Fly secret) — never the client.
_IMG_EXT = {
    "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg",
    "image/webp": "webp", "image/svg+xml": "svg", "image/gif": "gif",
}
_MAX_IMAGE_BYTES = 5 * 1024 * 1024


@router.post("/upload-image")
async def upload_image(
    user: Annotated[User, Depends(current_user)],
    file: Annotated[UploadFile, File()],
) -> dict:
    _require_platform_admin(user)
    from app.config import settings

    access, secret = settings.archive_s3_access, settings.archive_s3_secret
    if not access or not secret:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "media_upload_not_configured")

    ct = (file.content_type or "").lower()
    if ct not in _IMG_EXT:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "unsupported_image_type")
    data = await file.read()
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "empty_file")
    if len(data) > _MAX_IMAGE_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "file_too_large")

    ident = f"muddato-img-{pysecrets.token_hex(6)}"
    fname = f"image.{_IMG_EXT[ct]}"
    put_url = f"https://s3.us.archive.org/{ident}/{fname}"
    headers = {
        "authorization": f"LOW {access}:{secret}",
        "x-amz-auto-make-bucket": "1",
        "x-archive-meta-mediatype": "image",
        "x-archive-meta-collection": "opensource_media",
        "x-archive-meta-title": ident,
        "content-type": ct,
    }
    try:
        async with httpx.AsyncClient(timeout=90) as client:
            r = await client.put(put_url, content=data, headers=headers)
    except httpx.HTTPError:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "upload_transport_error") from None
    if r.status_code not in (200, 201):
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"upload_failed_{r.status_code}")
    return {"url": f"https://archive.org/download/{ident}/{fname}"}


# ── public reads ─────────────────────────────────────────────────────────────

def _category_dict(c: CatalogCategory, brand_count: int = 0) -> dict:
    return {
        "id":         str(c.id),
        "slug":       c.slug,
        "name_uz":    c.name_uz,
        "name_ru":    c.name_ru,
        "icon_key":   c.icon_key,
        "icon_emoji": c.icon_emoji,
        "icon_url":   c.icon_url,
        "attribute_schema":  c.attribute_schema or [],
        "identifier_schema": c.identifier_schema or [],
        "sort_order": c.sort_order,
        "is_active":  c.is_active,
        "brand_count": brand_count,
    }


def _brand_dict(b: CatalogBrand, model_count: int = 0) -> dict:
    return {
        "id":          str(b.id),
        "category_id": str(b.category_id),
        "slug":        b.slug,
        "name":        b.name,
        "logo_url":    b.logo_url,
        "sort_order":  b.sort_order,
        "is_active":   b.is_active,
        "model_count": model_count,
    }


def _model_dict(m: CatalogModel) -> dict:
    return {
        "id":                  str(m.id),
        "brand_id":            str(m.brand_id),
        "slug":                m.slug,
        "name":                m.name,
        "release_year":        m.release_year,
        "image_url":           m.image_url,
        "attributes_template": m.attributes_template or {},
        "suggested_price":     m.suggested_price,
        "sort_order":          m.sort_order,
        "is_active":           m.is_active,
        "status":              m.status,
        "tenant_id":           str(m.tenant_id) if m.tenant_id else None,
    }


@router.get("/categories")
async def list_categories(db: Annotated[AsyncSession, Depends(get_db)]) -> list[dict]:
    """Categories + their brand counts in a single round-trip."""
    rows = (await db.execute(
        select(
            CatalogCategory,
            func.count(CatalogBrand.id).label("brand_count"),
        )
        .outerjoin(CatalogBrand, CatalogBrand.category_id == CatalogCategory.id)
        .where(CatalogCategory.is_active.is_(True))
        .group_by(CatalogCategory.id)
        .order_by(CatalogCategory.sort_order, CatalogCategory.name_uz)
    )).all()
    return [_category_dict(c, brand_count=int(cnt or 0)) for (c, cnt) in rows]


@router.get("/categories/{slug}/brands")
async def list_brands_for_category(
    slug: str,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[dict]:
    cat = (await db.execute(select(CatalogCategory).where(CatalogCategory.slug == slug))).scalar_one_or_none()
    if cat is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "category_not_found")
    rows = (await db.execute(
        select(
            CatalogBrand,
            func.count(CatalogModel.id).label("model_count"),
        )
        .outerjoin(CatalogModel, CatalogModel.brand_id == CatalogBrand.id)
        .where(CatalogBrand.category_id == cat.id, CatalogBrand.is_active.is_(True))
        .group_by(CatalogBrand.id)
        .order_by(CatalogBrand.sort_order, CatalogBrand.name)
    )).all()
    return [_brand_dict(b, model_count=int(cnt or 0)) for (b, cnt) in rows]


@router.get("/brands/{brand_id}/models")
async def list_models_for_brand(
    brand_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[dict]:
    rows = (await db.execute(
        select(CatalogModel).where(
            CatalogModel.brand_id == brand_id,
            CatalogModel.is_active.is_(True),
        ).order_by(CatalogModel.sort_order, CatalogModel.name)
    )).scalars().all()
    return [_model_dict(m) for m in rows]


@router.get("/models/{model_id}")
async def get_model(
    model_id: UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    m = (await db.execute(select(CatalogModel).where(CatalogModel.id == model_id))).scalar_one_or_none()
    if m is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "model_not_found")
    return _model_dict(m)


# ── platform-admin writes ────────────────────────────────────────────────────

class CategoryIn(BaseModel):
    slug:       str = Field(min_length=2, max_length=48, pattern=r"^[a-z0-9-]+$")
    name_uz:    str = Field(min_length=1, max_length=80)
    name_ru:    str = Field(min_length=1, max_length=80)
    icon_key:   str | None = None
    icon_emoji: str | None = Field(default=None, max_length=16)
    icon_url:   str | None = Field(default=None, max_length=500)
    attribute_schema:  list = Field(default_factory=list)
    identifier_schema: list = Field(default_factory=list)
    sort_order: int = 100
    is_active:  bool = True


class BrandIn(BaseModel):
    category_id: UUID
    slug:        str = Field(min_length=2, max_length=48, pattern=r"^[a-z0-9-]+$")
    name:        str = Field(min_length=1, max_length=80)
    logo_url:    str | None = None
    sort_order:  int = 100
    is_active:   bool = True


class ModelIn(BaseModel):
    brand_id:            UUID
    slug:                str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    name:                str = Field(min_length=1, max_length=120)
    release_year:        int | None = None
    image_url:           str | None = None
    attributes_template: dict = Field(default_factory=dict)
    suggested_price:     int | None = None
    sort_order:          int = 100
    is_active:           bool = True


@router.post("/categories", status_code=status.HTTP_201_CREATED)
async def create_category(
    body: CategoryIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform_admin(user)
    cat = CatalogCategory(**body.model_dump())
    db.add(cat)
    await db.commit()
    await db.refresh(cat)
    return _category_dict(cat)


@router.patch("/categories/{cat_id}")
async def update_category(
    cat_id: UUID,
    body: CategoryIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform_admin(user)
    cat = (await db.execute(select(CatalogCategory).where(CatalogCategory.id == cat_id))).scalar_one_or_none()
    if cat is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "category_not_found")
    for k, v in body.model_dump().items():
        setattr(cat, k, v)
    await db.commit()
    await db.refresh(cat)
    return _category_dict(cat)


@router.delete("/categories/{cat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(
    cat_id: UUID,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    _require_platform_admin(user)
    cat = (await db.execute(select(CatalogCategory).where(CatalogCategory.id == cat_id))).scalar_one_or_none()
    if cat is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "category_not_found")
    await db.delete(cat)
    await db.commit()


@router.post("/brands", status_code=status.HTTP_201_CREATED)
async def create_brand(
    body: BrandIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform_admin(user)
    b = CatalogBrand(**body.model_dump())
    db.add(b)
    await db.commit()
    await db.refresh(b)
    return _brand_dict(b)


@router.patch("/brands/{brand_id}")
async def update_brand(
    brand_id: UUID,
    body: BrandIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform_admin(user)
    b = (await db.execute(select(CatalogBrand).where(CatalogBrand.id == brand_id))).scalar_one_or_none()
    if b is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "brand_not_found")
    for k, v in body.model_dump().items():
        setattr(b, k, v)
    await db.commit()
    await db.refresh(b)
    return _brand_dict(b)


@router.delete("/brands/{brand_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_brand(
    brand_id: UUID,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    _require_platform_admin(user)
    b = (await db.execute(select(CatalogBrand).where(CatalogBrand.id == brand_id))).scalar_one_or_none()
    if b is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "brand_not_found")
    await db.delete(b)
    await db.commit()


@router.post("/models", status_code=status.HTTP_201_CREATED)
async def create_model(
    body: ModelIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform_admin(user)
    m = CatalogModel(**body.model_dump())
    db.add(m)
    await db.commit()
    await db.refresh(m)
    return _model_dict(m)


@router.patch("/models/{model_id}")
async def update_model(
    model_id: UUID,
    body: ModelIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform_admin(user)
    m = (await db.execute(select(CatalogModel).where(CatalogModel.id == model_id))).scalar_one_or_none()
    if m is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "model_not_found")
    for k, v in body.model_dump().items():
        setattr(m, k, v)
    await db.commit()
    await db.refresh(m)
    return _model_dict(m)


@router.delete("/models/{model_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_model(
    model_id: UUID,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    _require_platform_admin(user)
    m = (await db.execute(select(CatalogModel).where(CatalogModel.id == model_id))).scalar_one_or_none()
    if m is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "model_not_found")
    await db.delete(m)
    await db.commit()
