from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from app.core.enums import CatalogEntityType, SchemaFieldType, UniquenessScope
from app.schemas.common import ORMModel


class CategoryIn(BaseModel):
    name: str
    name_ru: str | None = None
    parent_id: uuid.UUID | None = None
    schema_id: uuid.UUID | None = None


class CategoryOut(ORMModel):
    id: uuid.UUID
    name: str
    name_ru: str | None
    slug: str
    parent_id: uuid.UUID | None
    schema_id: uuid.UUID | None
    is_active: bool


class BrandIn(BaseModel):
    name: str
    name_ru: str | None = None
    category_ids: list[uuid.UUID] = []


class BrandUpdate(BaseModel):
    name: str | None = None
    name_ru: str | None = None
    is_active: bool | None = None


class BrandOut(ORMModel):
    id: uuid.UUID
    name: str
    name_ru: str | None = None
    slug: str
    is_active: bool


class VariantAxis(BaseModel):
    key: str
    label: str
    values: list[str] = []


class ModelIn(BaseModel):
    brand_id: uuid.UUID
    name: str
    name_ru: str | None = None
    default_category_id: uuid.UUID | None = None
    schema_id: uuid.UUID | None = None
    variant_attributes: list[VariantAxis] = []


class ModelUpdate(BaseModel):
    name: str | None = None
    name_ru: str | None = None
    variant_attributes: list[VariantAxis] | None = None
    is_active: bool | None = None


class ModelOut(ORMModel):
    id: uuid.UUID
    brand_id: uuid.UUID
    name: str
    name_ru: str | None = None
    slug: str
    default_category_id: uuid.UUID | None
    schema_id: uuid.UUID | None
    is_active: bool
    variant_attributes: list = []


class SchemaFieldIn(BaseModel):
    field_key: str
    field_label: str
    field_label_ru: str | None = None
    field_type: SchemaFieldType = SchemaFieldType.TEXT
    required: bool = False
    options: list = []
    validation: dict = {}
    placeholder: str | None = None
    help_text: str | None = None
    display_order: int = 0
    uniqueness_scope: UniquenessScope = UniquenessScope.NONE
    is_identity: bool = False


class SchemaFieldOut(SchemaFieldIn, ORMModel):
    id: uuid.UUID


class ProductTypeSchemaIn(BaseModel):
    name: str
    code: str
    description: str | None = None
    fields: list[SchemaFieldIn] = []


class ProductTypeSchemaOut(ORMModel):
    id: uuid.UUID
    name: str
    code: str
    description: str | None
    is_active: bool
    fields: list[SchemaFieldOut] = []


class CatalogRequestIn(BaseModel):
    entity_type: CatalogEntityType
    name: str
    payload: dict = {}
    note: str | None = None


class CatalogRequestReview(BaseModel):
    comment: str | None = None


class CatalogRequestOut(ORMModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    entity_type: CatalogEntityType
    name: str
    payload: dict
    note: str | None
    status: str
    review_comment: str | None
    created_entity_id: uuid.UUID | None
    created_at: datetime
