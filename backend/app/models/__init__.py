"""ORM model package.

Importing this module pulls every model into ``app.db.Base.metadata`` so
Alembic autogenerate sees the full schema in dependency order.
"""
from __future__ import annotations

from .audit import AuditLog
from .billing import Invoice, SequenceCounter, WebhookDLQ
from .broadcast import Broadcast, BroadcastRecipient
from .catalog import CatalogBrand, CatalogCategory, CatalogColor, CatalogModel
from .consent import ConsentRecord
from .customer import Customer
from .guarantor import Guarantor, InstallmentGuarantor
from .holiday import Holiday
from .installment import Installment, InstallmentItem
from .invitation import Invitation
from .invitation import TenantRole as TenantCustomRole
from .messaging import NotificationChannel, SmsMessage
from .notification import Notification
from .payment import KycBlob, Payment, ReceiptBlob, TenantPaymentProvider
from .product import Product
from .promotion import AdCampaign, PromoCode, Referral
from .risk import CustomerRiskSignal
from .settings import PlatformSetting, TenantSettings
from .stock import StockMovement
from .tenant import Plan, Tenant, TenantBalanceTxn, TenantSubscription, TenantTopup
from .user import TenantUser, User

__all__ = (
    "AdCampaign",
    "AuditLog",
    "Broadcast",
    "BroadcastRecipient",
    "CatalogBrand",
    "CatalogCategory",
    "CatalogColor",
    "CatalogModel",
    "ConsentRecord",
    "Customer",
    "CustomerRiskSignal",
    "Guarantor",
    "Holiday",
    "Installment",
    "InstallmentGuarantor",
    "InstallmentItem",
    "Invitation",
    "Invoice",
    "KycBlob",
    "Notification",
    "NotificationChannel",
    "Payment",
    "Plan",
    "PlatformSetting",
    "Product",
    "PromoCode",
    "ReceiptBlob",
    "Referral",
    "SequenceCounter",
    "SmsMessage",
    "StockMovement",
    "Tenant",
    "TenantBalanceTxn",
    "TenantCustomRole",
    "TenantPaymentProvider",
    "TenantSettings",
    "TenantSubscription",
    "TenantTopup",
    "TenantUser",
    "User",
)
