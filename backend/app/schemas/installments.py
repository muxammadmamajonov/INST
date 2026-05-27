from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel

from app.core.enums import CalcMode, Currency, InstallmentStatus, PaymentFrequency, ScheduleStatus
from app.schemas.common import ORMModel


class InstallmentIn(BaseModel):
    client_id: uuid.UUID
    product_id: uuid.UUID | None = None
    product_identity_value_id: uuid.UUID | None = None
    product_label: str | None = None
    calc_mode: CalcMode = CalcMode.ANNUAL_SIMPLE
    currency: Currency = Currency.UZS
    product_price: Decimal
    down_payment: Decimal = Decimal(0)
    annual_percent: Decimal = Decimal(0)
    total_markup_percent: Decimal = Decimal(0)
    term_months: int = 1
    frequency: PaymentFrequency = PaymentFrequency.MONTHLY
    first_payment_date: date | None = None
    periods: int | None = None
    reminder_days_before: list[int] | None = None
    notes: str | None = None


class QuoteIn(InstallmentIn):
    client_id: uuid.UUID | None = None  # not needed for a quote


class ScheduleRowOut(ORMModel):
    id: uuid.UUID
    seq: int
    due_date: date
    amount: Decimal
    paid_amount: Decimal
    status: ScheduleStatus
    paid_at: datetime | None


class InstallmentOut(ORMModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    client_id: uuid.UUID
    product_id: uuid.UUID | None
    product_label: str | None
    calc_mode: CalcMode
    currency: Currency
    product_price: Decimal
    down_payment: Decimal
    annual_percent: Decimal
    total_markup_percent: Decimal
    term_months: int
    periods: int
    frequency: PaymentFrequency
    first_payment_date: date
    principal: Decimal
    markup: Decimal
    total_payable: Decimal
    paid_amount: Decimal
    remaining_amount: Decimal
    expected_profit: Decimal
    received_profit: Decimal
    status: InstallmentStatus
    notes: str | None
    contract_number: str | None = None
    agreement_accepted_at: datetime | None = None
    created_at: datetime


class InstallmentDetailOut(InstallmentOut):
    schedule: list[ScheduleRowOut] = []
    agreement_text: str | None = None


class QuoteOut(BaseModel):
    principal: Decimal
    markup: Decimal
    total_payable: Decimal
    periodic_payment: Decimal
    periods: int
    expected_profit: Decimal
    schedule: list[dict]
