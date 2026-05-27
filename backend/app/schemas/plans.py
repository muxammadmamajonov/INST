from __future__ import annotations

import uuid
from decimal import Decimal

from pydantic import BaseModel

from app.core.enums import AnalyticsLevel, Currency
from app.schemas.common import ORMModel


class PlanIn(BaseModel):
    name: str
    slug: str | None = None
    description: str | None = None
    price: Decimal = Decimal(0)
    currency: Currency = Currency.UZS
    billing_period_days: int = 30
    demo_available: bool = False
    demo_days: int = 1
    client_limit: int | None = None
    active_installment_limit: int | None = None
    product_limit: int | None = None
    admin_limit: int | None = None
    storage_limit_mb: int | None = None
    broadcast_enabled: bool = False
    analytics_level: AnalyticsLevel = AnalyticsLevel.BASIC
    platform_ads_enabled: bool = False
    features: dict = {}
    is_active: bool = True
    sort_order: int = 0


class PlanUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    price: Decimal | None = None
    currency: Currency | None = None
    billing_period_days: int | None = None
    demo_available: bool | None = None
    demo_days: int | None = None
    client_limit: int | None = None
    active_installment_limit: int | None = None
    product_limit: int | None = None
    admin_limit: int | None = None
    storage_limit_mb: int | None = None
    broadcast_enabled: bool | None = None
    analytics_level: AnalyticsLevel | None = None
    platform_ads_enabled: bool | None = None
    features: dict | None = None
    is_active: bool | None = None
    sort_order: int | None = None


class PlanOut(ORMModel):
    id: uuid.UUID
    name: str
    name_ru: str | None = None
    slug: str
    description: str | None
    description_ru: str | None = None
    price: Decimal
    currency: Currency
    billing_period_days: int
    demo_available: bool
    demo_days: int
    client_limit: int | None
    active_installment_limit: int | None
    product_limit: int | None
    admin_limit: int | None
    storage_limit_mb: int | None
    broadcast_enabled: bool
    analytics_level: AnalyticsLevel
    platform_ads_enabled: bool
    features: dict
    is_active: bool
    sort_order: int
