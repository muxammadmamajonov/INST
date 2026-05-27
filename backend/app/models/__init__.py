"""Import all models so `Base.metadata` is fully populated (Alembic + create_all)."""
from app.db.base import Base

from app.models.platform import (
    AuditLog,
    Plan,
    PlatformAdCampaign,
    PlatformAdDelivery,
    PlatformCard,
    PlatformPayment,
    PlatformSetting,
    PlatformUser,
    Tenant,
    TenantBillingTransaction,
)
from app.models.catalog import (
    CatalogRequest,
    GlobalBrand,
    GlobalBrandCategory,
    GlobalCategory,
    GlobalModel,
    ProductTypeSchema,
    ProductTypeSchemaField,
)
from app.models.tenant import (
    Client,
    ClientInvite,
    TenantAdmin,
    TenantPaymentCard,
    TenantSettings,
)
from app.models.products import Product, ProductIdentityValue
from app.models.installments import Installment, InstallmentSchedule
from app.models.payments import ClientPayment
from app.models.broadcasts import TenantBroadcast, TenantBroadcastDelivery
from app.models.files import File, Notification
from app.models.bot_prefs import BotUserPrefs
from app.models.referrals import Referral, ReferralCode, ReferralReward
from app.models.promos import PromoCode, PromoRedemption
from app.models.ops import CollectionNote, InstallmentCounter, NotificationSentLog
from app.models.provider_txn import ProviderTransaction

__all__ = [
    "Base",
    # platform
    "PlatformUser",
    "Plan",
    "Tenant",
    "TenantBillingTransaction",
    "PlatformPayment",
    "PlatformSetting",
    "PlatformCard",
    "PlatformAdCampaign",
    "PlatformAdDelivery",
    "AuditLog",
    # catalog
    "GlobalCategory",
    "GlobalBrand",
    "GlobalModel",
    "GlobalBrandCategory",
    "ProductTypeSchema",
    "ProductTypeSchemaField",
    "CatalogRequest",
    # tenant
    "TenantAdmin",
    "TenantSettings",
    "TenantPaymentCard",
    "Client",
    "ClientInvite",
    # products
    "Product",
    "ProductIdentityValue",
    # installments
    "Installment",
    "InstallmentSchedule",
    # payments
    "ClientPayment",
    # broadcasts
    "TenantBroadcast",
    "TenantBroadcastDelivery",
    # files
    "File",
    "Notification",
    # bot
    "BotUserPrefs",
    # referrals
    "Referral",
    "ReferralCode",
    "ReferralReward",
    # promos
    "PromoCode",
    "PromoRedemption",
    # ops
    "CollectionNote",
    "InstallmentCounter",
    "NotificationSentLog",
    # provider transactions
    "ProviderTransaction",
]
