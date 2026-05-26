"""Pure, deterministic installment math (no DB) — heavily test-covered.

Implements the two calculation modes from the architecture doc, section 20:
  - ANNUAL_SIMPLE (default): markup = principal * annual% /100 * term_months/12
  - FIXED_MARKUP:            markup = principal * total_markup% /100
where principal = product_price - down_payment.

Money is Decimal, quantized to 2 dp. The last scheduled installment absorbs any
rounding remainder so the schedule sums exactly to total_payable.
"""
from __future__ import annotations

import calendar
from dataclasses import dataclass, field
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from app.core.enums import CalcMode, PaymentFrequency

CENTS = Decimal("0.01")


def q(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(CENTS, rounding=ROUND_HALF_UP)


def periods_for(term_months: int, frequency: PaymentFrequency) -> int:
    if frequency == PaymentFrequency.MONTHLY:
        return max(1, term_months)
    if frequency == PaymentFrequency.BIWEEKLY:
        return max(1, round(term_months * 30 / 14))
    if frequency == PaymentFrequency.WEEKLY:
        return max(1, round(term_months * 30 / 7))
    return max(1, term_months)


def add_months(d: date, months: int) -> date:
    """Add calendar months, clamping to the last valid day of the target month."""
    month_index = d.month - 1 + months
    year = d.year + month_index // 12
    month = month_index % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(d.day, last_day))


def next_due_date(start: date, index: int, frequency: PaymentFrequency) -> date:
    """`index` is 0-based offset from the first payment date."""
    if frequency == PaymentFrequency.MONTHLY:
        return add_months(start, index)
    if frequency == PaymentFrequency.BIWEEKLY:
        return date.fromordinal(start.toordinal() + 14 * index)
    if frequency == PaymentFrequency.WEEKLY:
        return date.fromordinal(start.toordinal() + 7 * index)
    return add_months(start, index)


@dataclass
class ScheduleRow:
    seq: int
    due_date: date
    amount: Decimal


@dataclass
class InstallmentComputation:
    principal: Decimal
    markup: Decimal
    total_payable: Decimal
    periodic_payment: Decimal
    periods: int
    expected_profit: Decimal
    schedule: list[ScheduleRow] = field(default_factory=list)


def compute_installment(
    *,
    product_price: Decimal | float | int | str,
    down_payment: Decimal | float | int | str = 0,
    calc_mode: CalcMode = CalcMode.ANNUAL_SIMPLE,
    annual_percent: Decimal | float | int | str = 0,
    total_markup_percent: Decimal | float | int | str = 0,
    term_months: int = 1,
    frequency: PaymentFrequency = PaymentFrequency.MONTHLY,
    first_payment_date: date | None = None,
    periods: int | None = None,
) -> InstallmentComputation:
    price = q(product_price)
    down = q(down_payment)
    if down < 0 or price < 0:
        raise ValueError("price/down_payment must be non-negative")
    if down > price:
        raise ValueError("down_payment cannot exceed product_price")

    principal = q(price - down)
    term_months = max(1, int(term_months))

    if calc_mode == CalcMode.ANNUAL_SIMPLE:
        rate = Decimal(str(annual_percent)) / Decimal(100)
        markup = q(principal * rate * Decimal(term_months) / Decimal(12))
    elif calc_mode == CalcMode.FIXED_MARKUP:
        rate = Decimal(str(total_markup_percent)) / Decimal(100)
        markup = q(principal * rate)
    else:  # pragma: no cover
        raise ValueError(f"unknown calc_mode {calc_mode}")

    total_payable = q(principal + markup)
    n = periods if periods else periods_for(term_months, frequency)
    n = max(1, int(n))

    base = q(total_payable / Decimal(n))
    schedule: list[ScheduleRow] = []
    start = first_payment_date or date.today()
    running = Decimal("0")
    for i in range(n):
        amount = base if i < n - 1 else q(total_payable - running)
        running = q(running + amount)
        schedule.append(ScheduleRow(seq=i + 1, due_date=next_due_date(start, i, frequency), amount=amount))

    return InstallmentComputation(
        principal=principal,
        markup=markup,
        total_payable=total_payable,
        periodic_payment=base,
        periods=n,
        expected_profit=markup,
        schedule=schedule,
    )
