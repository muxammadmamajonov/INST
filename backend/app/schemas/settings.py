from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any

from pydantic import BaseModel

from app.core.enums import Currency
from app.schemas.common import ORMModel


class PlatformSettingsUpdate(BaseModel):
    values: dict[str, Any]


class CardIn(BaseModel):
    title: str | None = None
    card_number: str
    card_holder: str | None = None
    card_type: str | None = None  # uzcard | humo | visa | mastercard | unionpay
    bank: str | None = None
    currency: Currency = Currency.UZS
    is_active: bool = True
    is_default: bool = False


class CardOut(ORMModel):
    id: uuid.UUID
    title: str | None
    card_last4: str | None
    card_holder: str | None
    card_type: str | None
    bank: str | None
    currency: Currency
    is_active: bool


class TenantCardOut(CardOut):
    is_default: bool


class TenantSettingsUpdate(BaseModel):
    business_name: str | None = None
    welcome_text: str | None = None
    support_contact: str | None = None
    language: str | None = None
    allowed_currencies: list[str] | None = None
    default_currency: Currency | None = None
    default_annual_percent: Decimal | None = None
    reminder_days_before: list[int] | None = None
    overdue_repeat_days: int | None = None
    reminder_templates: dict | None = None


class TenantSettingsOut(ORMModel):
    tenant_id: uuid.UUID
    business_name: str | None
    welcome_text: str | None
    support_contact: str | None
    language: str
    allowed_currencies: list
    default_currency: Currency
    default_annual_percent: Decimal
    reminder_days_before: list
    overdue_repeat_days: int
    reminder_templates: dict
