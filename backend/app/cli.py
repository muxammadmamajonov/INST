"""Management CLI.

  python -m app.cli seed     # idempotent: owner, default plans, settings, sample catalog

Business data (plans/settings/catalog) is created here only as sensible starter
content — everything remains editable from the web panels afterwards.
"""
from __future__ import annotations

import argparse
import asyncio

from slugify import slugify
from sqlalchemy import select

from app.core.config import settings
from app.core.enums import AnalyticsLevel, Currency, PlatformRole, SchemaFieldType, UniquenessScope
from app.core.logging import get_logger
from app.core.security import hash_password
from app.db.session import session_scope
from app.models.catalog import (
    GlobalBrand,
    GlobalCategory,
    ProductTypeSchema,
    ProductTypeSchemaField,
)
from app.models.platform import Plan, PlatformUser
from app.services import settings_service

log = get_logger("cli")


DEFAULT_PLANS = [
    dict(name="Demo", price=0, demo_available=True, demo_days=1, broadcast_enabled=False,
         platform_ads_enabled=False, client_limit=20, product_limit=20, active_installment_limit=20,
         analytics_level=AnalyticsLevel.BASIC, sort_order=0,
         description="1-day trial."),
    dict(name="Ad-Supported", price=50000, demo_available=True, demo_days=1, broadcast_enabled=False,
         platform_ads_enabled=True, client_limit=200, product_limit=200, active_installment_limit=200,
         analytics_level=AnalyticsLevel.BASIC, sort_order=1,
         description="Cheap plan. Platform may send service/partner messages to your clients."),
    dict(name="Standard", price=200000, demo_available=True, demo_days=1, broadcast_enabled=True,
         platform_ads_enabled=False, client_limit=1000, product_limit=1000, active_installment_limit=1000,
         analytics_level=AnalyticsLevel.ADVANCED, sort_order=2,
         description="Full features, no platform ads."),
    dict(name="Unlimited", price=500000, demo_available=False, demo_days=0, broadcast_enabled=True,
         platform_ads_enabled=False, client_limit=None, product_limit=None, active_installment_limit=None,
         analytics_level=AnalyticsLevel.ADVANCED, sort_order=3,
         description="No limits."),
]

PHONE_SCHEMA_FIELDS = [
    dict(field_key="imei1", field_label="IMEI 1", field_type=SchemaFieldType.TEXT, required=True,
         uniqueness_scope=UniquenessScope.TENANT, is_identity=True, display_order=1),
    dict(field_key="imei2", field_label="IMEI 2", field_type=SchemaFieldType.TEXT, required=False,
         uniqueness_scope=UniquenessScope.TENANT, is_identity=True, display_order=2),
    dict(field_key="serial", field_label="Serial number", field_type=SchemaFieldType.TEXT, required=False,
         uniqueness_scope=UniquenessScope.TENANT, is_identity=True, display_order=3),
    dict(field_key="color", field_label="Color", field_type=SchemaFieldType.TEXT, display_order=4),
    dict(field_key="storage", field_label="Storage", field_type=SchemaFieldType.SELECT,
         options=["64GB", "128GB", "256GB", "512GB", "1TB"], display_order=5),
]

CAR_SCHEMA_FIELDS = [
    dict(field_key="vin", field_label="VIN", field_type=SchemaFieldType.TEXT, required=True,
         uniqueness_scope=UniquenessScope.TENANT, is_identity=True, display_order=1),
    dict(field_key="plate", field_label="License plate", field_type=SchemaFieldType.TEXT, display_order=2),
    dict(field_key="tech_passport", field_label="Technical passport number", field_type=SchemaFieldType.TEXT,
         uniqueness_scope=UniquenessScope.TENANT, is_identity=True, display_order=3),
]


async def seed() -> None:
    async with session_scope() as session:
        # Platform owner(s)
        for tg in settings.owner_telegram_ids:
            existing = await session.scalar(select(PlatformUser).where(PlatformUser.telegram_id == tg))
            if not existing:
                session.add(PlatformUser(telegram_id=tg, role=PlatformRole.OWNER, full_name="Platform Owner", is_active=True))
                log.info("created platform owner tg=%s", tg)

        if settings.bootstrap_admin_email and settings.bootstrap_admin_password:
            email = settings.bootstrap_admin_email.lower().strip()
            existing = await session.scalar(select(PlatformUser).where(PlatformUser.email == email))
            if not existing:
                session.add(PlatformUser(email=email, password_hash=hash_password(settings.bootstrap_admin_password),
                                         role=PlatformRole.OWNER, full_name="Platform Owner", is_active=True))
                log.info("created bootstrap admin %s", email)

        # Plans
        for spec in DEFAULT_PLANS:
            slug = slugify(spec["name"])
            if not await session.scalar(select(Plan).where(Plan.slug == slug)):
                session.add(Plan(slug=slug, currency=Currency.UZS, billing_period_days=30, is_active=True, **spec))
                log.info("created plan %s", spec["name"])

        # Default platform settings
        await settings_service.update_many(session, {
            "platform_support_username": settings_service.DEFAULTS["platform_support_username"],
            "demo_days_default": 1,
        })

        # Product type schemas + a couple of global categories/brands
        for code, name, fields in (("phone", "Smartphone", PHONE_SCHEMA_FIELDS), ("car", "Car", CAR_SCHEMA_FIELDS)):
            schema = await session.scalar(select(ProductTypeSchema).where(ProductTypeSchema.code == code))
            if not schema:
                schema = ProductTypeSchema(code=code, name=name, is_active=True)
                session.add(schema)
                await session.flush()
                for f in fields:
                    session.add(ProductTypeSchemaField(schema_id=schema.id, **f))
                cat_name = "Telefonlar" if code == "phone" else "Avtomobillar"
                cat_slug = slugify(cat_name)
                if not await session.scalar(select(GlobalCategory).where(GlobalCategory.slug == cat_slug)):
                    session.add(GlobalCategory(name=cat_name, slug=cat_slug, schema_id=schema.id, is_active=True))
                log.info("created schema + category for %s", code)

        for brand in ("Apple", "Samsung", "Xiaomi", "Chevrolet"):
            if not await session.scalar(select(GlobalBrand).where(GlobalBrand.slug == slugify(brand))):
                session.add(GlobalBrand(name=brand, slug=slugify(brand), is_active=True))
        await session.flush()

        # Catalog hierarchy: link brands to the categories they belong to.
        from app.models.catalog import GlobalBrandCategory
        links = {"telefonlar": ["apple", "samsung", "xiaomi"], "avtomobillar": ["chevrolet"]}
        for cat_slug, brand_slugs in links.items():
            cat = await session.scalar(select(GlobalCategory).where(GlobalCategory.slug == cat_slug))
            if not cat:
                continue
            for bslug in brand_slugs:
                brand = await session.scalar(select(GlobalBrand).where(GlobalBrand.slug == bslug))
                if brand and not await session.get(GlobalBrandCategory, (brand.id, cat.id)):
                    session.add(GlobalBrandCategory(brand_id=brand.id, category_id=cat.id))

    log.info("seed complete")


# Variant axes by category kind.
_VARIANTS = {
    "phone": [
        {"key": "color", "label": "Color", "values": ["Black", "White", "Blue", "Green", "Purple", "Titanium"]},
        {"key": "storage", "label": "Storage", "values": ["128GB", "256GB", "512GB", "1TB"]},
    ],
    "laptop": [
        {"key": "ram", "label": "RAM", "values": ["8GB", "16GB", "32GB"]},
        {"key": "storage", "label": "Storage", "values": ["256GB", "512GB", "1TB"]},
        {"key": "color", "label": "Color", "values": ["Silver", "Space Gray", "Black"]},
    ],
    "car": [
        {"key": "color", "label": "Color", "values": ["White", "Black", "Silver", "Gray", "Red"]},
        {"key": "year", "label": "Year", "values": ["2023", "2024", "2025"]},
        {"key": "position", "label": "Position", "values": ["1", "2", "3", "4"]},
    ],
    "tablet": [
        {"key": "color", "label": "Color", "values": ["Black", "Silver", "Blue"]},
        {"key": "storage", "label": "Storage", "values": ["64GB", "128GB", "256GB"]},
    ],
    "watch": [
        {"key": "color", "label": "Color", "values": ["Black", "Silver", "Gold"]},
        {"key": "size", "label": "Size", "values": ["40mm", "44mm", "46mm"]},
    ],
    "tv": [{"key": "size", "label": "Size", "values": ['43"', '50"', '55"', '65"', '75"']}],
    "audio": [{"key": "color", "label": "Color", "values": ["Black", "White"]}],
    "appliance": [{"key": "color", "label": "Color", "values": ["White", "Silver", "Black"]}],
}

# Full global catalog: category -> (schema_code, kind, {brand: [models]})
_CATALOG = {
    "Telefonlar": ("phone", "phone", {
        "Apple": ["iPhone 15 Pro Max", "iPhone 15 Pro", "iPhone 15", "iPhone 14 Pro Max", "iPhone 14", "iPhone 13"],
        "Samsung": ["Galaxy S24 Ultra", "Galaxy S24", "Galaxy A55", "Galaxy A35", "Galaxy A15"],
        "Xiaomi": ["Redmi Note 13 Pro", "Redmi Note 13", "Redmi 13C", "Poco X6 Pro", "14 Pro"],
        "Realme": ["12 Pro+", "C67", "Note 50"],
        "Infinix": ["Note 40", "Hot 40", "Zero 30"],
    }),
    "Noutbuklar": ("laptop", "laptop", {
        "Apple": ["MacBook Air 13 M3", "MacBook Air 15 M3", "MacBook Pro 14 M3"],
        "Asus": ["Vivobook 15", "ROG Strix G16", "Zenbook 14"],
        "Lenovo": ["IdeaPad 3", "ThinkPad E14", "Legion 5"],
        "HP": ["Pavilion 15", "Victus 16", "ProBook 450"],
        "Acer": ["Aspire 5", "Nitro 5"],
    }),
    "Planshetlar": ("tablet_generic", "tablet", {
        "Apple": ["iPad 10.9", "iPad Air", "iPad Pro 11"],
        "Samsung": ["Galaxy Tab S9", "Galaxy Tab A9"],
        "Xiaomi": ["Pad 6"],
    }),
    "Smart soatlar": ("watch_generic", "watch", {
        "Apple": ["Watch Series 9", "Watch SE", "Watch Ultra 2"],
        "Samsung": ["Galaxy Watch 6", "Galaxy Watch FE"],
        "Xiaomi": ["Watch S3", "Redmi Watch 4"],
        "Amazfit": ["GTR 4", "Bip 5"],
    }),
    "Televizorlar": ("tv_generic", "tv", {
        "Samsung": ["Crystal UHD", "QLED Q60"],
        "LG": ["UHD UR78", "OLED B4"],
        "Artel": ["UHD Smart", "FHD"],
        "Xiaomi": ["TV A2", "TV A Pro"],
    }),
    "Maishiy texnika": ("appliance_generic", "appliance", {
        "Artel": ["Konditsioner", "Muzlatgich", "Kir yuvish mashinasi"],
        "Samsung": ["Konditsioner", "Muzlatgich"],
        "LG": ["Konditsioner", "Kir yuvish mashinasi"],
        "Midea": ["Konditsioner"],
    }),
    "Avtomobillar": ("car", "car", {
        "Chevrolet": ["Cobalt", "Nexia 3", "Onix", "Tracker", "Malibu 2", "Captiva"],
        "BYD": ["Chazor", "Song Plus"],
        "Kia": ["K5", "Sportage"],
        "Hyundai": ["Sonata", "Tucson"],
    }),
    "Audio": ("audio_generic", "audio", {
        "Apple": ["AirPods Pro 2", "AirPods 3"],
        "Samsung": ["Galaxy Buds 2 Pro"],
        "JBL": ["Tune 520BT", "Flip 6"],
    }),
}

_IDENTITY_SCHEMAS = {  # schema_code -> identity fields for that category kind
    "phone": [("imei1", "IMEI 1", True), ("imei2", "IMEI 2", False), ("serial", "Serial", False)],
    "laptop": [("serial", "Serial number", True)],
    "car": [("vin", "VIN", True), ("plate", "Plate", False), ("tech_passport", "Tech passport", True)],
}


async def catalog() -> None:
    """Seed a complete global catalog (categories → brands → models + variants).
    Idempotent: existing entries are skipped."""
    from slugify import slugify as _slug
    from app.models.catalog import (
        GlobalBrand, GlobalBrandCategory, GlobalCategory, GlobalModel,
        ProductTypeSchema, ProductTypeSchemaField,
    )

    async with session_scope() as session:
        for cat_name, (schema_code, kind, brands) in _CATALOG.items():
            # Schema (with identity fields for phone/laptop/car)
            schema = await session.scalar(select(ProductTypeSchema).where(ProductTypeSchema.code == schema_code))
            if not schema:
                schema = ProductTypeSchema(code=schema_code, name=f"{cat_name} attributes", is_active=True)
                session.add(schema)
                await session.flush()
                for i, (key, label, uniq) in enumerate(_IDENTITY_SCHEMAS.get(kind, [])):
                    session.add(ProductTypeSchemaField(
                        schema_id=schema.id, field_key=key, field_label=label, field_type="text",
                        required=uniq, is_identity=uniq, uniqueness_scope="tenant" if uniq else "none", display_order=i))

            cat_slug = _slug(cat_name)
            cat = await session.scalar(select(GlobalCategory).where(GlobalCategory.slug == cat_slug))
            if not cat:
                cat = GlobalCategory(name=cat_name, slug=cat_slug, schema_id=schema.id, is_active=True)
                session.add(cat)
                await session.flush()

            for brand_name, models in brands.items():
                bslug = _slug(brand_name)
                brand = await session.scalar(select(GlobalBrand).where(GlobalBrand.slug == bslug))
                if not brand:
                    brand = GlobalBrand(name=brand_name, slug=bslug, is_active=True)
                    session.add(brand)
                    await session.flush()
                if not await session.get(GlobalBrandCategory, (brand.id, cat.id)):
                    session.add(GlobalBrandCategory(brand_id=brand.id, category_id=cat.id))
                for model_name in models:
                    mslug = _slug(f"{brand_name}-{model_name}")
                    exists = await session.scalar(select(GlobalModel).where(GlobalModel.brand_id == brand.id, GlobalModel.slug == mslug))
                    if not exists:
                        session.add(GlobalModel(
                            brand_id=brand.id, name=model_name, slug=mslug,
                            default_category_id=cat.id, schema_id=schema.id,
                            variant_attributes=_VARIANTS.get(kind, []), is_active=True))
            await session.flush()
    log.info("catalog seeded")


async def demo() -> None:
    """Create a demo tenant with clients, products, installments, payments so the
    panels show realistic data. Idempotent (skips if the demo tenant exists)."""
    from datetime import date, datetime, timedelta, timezone

    from app.core.enums import Currency, TenantStatus
    from app.models.catalog import GlobalCategory
    from app.models.platform import Plan, Tenant
    from app.models.tenant import Client, TenantAdmin, TenantSettings
    from app.services import installment_service, payment_service, product_service

    async with session_scope() as session:
        if await session.scalar(select(Tenant).where(Tenant.slug == "demo-market")):
            log.info("demo already exists; skipping")
            return

        plan = (await session.execute(select(Plan).where(Plan.slug == "standard"))).scalars().first()
        owner_tg = settings.owner_telegram_ids[0] if settings.owner_telegram_ids else 1
        now = datetime.now(tz=timezone.utc)

        tenant = Tenant(
            business_name="Demo Rassrochka Market", slug="demo-market",
            owner_telegram_id=owner_tg, owner_full_name="Demo Owner", owner_phone="+998901234567",
            bot_username="demo_market_bot", status=TenantStatus.ACTIVE, plan_id=plan.id if plan else None,
            billing_currency=Currency.UZS, balance=1_000_000, activated_at=now,
            next_billing_at=now + timedelta(days=20),
        )
        session.add(tenant)
        await session.flush()
        session.add(TenantSettings(tenant_id=tenant.id, business_name=tenant.business_name,
                                   default_currency=Currency.UZS, default_annual_percent=24, support_contact="@demo_support"))
        session.add(TenantAdmin(tenant_id=tenant.id, telegram_id=owner_tg, full_name="Demo Owner", role="owner", is_active=True))
        await session.flush()

        cat = (await session.execute(select(GlobalCategory).where(GlobalCategory.slug == "telefonlar"))).scalars().first()

        clients = []
        sample = [("Aziz Karimov", "+998901112233"), ("Dilnoza Yusupova", "+998935554433"),
                  ("Sardor Aliyev", "+998977778899"), ("Malika Tosheva", "+998901230000")]
        for i, (name, phone) in enumerate(sample):
            c = Client(tenant_id=tenant.id, full_name=name, phone=phone, telegram_id=500000 + i)
            session.add(c)
            await session.flush()
            clients.append(c)

        # Products with unique IMEI identity
        imeis = ["356789101112131", "356789101112148", "356789101112155"]
        prods = []
        for i, imei in enumerate(imeis):
            p = await product_service.create_product(
                session, tenant.id, name=f"iPhone 1{4+i} Pro", category_id=cat.id if cat else None,
                base_price=12_000_000 + i * 1_000_000, currency=Currency.UZS,
                dynamic_attrs={"imei1": imei, "color": ["black", "blue", "white"][i], "storage": "256GB"})
            prods.append(p)

        # Installments (mix of progress) + an approved payment on the first
        for i, c in enumerate(clients[:3]):
            inst = await installment_service.create_installment(
                session, tenant.id, client_id=c.id, product_id=prods[i].id,
                product_label=prods[i].name, product_price=prods[i].base_price,
                down_payment=2_000_000, annual_percent=24, term_months=12,
                first_payment_date=date.today() - timedelta(days=i * 30))
            if i == 0:
                pay = await payment_service.create_payment(
                    session, tenant.id, client_id=c.id, installment_id=inst.id,
                    amount=1_000_000, method="cash", submitted_via="admin",
                    submitted_by_telegram_id=c.telegram_id)
                await payment_service.approve_payment(session, pay, admin_id="demo")
            if i == 1:
                # leave a pending payment for the approvals demo
                await payment_service.create_payment(
                    session, tenant.id, client_id=c.id, installment_id=inst.id,
                    amount=900_000, method="cash", submitted_via="bot",
                    submitted_by_telegram_id=c.telegram_id)

    log.info("demo data created: tenant 'Demo Rassrochka Market' with clients/products/installments/payments")


def main() -> None:
    parser = argparse.ArgumentParser(prog="app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("seed", help="Seed owner, default plans, settings, sample catalog")
    sub.add_parser("catalog", help="Seed the full global catalog (categories/brands/models/variants)")
    sub.add_parser("demo", help="Create a demo tenant with sample data")
    args = parser.parse_args()
    if args.command == "seed":
        asyncio.run(seed())
    elif args.command == "catalog":
        asyncio.run(catalog())
    elif args.command == "demo":
        asyncio.run(demo())


if __name__ == "__main__":
    main()
