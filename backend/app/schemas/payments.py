from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel

from app.core.enums import ClientPaymentStatus, Currency, PaymentMethod, PlatformPaymentStatus
from app.schemas.common import ORMModel


# --- Client payments (tenant side) ---
class ManualPaymentIn(BaseModel):
    client_id: uuid.UUID
    installment_id: uuid.UUID | None = None
    amount: Decimal
    currency: Currency = Currency.UZS
    method: PaymentMethod = PaymentMethod.CASH
    receipt_file_id: uuid.UUID | None = None
    auto_approve: bool = True


class PaymentReject(BaseModel):
    reason: str


class ClientPaymentOut(ORMModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    client_id: uuid.UUID
    installment_id: uuid.UUID | None
    amount: Decimal
    currency: Currency
    method: PaymentMethod
    status: ClientPaymentStatus
    receipt_file_id: uuid.UUID | None
    submitted_via: str
    review_reason: str | None
    created_at: datetime
    reviewed_at: datetime | None


# --- Platform payments (constructor side) ---
class PlatformPaymentApprove(BaseModel):
    amount: Decimal


class PlatformPaymentReject(BaseModel):
    reason: str


class PlatformPaymentOut(ORMModel):
    id: uuid.UUID
    tenant_id: uuid.UUID | None
    submitted_by_telegram_id: int | None
    declared_amount: Decimal | None
    approved_amount: Decimal | None
    currency: Currency
    status: PlatformPaymentStatus
    receipt_file_id: uuid.UUID | None
    review_reason: str | None
    created_at: datetime
    reviewed_at: datetime | None
