"""Installment state transitions kept in one place.

Every payment-application site (Click/Payme webhooks, manual cash approval,
refunds) used to bump ``paid_count`` by one and roll ``next_due_date`` forward
exactly 30 days regardless of how much was actually paid. That drifted the
schedule (over/under-payment advanced a full month; 30-day hops desynced from
calendar months; cash approvals didn't advance the due date at all).

``apply_payment`` / ``reverse_payment`` mutate ``paid_amount`` and then
``recompute_state`` derives everything else from it, so the schedule is always
consistent with the money actually collected.
"""
from __future__ import annotations

import calendar
from datetime import date, datetime
from decimal import Decimal

from app.models import Installment
from app.models.enums import InstallmentStatus


def add_months(d: date, n: int) -> date:
    """Add ``n`` calendar months, clamping the day to the target month length."""
    month_index = d.month - 1 + n
    year = d.year + month_index // 12
    month = month_index % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(d.day, last_day))


def recompute_state(inst: Installment, *, now: datetime) -> None:
    """Derive ``paid_count`` / ``next_due_date`` / ``status`` / ``closed_at``
    from ``paid_amount``. Idempotent; safe to call after any balance change."""
    monthly = inst.monthly_amount or Decimal("0")
    principal = inst.principal or Decimal("0")
    paid = inst.paid_amount or Decimal("0")
    months = inst.months or 0
    # (#108) An early-payoff discount lowers the amount needed to settle the loan.
    # The loan is "paid off" at ``principal - payoff_discount_amount``; without
    # this, paying the discounted quote leaves a residual balance == the discount
    # and the customer keeps getting overdue reminders + late fees.
    discount = inst.payoff_discount_amount or Decimal("0")
    payoff_target = principal - discount

    settled = principal > 0 and paid >= payoff_target

    if monthly > 0:
        months_paid = months if settled else int(paid // monthly)
    else:
        months_paid = months if settled else 0
    months_paid = max(0, min(months_paid, months))
    inst.paid_count = months_paid

    if settled:
        inst.status = InstallmentStatus.completed
        inst.closed_at = now
        inst.next_due_date = None
        return

    # Re-open a previously-closed contract (e.g. a refund reversed it).
    if inst.status == InstallmentStatus.completed:
        inst.closed_at = None

    base = inst.start_date or now.date()
    inst.next_due_date = add_months(base, months_paid + 1)
    # The payment may have cleared arrears (→ active) or left some (→ overdue).
    inst.status = (
        InstallmentStatus.overdue if inst.next_due_date < now.date()
        else InstallmentStatus.active
    )


def apply_payment(inst: Installment, amount: Decimal, *, now: datetime) -> None:
    inst.paid_amount = (inst.paid_amount or Decimal("0")) + (amount or Decimal("0"))
    recompute_state(inst, now=now)


def reverse_payment(inst: Installment, amount: Decimal, *, now: datetime) -> None:
    inst.paid_amount = max(Decimal("0"), (inst.paid_amount or Decimal("0")) - (amount or Decimal("0")))
    recompute_state(inst, now=now)
