"""ORM model package.

Importing this module pulls every model into ``app.db.Base.metadata`` so
Alembic autogenerate sees the full schema in dependency order.
"""
from __future__ import annotations

from .audit import AuditLog
from .billing import Invoice
from .broadcast import Broadcast, BroadcastRecipient
from .catalog import CatalogBrand, CatalogCategory, CatalogColor, CatalogModel
from .customer import Customer
from .guarantor import Guarantor, InstallmentGuarantor
from .holiday import Holiday
from .installment import Installment, InstallmentItem
from .invitation import Invitation, TenantRole as TenantCustomRole
from .messaging import NotificationChannel, SmsMessage
from .notification import Notification
from .payment import Payment, ReceiptBlob, TenantPaymentProvider
from .product import Product
from .promotion import AdCampaign, PromoCode, Referral
from .risk import CustomerRiskSignal
from .settings import PlatformSetting, TenantSettings
from .stock import StockMovement
from .tenant import Plan, Tenant, TenantSubscription, TenantBalanceTxn, TenantTopup
from .user import TenantUser, User

__all__ = (
    "AuditLog",
    "Invoice",
    "Broadcast", "BroadcastRecipient",
    "CatalogBrand", "CatalogCategory", "CatalogColor", "CatalogModel",
    "Customer",
    "Guarantor", "InstallmentGuarantor",
    "Holiday",
    "Installment", "InstallmentItem",
    "Invitation", "TenantCustomRole",
    "NotificationChannel", "SmsMessage",
    "Notification",
    "Payment", "ReceiptBlob", "TenantPaymentProvider",
    "Product",
    "AdCampaign", "PromoCode", "Referral",
    "CustomerRiskSignal",
    "PlatformSetting", "TenantSettings",
    "StockMovement",
    "Plan", "Tenant", "TenantSubscription", "TenantBalanceTxn", "TenantTopup",
    "TenantUser", "User",
)
