"""Tenant products + searchable identity values (IMEI/VIN/serial...)."""
from __future__ import annotations

import uuid
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import Currency, ProductStatus, UniquenessScope
from app.db.base import Base, TimestampMixin, UUIDPkMixin, tenant_fk
from app.db.types import JSONB, Money


def _enum(e):
    return Enum(e, native_enum=False, length=40, validate_strings=True)


class Product(Base, UUIDPkMixin, TimestampMixin):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("tenant_id", "sku", name="uq_product_tenant_sku"),
        Index("ix_products_tenant_status", "tenant_id", "status"),
    )

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    name: Mapped[str] = mapped_column(String(255))
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("global_categories.id"), index=True
    )
    brand_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("global_brands.id"))
    model_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("global_models.id"))
    sku: Mapped[str | None] = mapped_column(String(80))
    description: Mapped[str | None] = mapped_column(Text)
    base_price: Mapped[Decimal] = mapped_column(Money, default=0)
    currency: Mapped[Currency] = mapped_column(_enum(Currency), default=Currency.UZS)
    image_file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id"))
    status: Mapped[ProductStatus] = mapped_column(
        _enum(ProductStatus), default=ProductStatus.AVAILABLE
    )
    quantity: Mapped[int] = mapped_column(Integer, default=1)

    # Flexible, schema-driven attributes (color, storage, RAM, etc.)
    dynamic_attrs: Mapped[dict] = mapped_column(JSONB, default=dict)


class ProductIdentityValue(Base, UUIDPkMixin, TimestampMixin):
    """Critical unique identifiers extracted from dynamic_attrs for fast search
    + uniqueness enforcement (IMEI, VIN, serial, technical-passport number)."""

    __tablename__ = "product_identity_values"
    __table_args__ = (
        # Tenant-wide uniqueness per identity field (the common IMEI/VIN case).
        UniqueConstraint(
            "tenant_id", "field_key", "value_norm", name="uq_identity_tenant_field_value"
        ),
        Index("ix_identity_search", "tenant_id", "field_key", "value_norm"),
    )

    tenant_id: Mapped[uuid.UUID] = tenant_fk()
    product_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), index=True
    )
    field_key: Mapped[str] = mapped_column(String(80))
    value: Mapped[str] = mapped_column(String(255))
    value_norm: Mapped[str] = mapped_column(String(255))  # normalized (upper/trim)
    category_id: Mapped[uuid.UUID | None] = mapped_column(String(36))
    uniqueness_scope: Mapped[UniquenessScope] = mapped_column(
        _enum(UniquenessScope), default=UniquenessScope.TENANT
    )
