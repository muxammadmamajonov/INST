"""Domain enums shared across models, services, bots, and API schemas."""
from __future__ import annotations

import enum


class StrEnum(str, enum.Enum):
    """str-mixed Enum so values serialize cleanly to JSON / DB."""

    def __str__(self) -> str:  # pragma: no cover - cosmetic
        return self.value


# --- Platform actors / roles ---------------------------------------------
class PlatformRole(StrEnum):
    OWNER = "owner"          # the platform owner (me)
    ADMIN = "admin"          # platform staff
    SUPPORT = "support"


class TenantRole(StrEnum):
    OWNER = "owner"          # business owner
    ADMIN = "admin"
    OPERATOR = "operator"    # limited (e.g. confirm payments only)


class ActorType(StrEnum):
    PLATFORM_USER = "platform_user"
    TENANT_ADMIN = "tenant_admin"
    CLIENT = "client"
    SYSTEM = "system"        # background worker


# --- Tenant lifecycle ----------------------------------------------------
class TenantStatus(StrEnum):
    DEMO_ACTIVE = "demo_active"
    ACTIVE = "active"
    SUSPENDED = "suspended"
    BLOCKED = "blocked"
    UNLIMITED = "unlimited"
    DELETED = "deleted"


class BotStatus(StrEnum):
    PENDING = "pending"        # token stored, webhook not yet set
    ACTIVE = "active"
    DISABLED = "disabled"
    ERROR = "error"


# --- Billing -------------------------------------------------------------
class Currency(StrEnum):
    UZS = "UZS"
    USD = "USD"
    RUB = "RUB"
    EUR = "EUR"


class BillingTxnType(StrEnum):
    TOPUP = "topup"                 # approved platform payment -> balance up
    CHARGE = "charge"               # monthly plan deduction
    MANUAL_CREDIT = "manual_credit"  # super-admin adds balance
    MANUAL_DEBIT = "manual_debit"    # super-admin deducts balance
    REFUND = "refund"
    ADJUSTMENT = "adjustment"


class PlatformPaymentStatus(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


# --- Catalog -------------------------------------------------------------
class CatalogEntityType(StrEnum):
    CATEGORY = "category"
    BRAND = "brand"
    MODEL = "model"


class CatalogRequestStatus(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class SchemaFieldType(StrEnum):
    TEXT = "text"
    NUMBER = "number"
    DATE = "date"
    SELECT = "select"
    BOOLEAN = "boolean"
    FILE = "file"


class UniquenessScope(StrEnum):
    NONE = "none"
    TENANT = "tenant"               # e.g. IMEI / VIN unique within a tenant
    TENANT_CATEGORY = "tenant_category"
    GLOBAL = "global"


# --- Products / installments --------------------------------------------
class ProductStatus(StrEnum):
    AVAILABLE = "available"
    RESERVED = "reserved"
    SOLD = "sold"
    INACTIVE = "inactive"


class CalcMode(StrEnum):
    ANNUAL_SIMPLE = "annual_simple"   # default
    FIXED_MARKUP = "fixed_markup"


class PaymentFrequency(StrEnum):
    MONTHLY = "monthly"
    BIWEEKLY = "biweekly"
    WEEKLY = "weekly"


class InstallmentStatus(StrEnum):
    DRAFT = "draft"
    ACTIVE = "active"
    OVERDUE = "overdue"
    CLOSED = "closed"
    CANCELLED = "cancelled"


class ScheduleStatus(StrEnum):
    PENDING = "pending"
    PARTIAL = "partial"
    PAID = "paid"
    OVERDUE = "overdue"
    WAIVED = "waived"


# --- Client payments -----------------------------------------------------
class ClientStatus(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"
    BLOCKED = "blocked"


class PaymentMethod(StrEnum):
    CASH = "cash"
    CARD = "card"


class ClientPaymentStatus(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class InviteStatus(StrEnum):
    PENDING = "pending"
    USED = "used"
    EXPIRED = "expired"
    REVOKED = "revoked"


# --- Broadcasts / ads ----------------------------------------------------
class BroadcastStatus(StrEnum):
    DRAFT = "draft"
    SCHEDULED = "scheduled"
    SENDING = "sending"
    SENT = "sent"
    PAUSED = "paused"
    CANCELLED = "cancelled"
    FAILED = "failed"


class BroadcastAudience(StrEnum):
    ALL = "all"
    ACTIVE_INSTALLMENTS = "active_installments"
    OVERDUE = "overdue"
    BY_CATEGORY = "by_category"
    BY_PRODUCT = "by_product"
    SINGLE_CLIENT = "single_client"


class AdTargetMode(StrEnum):
    BY_PLAN = "by_plan"
    BY_TENANT = "by_tenant"
    ALL_AD_SUPPORTED = "all_ad_supported"


class DeliveryStatus(StrEnum):
    QUEUED = "queued"
    SENT = "sent"
    FAILED = "failed"
    SKIPPED = "skipped"


# --- Files / notifications ----------------------------------------------
class FileKind(StrEnum):
    RECEIPT = "receipt"
    PRODUCT_IMAGE = "product_image"
    AD_MEDIA = "ad_media"
    OTHER = "other"


class NotificationChannel(StrEnum):
    TELEGRAM = "telegram"
    SYSTEM = "system"


class NotificationStatus(StrEnum):
    PENDING = "pending"
    SENT = "sent"
    FAILED = "failed"


class AnalyticsLevel(StrEnum):
    NONE = "none"
    BASIC = "basic"
    ADVANCED = "advanced"


# Receipt validation defaults (overridable via platform_settings).
DEFAULT_ALLOWED_RECEIPT_MIME = ["image/jpeg", "image/png", "application/pdf"]
DEFAULT_ALLOWED_RECEIPT_EXT = ["jpg", "jpeg", "png", "pdf"]
DEFAULT_MAX_FILE_SIZE_MB = 15
