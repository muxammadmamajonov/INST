"""Installment calculation — deterministic, rounding-exact (architecture §20)."""
from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from app.core.enums import CalcMode, PaymentFrequency
from app.services.calc import add_months, compute_installment, periods_for


def test_annual_simple_matches_spec_formula():
    c = compute_installment(
        product_price=12_000_000, down_payment=2_000_000, annual_percent=24,
        term_months=12, first_payment_date=date(2026, 1, 15),
    )
    assert c.principal == Decimal("10000000.00")
    # markup = 10,000,000 * 24/100 * 12/12 = 2,400,000
    assert c.markup == Decimal("2400000.00")
    assert c.total_payable == Decimal("12400000.00")
    assert c.periods == 12
    # schedule sums exactly to total_payable
    assert sum(r.amount for r in c.schedule) == c.total_payable


def test_six_month_term_prorates_markup():
    c = compute_installment(product_price=1_000_000, annual_percent=20, term_months=6)
    # markup = 1,000,000 * 20/100 * 6/12 = 100,000
    assert c.markup == Decimal("100000.00")
    assert c.total_payable == Decimal("1100000.00")


def test_fixed_markup_mode():
    c = compute_installment(
        product_price=1000, calc_mode=CalcMode.FIXED_MARKUP, total_markup_percent=30, term_months=3,
    )
    assert c.markup == Decimal("300.00")
    assert c.total_payable == Decimal("1300.00")
    assert sum(r.amount for r in c.schedule) == Decimal("1300.00")


def test_down_payment_cannot_exceed_price():
    with pytest.raises(ValueError):
        compute_installment(product_price=100, down_payment=200)


def test_rounding_remainder_absorbed_by_last_row():
    c = compute_installment(product_price=1000, annual_percent=0, term_months=3)
    # 1000 / 3 -> 333.33, 333.33, 333.34
    assert c.schedule[0].amount == Decimal("333.33")
    assert c.schedule[-1].amount == Decimal("333.34")
    assert sum(r.amount for r in c.schedule) == Decimal("1000.00")


def test_periods_for_frequency():
    assert periods_for(12, PaymentFrequency.MONTHLY) == 12
    assert periods_for(6, PaymentFrequency.WEEKLY) >= 24


def test_add_months_clamps_month_end():
    assert add_months(date(2026, 1, 31), 1) == date(2026, 2, 28)
