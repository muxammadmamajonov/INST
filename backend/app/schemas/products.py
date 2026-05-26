from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.core.enums import Currency, ProductStatus
from app.schemas.common import ORMModel


class ProductIn(BaseModel):
    # `model_id` would otherwise collide with pydantic's protected "model_" namespace.
    model_config = ConfigDict(protected_namespaces=())
    name: str
    category_id: uuid.UUID | None = None
    brand_id: uuid.UUID | None = None
    model_id: uuid.UUID | None = None
    sku: str | None = None
    description: str | None = None
    base_price: Decimal = Decimal(0)
    currency: Currency = Currency.UZS
    image_file_id: uuid.UUID | None = None
    quantity: int = 1
    dynamic_attrs: dict[str, Any] = {}


class ProductUpdate(BaseModel):
    name: str | None = None
    sku: str | None = None
    description: str | None = None
    base_price: Decimal | None = None
    status: ProductStatus | None = None
    quantity: int | None = None
    dynamic_attrs: dict[str, Any] | None = None


class ProductOut(ORMModel):
    model_config = ConfigDict(from_attributes=True, protected_namespaces=())
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    category_id: uuid.UUID | None
    brand_id: uuid.UUID | None
    model_id: uuid.UUID | None
    sku: str | None
    description: str | None
    base_price: Decimal
    currency: Currency
    status: ProductStatus
    quantity: int
    dynamic_attrs: dict
    created_at: datetime
