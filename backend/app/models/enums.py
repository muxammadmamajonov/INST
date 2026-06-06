"""Native Postgres ENUM types — defined once, reused across models.

Adding a value to a native PG enum (migration recipe)
-----------------------------------------------------
``ALTER TYPE ... ADD VALUE`` cannot run inside a transaction block on older
PG and Alembic autogenerate does NOT detect enum changes. To add a value:

    # in the migration, OUTSIDE the implicit transaction:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'uzcard'")

Values can never be removed — to retire one, create a new type and migrate the
column. Keep the Python enum and the DB type in lockstep.
"""
from __future__ import annotations

import enum

from sqlalchemy import Enum


class TenantStatus(str, enum.Enum):
    active = "active"
    demo = "demo"
    suspended = "suspended"
    blocked = "blocked"


class PlanCode(str, enum.Enum):
    trial = "trial"
    lite = "lite"
    pro = "pro"
    custom = "custom"


class SubscriptionStatus(str, enum.Enum):
    trial = "trial"
    active = "active"
    past_due = "past_due"
    cancelled = "cancelled"


class InvoiceStatus(str, enum.Enum):
    """Lifecycle of a subscription invoice (Round 27)."""
    open = "open"          # issued, awaiting payment
    paid = "paid"
    overdue = "overdue"    # past due_at, unpaid → drives dunning
    void = "void"          # cancelled / superseded


class PlatformRole(str, enum.Enum):
    """Global Muddato HQ role. NULL on the User row = regular tenant user."""
    super_admin = "super_admin"
    support = "support"


class TenantRole(str, enum.Enum):
    """Role of a User inside a single Tenant."""
    owner = "owner"
    manager = "manager"
    sales = "sales"   # "Xodim · Sotuvchi"


class CustomerStatus(str, enum.Enum):
    # Customer self-onboarded via an invitation link but the tenant has
    # ``auto_approve_customers = false`` — must be approved (or rejected)
    # by an owner/manager before any installment can be issued.
    pending = "pending"
    active = "active"
    blocked = "blocked"


class InstallmentStatus(str, enum.Enum):
    draft = "draft"
    active = "active"
    overdue = "overdue"
    completed = "completed"
    cancelled = "cancelled"


class PaymentStatus(str, enum.Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"
    refunded = "refunded"


class PaymentMethod(str, enum.Enum):
    cash = "cash"
    card = "card"
    click = "click"
    payme = "payme"
    transfer = "transfer"
    # (#121) Accrued late-fee charge. Discriminates fee rows from real payments so
    # they are excluded from every collected-cash / revenue / GMV aggregation.
    late_fee = "late_fee"


class PaymentProvider(str, enum.Enum):
    click = "click"
    payme = "payme"


class BroadcastStatus(str, enum.Enum):
    draft = "draft"
    scheduled = "scheduled"
    sending = "sending"
    sent = "sent"
    failed = "failed"


class BroadcastTarget(str, enum.Enum):
    all = "all"
    active = "active"
    overdue = "overdue"
    custom = "custom"


class RiskSeverity(str, enum.Enum):
    """Severity of a cross-tenant risk signal, ascending."""
    late_30 = "late_30"
    late_60 = "late_60"
    late_90 = "late_90"
    charged_off = "charged_off"
    fraud_reported = "fraud_reported"


class RiskSignalStatus(str, enum.Enum):
    """Lifecycle of a risk signal.

    ``pending_appeal`` — auto-generated; held back for a 14-day appeal
    window before it becomes visible cross-tenant.
    ``published`` — visible to other opt-in tenants (count + severity only).
    ``withdrawn`` — source resolved (e.g. installment paid off) or revoked.
    """
    pending_appeal = "pending_appeal"
    published = "published"
    withdrawn = "withdrawn"


class RiskSignalSource(str, enum.Enum):
    auto = "auto"      # system-generated from overdue installments
    manual = "manual"  # tenant flagged the customer explicitly


class NotificationChannelType(str, enum.Enum):
    """Per-customer delivery channel for reminders (Round 25)."""
    telegram = "telegram"
    sms = "sms"
    email = "email"


class SmsStatus(str, enum.Enum):
    """Lifecycle of an outbound SMS (Eskiz.uz)."""
    pending = "pending"   # accepted by provider, awaiting delivery report
    sent = "sent"         # provider acknowledged
    failed = "failed"     # provider rejected / transport error / over budget


class StockMovementKind(str, enum.Enum):
    """Reason a product's stock changed (Round 28).

    ``qty`` on the movement row is signed by convention:
    ``in``/``return`` are positive, ``out``/``sale``/``writeoff`` negative,
    ``inventory`` is the signed delta needed to reach a counted figure.
    """
    in_ = "in"            # purchase / restock
    out = "out"           # manual outbound (non-sale)
    sale = "sale"         # auto-generated when an installment is issued
    return_ = "return"    # customer/supplier return back into stock
    writeoff = "writeoff" # damaged / lost
    inventory = "inventory"  # stock-count correction


# ---- SA Enum helpers --------------------------------------------------------

def pg_enum(py_enum: type[enum.Enum], name: str) -> Enum:
    """Native Postgres enum with stable name; values come from the enum's ``.value``."""
    return Enum(
        py_enum,
        name=name,
        values_callable=lambda e: [m.value for m in e],
        native_enum=True,
        validate_strings=True,
    )


__all__ = (
    "BroadcastStatus",
    "BroadcastTarget",
    "CustomerStatus",
    "InstallmentStatus",
    "NotificationChannelType",
    "PaymentMethod",
    "PaymentProvider",
    "PaymentStatus",
    "PlanCode",
    "PlatformRole",
    "RiskSeverity",
    "RiskSignalSource",
    "RiskSignalStatus",
    "SmsStatus",
    "StockMovementKind",
    "SubscriptionStatus",
    "TenantRole",
    "TenantStatus",
    "pg_enum",
)
