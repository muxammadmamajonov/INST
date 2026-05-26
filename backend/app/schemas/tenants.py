from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel

from app.core.enums import BotStatus, Currency, TenantStatus
from app.schemas.common import ORMModel


class TenantOut(ORMModel):
    id: uuid.UUID
    business_name: str
    slug: str | None
    owner_telegram_id: int | None
    owner_full_name: str | None
    owner_phone: str | None
    bot_username: str | None
    bot_status: BotStatus
    plan_id: uuid.UUID | None
    status: TenantStatus
    balance: Decimal
    billing_currency: Currency
    ads_enabled: bool
    language: str
    demo_expires_at: datetime | None
    next_billing_at: datetime | None
    activated_at: datetime | None
    created_at: datetime


class TenantStatusIn(BaseModel):
    status: TenantStatus
    reason: str | None = None


class TenantPlanIn(BaseModel):
    plan_id: uuid.UUID


class BalanceAdjustIn(BaseModel):
    amount: Decimal
    note: str | None = None


class BillingTxnOut(ORMModel):
    id: uuid.UUID
    type: str
    amount: Decimal
    currency: Currency
    balance_after: Decimal
    note: str | None
    created_at: datetime


class DirectMessageIn(BaseModel):
    text: str
