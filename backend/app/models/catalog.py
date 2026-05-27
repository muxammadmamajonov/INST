"""Global catalog (platform-owned) + dynamic product-type schemas + requests."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import (
    CatalogEntityType,
    CatalogRequestStatus,
    SchemaFieldType,
    UniquenessScope,
)
from app.db.base import Base, TimestampMixin, UUIDPkMixin
from app.db.types import JSONB


def _enum(e):
    return Enum(e, native_enum=False, length=40, validate_strings=True)


class ProductTypeSchema(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "product_type_schemas"

    name: Mapped[str] = mapped_column(String(120))
    code: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    description: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    fields: Mapped[list["ProductTypeSchemaField"]] = relationship(
        back_populates="schema",
        cascade="all, delete-orphan",
        order_by="ProductTypeSchemaField.display_order",
        lazy="selectin",
    )


class ProductTypeSchemaField(Base, UUIDPkMixin):
    __tablename__ = "product_type_schema_fields"
    __table_args__ = (UniqueConstraint("schema_id", "field_key", name="uq_schema_field_key"),)

    schema_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("product_type_schemas.id", ondelete="CASCADE"), index=True
    )
    field_key: Mapped[str] = mapped_column(String(80))
    field_label: Mapped[str] = mapped_column(String(160))
    field_label_ru: Mapped[str | None] = mapped_column(String(160))
    field_type: Mapped[SchemaFieldType] = mapped_column(_enum(SchemaFieldType))
    required: Mapped[bool] = mapped_column(Boolean, default=False)
    options: Mapped[list] = mapped_column(JSONB, default=list)        # for select
    validation: Mapped[dict] = mapped_column(JSONB, default=dict)     # regex/min/max
    placeholder: Mapped[str | None] = mapped_column(String(160))
    help_text: Mapped[str | None] = mapped_column(String(255))
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    uniqueness_scope: Mapped[UniquenessScope] = mapped_column(
        _enum(UniquenessScope), default=UniquenessScope.NONE
    )
    # Identity fields (IMEI/VIN/serial) are mirrored into product_identity_values
    # for fast search + uniqueness enforcement.
    is_identity: Mapped[bool] = mapped_column(Boolean, default=False)

    schema: Mapped[ProductTypeSchema] = relationship(back_populates="fields")


class GlobalCategory(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "global_categories"

    name: Mapped[str] = mapped_column(String(160))
    name_ru: Mapped[str | None] = mapped_column(String(160))
    slug: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("global_categories.id", ondelete="SET NULL")
    )
    schema_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("product_type_schemas.id", ondelete="SET NULL")
    )
    icon: Mapped[str | None] = mapped_column(String(60))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    schema: Mapped[ProductTypeSchema | None] = relationship(lazy="joined")


class GlobalBrand(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "global_brands"

    name: Mapped[str] = mapped_column(String(160))
    name_ru: Mapped[str | None] = mapped_column(String(160))
    slug: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)


class GlobalModel(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "global_models"

    brand_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("global_brands.id", ondelete="CASCADE"), index=True
    )
    default_category_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("global_categories.id", ondelete="SET NULL")
    )
    schema_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("product_type_schemas.id", ondelete="SET NULL")
    )
    name: Mapped[str] = mapped_column(String(160))
    name_ru: Mapped[str | None] = mapped_column(String(160))
    slug: Mapped[str] = mapped_column(String(180), index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)

    # Variant axes for this model, e.g.
    #   [{"key":"color","label":"Color","values":["Black","Blue"]},
    #    {"key":"storage","label":"Storage","values":["128GB","256GB"]},
    #    {"key":"region","label":"Region","values":["LL/A","ZP/A"]}]
    variant_attributes: Mapped[list] = mapped_column(JSONB, default=list)

    schema: Mapped[ProductTypeSchema | None] = relationship(lazy="joined")


class GlobalBrandCategory(Base):
    __tablename__ = "global_brand_categories"

    brand_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("global_brands.id", ondelete="CASCADE"), primary_key=True
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("global_categories.id", ondelete="CASCADE"), primary_key=True
    )


class CatalogRequest(Base, UUIDPkMixin, TimestampMixin):
    """Tenant requests for missing category/brand/model — reviewed by platform."""

    __tablename__ = "catalog_requests"

    tenant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), index=True
    )
    entity_type: Mapped[CatalogEntityType] = mapped_column(_enum(CatalogEntityType))
    name: Mapped[str] = mapped_column(String(200))
    payload: Mapped[dict] = mapped_column(JSONB, default=dict)  # parent brand/category hints
    note: Mapped[str | None] = mapped_column(Text)
    status: Mapped[CatalogRequestStatus] = mapped_column(
        _enum(CatalogRequestStatus), default=CatalogRequestStatus.PENDING, index=True
    )
    reviewed_by: Mapped[str | None] = mapped_column(String(64))
    review_comment: Mapped[str | None] = mapped_column(Text)
    created_entity_id: Mapped[uuid.UUID | None] = mapped_column(String(36))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
