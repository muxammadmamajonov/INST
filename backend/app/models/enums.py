"""Native Postgres ENUM types — defined once, reused across models."""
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
    "TenantStatus", "PlanCode", "SubscriptionStatus", "PlatformRole", "TenantRole",
    "CustomerStatus", "InstallmentStatus", "PaymentStatus", "PaymentMethod",
    "PaymentProvider", "BroadcastStatus", "BroadcastTarget", "pg_enum",
)
