"""H5 — schedule state derived from paid_amount (no per-event drift)."""
from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal

from app.models.enums import InstallmentStatus
from app.services.installments import add_months, apply_payment, recompute_state, reverse_payment

NOW = datetime(2026, 6, 15, tzinfo=timezone.utc)


class _Inst:
    """Stand-in with just the attributes the state helper touches."""

    def __init__(self, **kw):
        self.start_date = date(2026, 1, 10)
        self.months = 12
        self.monthly_amount = Decimal("100000")
        self.principal = Decimal("1200000")
        self.paid_amount = Decimal("0")
        self.paid_count = 0
        self.next_due_date = None
        self.status = InstallmentStatus.active
        self.closed_at = None
        self.__dict__.update(kw)


def test_add_months_clamps_day() -> None:
    assert add_months(date(2026, 1, 31), 1) == date(2026, 2, 28)
    assert add_months(date(2026, 11, 15), 2) == date(2027, 1, 15)


def test_one_monthly_payment_advances_one_month() -> None:
    inst = _Inst()
    apply_payment(inst, Decimal("100000"), now=NOW)
    assert inst.paid_count == 1
    assert inst.next_due_date == date(2026, 3, 10)  # 2nd month due


def test_partial_payment_does_not_advance_a_full_month() -> None:
    inst = _Inst()
    apply_payment(inst, Decimal("50000"), now=NOW)  # half a month
    assert inst.paid_count == 0
    assert inst.next_due_date == date(2026, 2, 10)  # still the 1st month


def test_overpayment_advances_multiple_months() -> None:
    inst = _Inst()
    apply_payment(inst, Decimal("250000"), now=NOW)  # 2.5 months
    assert inst.paid_count == 2
    assert inst.next_due_date == date(2026, 4, 10)


def test_full_payment_completes() -> None:
    inst = _Inst()
    apply_payment(inst, Decimal("1200000"), now=NOW)
    assert inst.status == InstallmentStatus.completed
    assert inst.next_due_date is None
    assert inst.closed_at == NOW


def test_reversal_reopens_and_recomputes() -> None:
    inst = _Inst(paid_amount=Decimal("1200000"), status=InstallmentStatus.completed, closed_at=NOW)
    recompute_state(inst, now=NOW)  # confirm closed
    reverse_payment(inst, Decimal("1200000"), now=NOW)
    assert inst.status != InstallmentStatus.completed
    assert inst.closed_at is None
    assert inst.paid_count == 0


def test_behind_schedule_marks_overdue() -> None:
    # 1 month paid, but we're at month 6 → next due (month 2) is in the past.
    inst = _Inst()
    apply_payment(inst, Decimal("100000"), now=NOW)
    assert inst.status == InstallmentStatus.overdue
