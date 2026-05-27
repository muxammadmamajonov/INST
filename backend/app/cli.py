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


# Tier structure — single source of truth for limits & feature flags.
# `features` JSONB carries fine-grained feature gates the rest of the app
# reads via plan_service.feature_gate(tenant, key).
DEFAULT_PLANS = [
    dict(
        name="Demo", price=0, demo_available=True, demo_days=7,
        broadcast_enabled=False, platform_ads_enabled=True,
        client_limit=5, product_limit=3, active_installment_limit=5,
        admin_limit=1, storage_limit_mb=50,
        analytics_level=AnalyticsLevel.BASIC, sort_order=0,
        description="7-kunlik bepul sinov / 7-дневный бесплатный пробный период",
        features=dict(
            exports=False, contract_pdf=False, custom_templates=False,
            collection_notes=True, audit_log=False,
            risk_scoring=False, ai_assistant=False, multi_branch=False,
            priority_support=False,
        ),
    ),
    dict(
        name="Starter", price=99000, demo_available=False, demo_days=0,
        broadcast_enabled=False, platform_ads_enabled=True,  # ad-supported
        client_limit=50, product_limit=50, active_installment_limit=100,
        admin_limit=1, storage_limit_mb=500,
        analytics_level=AnalyticsLevel.BASIC, sort_order=1,
        description="Kichik biznes uchun / Для малого бизнеса. Reklama qo'llab-quvvatlangan.",
        features=dict(
            exports="basic", contract_pdf=False, custom_templates=False,
            collection_notes=True, audit_log=False,
            risk_scoring="basic", ai_assistant=False, multi_branch=False,
            priority_support=False,
        ),
    ),
    dict(
        name="Business", price=299000, demo_available=False, demo_days=0,
        broadcast_enabled=True, platform_ads_enabled=False,
        client_limit=500, product_limit=500, active_installment_limit=1000,
        admin_limit=3, storage_limit_mb=5000,
        analytics_level=AnalyticsLevel.ADVANCED, sort_order=2,
        description="O'rtacha biznes uchun / Для среднего бизнеса. Reklama yo'q.",
        features=dict(
            exports="full", contract_pdf=True, custom_templates=True,
            collection_notes=True, audit_log=True,
            risk_scoring="full", ai_assistant=False, multi_branch=False,
            priority_support=True,
        ),
    ),
    dict(
        name="Pro", price=599000, demo_available=False, demo_days=0,
        broadcast_enabled=True, platform_ads_enabled=False,
        client_limit=None, product_limit=None, active_installment_limit=None,
        admin_limit=10, storage_limit_mb=None,
        analytics_level=AnalyticsLevel.ADVANCED, sort_order=3,
        description="Premium / Премиум. Hammasi cheksiz + AI + multi-filial.",
        features=dict(
            exports="full", contract_pdf=True, custom_templates=True,
            collection_notes=True, audit_log=True,
            risk_scoring="full", ai_assistant=True, multi_branch=True,
            priority_support=True,
        ),
    ),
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

        # Plans — UPSERT by slug. Re-seeding refreshes prices/limits
        # without breaking tenants that already reference a plan.
        new_slugs: set[str] = set()
        for spec in DEFAULT_PLANS:
            slug = slugify(spec["name"])
            new_slugs.add(slug)
            existing = await session.scalar(select(Plan).where(Plan.slug == slug))
            if not existing:
                session.add(Plan(slug=slug, currency=Currency.UZS, billing_period_days=30, is_active=True, **spec))
                log.info("created plan %s", spec["name"])
            else:
                for k, v in spec.items():
                    setattr(existing, k, v)
                existing.is_active = True
                log.info("updated plan %s", spec["name"])
        # Deactivate any legacy plan not in the new tier set. Tenants on those
        # plans keep working (FK is intact), but they're hidden from new pickers.
        legacy = await session.execute(select(Plan).where(Plan.slug.notin_(new_slugs)))
        for p in legacy.scalars():
            if p.is_active:
                p.is_active = False
                log.info("deactivated legacy plan %s", p.name)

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
    "console": [{"key": "storage", "label": "Storage", "values": ["512GB", "1TB", "2TB"]}],
    "furniture": [{"key": "color", "label": "Color", "values": ["Oak", "White", "Walnut", "Black"]}],
}

# Russian display names for the 10 top-level categories.
_CATEGORY_RU = {
    "Telefonlar":      "Телефоны",
    "Noutbuklar":      "Ноутбуки",
    "Planshetlar":     "Планшеты",
    "Smart soatlar":   "Умные часы",
    "Televizorlar":    "Телевизоры",
    "Maishiy texnika": "Бытовая техника",
    "Avtomobillar":    "Автомобили",
    "Audio":           "Аудио",
    "Konsollar":       "Игровые консоли",
    "Mebel":           "Мебель",
}


# Full global catalog: category -> (schema_code, kind, {brand: [models]})
# 10 categories × 10 brands × 10 models = 1000 catalog entries.
# Idempotent — re-running `python -m app.cli catalog` skips existing rows.
_CATALOG = {
    "Telefonlar": ("phone", "phone", {
        "Apple":    ["iPhone 15 Pro Max", "iPhone 15 Pro", "iPhone 15 Plus", "iPhone 15", "iPhone 14 Pro Max", "iPhone 14 Pro", "iPhone 14", "iPhone 13", "iPhone 12", "iPhone SE 3"],
        "Samsung":  ["Galaxy S24 Ultra", "Galaxy S24+", "Galaxy S24", "Galaxy S23 FE", "Galaxy A55", "Galaxy A35", "Galaxy A25", "Galaxy A15", "Galaxy M55", "Galaxy M15"],
        "Xiaomi":   ["14 Ultra", "14 Pro", "14", "13T Pro", "Redmi Note 13 Pro+", "Redmi Note 13 Pro", "Redmi Note 13", "Redmi 13C", "Poco X6 Pro", "Poco F6"],
        "Realme":   ["GT 6", "12 Pro+", "12 Pro", "12+", "12", "C67", "C65", "C61", "Note 50", "Note 60"],
        "Infinix":  ["Zero 30", "Note 40 Pro", "Note 40", "Hot 40 Pro", "Hot 40", "Smart 8", "Smart 7", "GT 10 Pro", "Zero 5G", "X3"],
        "Honor":    ["Magic 6 Pro", "Magic 6", "200 Pro", "200", "X9b", "X9", "X8", "X7b", "Magic V2", "90"],
        "Oppo":     ["Find X7 Ultra", "Find X7", "Reno 11 Pro", "Reno 11", "A79", "A58", "A38", "A18", "F25 Pro", "F23"],
        "Vivo":     ["X100 Pro", "X100", "V30 Pro", "V30", "Y100", "Y36", "Y28", "Y17s", "T3 Pro", "T3"],
        "Tecno":    ["Camon 30 Pro", "Camon 30", "Spark 20 Pro", "Spark 20", "Pova 6", "Pova 5", "Pop 8", "Pop 7", "Phantom V2", "Phantom X2"],
        "Google":   ["Pixel 8 Pro", "Pixel 8", "Pixel 8a", "Pixel 7 Pro", "Pixel 7", "Pixel 7a", "Pixel 6 Pro", "Pixel 6", "Pixel 6a", "Pixel Fold"],
    }),
    "Noutbuklar": ("laptop", "laptop", {
        "Apple":    ["MacBook Air 13 M3", "MacBook Air 15 M3", "MacBook Pro 14 M3", "MacBook Pro 14 M3 Pro", "MacBook Pro 16 M3 Max", "MacBook Air 13 M2", "MacBook Pro 14 M2", "iMac 24 M3", "Mac mini M2", "Mac Studio M2"],
        "Asus":     ["Vivobook 15", "Vivobook 16", "ZenBook 14", "ZenBook Duo", "ROG Strix G16", "ROG Strix G18", "TUF Gaming A15", "TUF Gaming F15", "ExpertBook B5", "ProArt Studiobook"],
        "Lenovo":   ["IdeaPad 3", "IdeaPad 5", "IdeaPad Slim 5", "ThinkPad E14", "ThinkPad E16", "ThinkPad X1 Carbon", "Legion 5", "Legion 7", "Yoga Slim 7", "Yoga 9i"],
        "HP":       ["Pavilion 14", "Pavilion 15", "Pavilion Plus 14", "Victus 15", "Victus 16", "OMEN 16", "OMEN Transcend 16", "EliteBook 840", "ProBook 450", "Spectre x360 14"],
        "Acer":     ["Aspire 3", "Aspire 5", "Aspire 7", "Nitro V 15", "Nitro V 16", "Predator Helios 16", "Predator Helios Neo", "Swift Go 14", "TravelMate P4", "ConceptD 7"],
        "Dell":     ["Inspiron 14", "Inspiron 15", "Inspiron 16", "XPS 13", "XPS 14", "XPS 15", "XPS 16", "Latitude 5450", "Precision 5680", "G15 Gaming"],
        "MSI":      ["Modern 14", "Modern 15", "Prestige 14 AI", "Prestige 16", "Cyborg 15", "Katana 15", "Stealth 14", "Sword 16", "Raider GE78", "Titan GT77"],
        "Huawei":   ["MateBook D14", "MateBook D16", "MateBook 14", "MateBook 14s", "MateBook 16s", "MateBook X Pro", "MateBook E", "MateBook GT 14", "MagicBook 14", "MagicBook X16"],
        "Samsung":  ["Galaxy Book4", "Galaxy Book4 Pro", "Galaxy Book4 Pro 360", "Galaxy Book4 Edge", "Galaxy Book4 Ultra", "Galaxy Book3 360", "Galaxy Book2 Pro", "Galaxy Chromebook 2", "Notebook 9", "Odyssey"],
        "Xiaomi":   ["RedmiBook 15", "RedmiBook 16", "Mi NoteBook 14", "Mi NoteBook Pro 14", "Mi NoteBook Pro 15", "Book Pro 14 2024", "Book Pro 16 2024", "Book Air 13", "Gaming Laptop", "Notebook Ultra"],
    }),
    "Planshetlar": ("tablet_generic", "tablet", {
        "Apple":    ["iPad 10.9", "iPad Air 11", "iPad Air 13", "iPad Pro 11 M4", "iPad Pro 13 M4", "iPad mini 6", "iPad 9", "iPad Pro 12.9 M2", "iPad Air 5", "iPad mini A17 Pro"],
        "Samsung":  ["Galaxy Tab S9 Ultra", "Galaxy Tab S9+", "Galaxy Tab S9", "Galaxy Tab S9 FE+", "Galaxy Tab S9 FE", "Galaxy Tab A9+", "Galaxy Tab A9", "Galaxy Tab Active5", "Galaxy Tab S10 Ultra", "Galaxy Tab S10+"],
        "Xiaomi":   ["Pad 6", "Pad 6 Pro", "Pad 6 Max 14", "Redmi Pad SE", "Redmi Pad Pro", "Mi Pad 5", "Pad 7 Pro", "Pad 7", "Pad 6S Pro", "Book S"],
        "Huawei":   ["MatePad 11.5", "MatePad Pro 11", "MatePad Pro 13.2", "MatePad Air", "MatePad SE", "MatePad T 10s", "MatePad C7", "MatePad Paper", "MatePad PaperMatte", "MatePad 12 X"],
        "Lenovo":   ["Tab M10 Plus", "Tab M11", "Tab P11 Pro", "Tab P12", "Tab Extreme", "Yoga Tab 13", "Tab K10", "Tab M9", "Tab P12 Pro", "IdeaTab L8"],
        "Honor":    ["Pad 9", "Pad 8", "Pad X8", "Pad X9", "Pad V8 Pro", "MagicPad 13", "Pad 8 Pro", "Pad X8 Pro", "Pad 6", "Pad 5"],
        "Realme":   ["Pad 2", "Pad X", "Pad mini", "Pad", "Pad 12", "Pad 2 Lite", "Pad NEO", "Pad X 5G", "Pad SE", "Pad 11"],
        "Oppo":     ["Pad Air 2", "Pad 2", "Pad Air", "Pad Neo", "Pad 3 Pro", "Pad 3", "Pad 4", "Pad Mini", "Pad 2 Pro", "Pad SE"],
        "Vivo":     ["Pad 2", "Pad Air", "Pad 3 Pro", "Pad 3", "Pad X", "Pad Pro", "Pad Mini", "Pad SE", "Pad Pro 13", "Pad Note"],
        "Amazon":   ["Fire HD 10", "Fire HD 8", "Fire Max 11", "Fire 7", "Fire HD 10 Plus", "Fire HD 8 Plus", "Fire HD 8 Kids", "Fire HD 10 Kids", "Fire 7 Kids", "Fire HD 8 Kids Pro"],
    }),
    "Smart soatlar": ("watch_generic", "watch", {
        "Apple":    ["Watch Ultra 2", "Watch Series 10", "Watch Series 9", "Watch Series 9 41mm", "Watch SE 2", "Watch Ultra", "Watch Series 8", "Watch Series 7", "Watch SE 40mm", "Watch Hermes"],
        "Samsung":  ["Galaxy Watch 7", "Galaxy Watch 7 Ultra", "Galaxy Watch FE", "Galaxy Watch 6", "Galaxy Watch 6 Classic", "Galaxy Watch 5", "Galaxy Watch Active 4", "Galaxy Watch 4 Classic", "Galaxy Watch 3", "Galaxy Watch"],
        "Xiaomi":   ["Watch S3", "Watch S1 Active", "Watch 2 Pro", "Watch H1", "Redmi Watch 4", "Redmi Watch 3", "Redmi Watch 3 Active", "Smart Band 8 Pro", "Smart Band 8", "Smart Band 9"],
        "Amazfit":  ["GTR 4", "GTR 3", "GTS 4", "GTS 4 Mini", "Bip 5", "Bip 5 Unity", "Bip U Pro", "T-Rex Ultra", "T-Rex 2", "Active Edge"],
        "Huawei":   ["Watch 4", "Watch 4 Pro", "Watch GT 4 41mm", "Watch GT 4 46mm", "Watch GT 3", "Watch Fit 3", "Watch Fit 2", "Watch D", "Band 8", "Band 9"],
        "Honor":    ["Watch GS 3", "Watch GS Pro", "Watch 4", "Watch 4 Pro", "Magic Watch 2", "Band 7", "Band 6", "Choice Watch", "Band 9", "Watch GS Mini"],
        "Garmin":   ["Forerunner 965", "Forerunner 265", "Fenix 7 Pro", "Fenix 8", "Epix Pro", "Venu 3", "Venu Sq 2", "Instinct 2", "Vivoactive 5", "Vivomove Trend"],
        "Realme":   ["Watch S2", "Watch 3 Pro", "Watch 3", "Watch S Pro", "Watch S Master", "Band 2", "Watch Pro", "TechLife Watch S100", "Watch T1", "Watch T2"],
        "Oppo":     ["Watch 4 Pro", "Watch X", "Watch SE", "Watch 3 Pro", "Watch 3", "Watch Free", "Band 2", "Band Style", "Watch 2 46mm", "Watch X2"],
        "Vivo":     ["Watch GT", "Watch 3", "Watch 2", "Watch Mini", "Watch SE", "Band 9", "Band 8", "Watch 4", "Watch 4 Pro", "Watch Active"],
    }),
    "Televizorlar": ("tv_generic", "tv", {
        "Samsung":  ["Crystal UHD CU7000 43\"", "Crystal UHD CU8000 50\"", "Crystal UHD CU8500 55\"", "QLED Q60D 50\"", "QLED Q70D 55\"", "QLED Q80D 55\"", "Neo QLED QN90D 55\"", "OLED S90D 55\"", "The Frame LS03D 55\"", "The Serif LS01D 43\""],
        "LG":       ["UHD UR78 43\"", "UHD UR80 50\"", "UHD UR81 55\"", "UHD UR91 65\"", "NanoCell NANO80 55\"", "QNED 80 65\"", "OLED B4 55\"", "OLED C4 55\"", "OLED G4 55\"", "OLED M4 55\""],
        "Sony":     ["BRAVIA X80L 55\"", "BRAVIA X85L 55\"", "BRAVIA X90L 55\"", "BRAVIA X95L 65\"", "BRAVIA 7 75\"", "BRAVIA 8 55\"", "BRAVIA 9 65\"", "A80L OLED 55\"", "A95L OLED 65\"", "X80L 43\""],
        "TCL":      ["P635 50\"", "P635 55\"", "P755 55\"", "C645 55\"", "C655 50\"", "C655 65\"", "C745 55\"", "C805 65\"", "C855 65\"", "X955 85\""],
        "Xiaomi":   ["A2 32\"", "A2 43\"", "A2 50\"", "A Pro 43\"", "A Pro 55\"", "A Pro 65\"", "A 65\"", "A 75\"", "S Mini LED 55\"", "S Mini LED 75\""],
        "Hisense":  ["A6K 50\"", "A6K 55\"", "A6K 65\"", "U6K 55\"", "U7K 55\"", "U7K 65\"", "U8K 55\"", "E7K Pro 55\"", "QD7 55\"", "U9N 75\""],
        "Philips":  ["7000 50\"", "7100 55\"", "7400 65\"", "7600 75\"", "8000 55\"", "8200 65\"", "OLED708 55\"", "OLED808 55\"", "OLED908 65\"", "OLED808 77\""],
        "Artel":    ["UHD Smart 43\"", "UHD Smart 50\"", "UHD Smart 55\"", "FHD 32\"", "FHD 43\"", "QLED 55\"", "QLED 65\"", "OLED 55\"", "Mini LED 65\"", "Premium 75\""],
        "Vizio":    ["D-Series 32\"", "D-Series 43\"", "V-Series 50\"", "V-Series 55\"", "V-Series 65\"", "M-Series 55\"", "M-Series QLED 65\"", "P-Series 75\"", "OLED 55\"", "OLED 65\""],
        "Toshiba":  ["UA3D 43\"", "UA3D 50\"", "UA3D 55\"", "UA4D 65\"", "UF5D 50\"", "UF5D 55\"", "X9900L OLED 55\"", "X9900L OLED 65\"", "C350LP 55\"", "Z570L 75\""],
    }),
    "Maishiy texnika": ("appliance_generic", "appliance", {
        "Samsung":  ["Konditsioner WindFree", "Konditsioner AR12", "Muzlatgich RB37", "Muzlatgich Side-by-side", "Kir yuvish WW90", "Kir yuvish AddWash", "Mikroto'lqinli MS23", "Pechka NV70", "Idish yuvgich DW60", "Changyutgich Jet"],
        "LG":       ["Konditsioner Eco Smart", "Konditsioner Dual Inverter", "Muzlatgich Door-in-Door", "Muzlatgich InstaView", "Kir yuvish AI DD", "Kir yuvish Vivace", "Mikroto'lqinli NeoChef", "Pechka GAS", "Idish yuvgich", "Changyutgich CordZero"],
        "Artel":    ["Konditsioner ART-12", "Konditsioner ART-18", "Muzlatgich 295L", "Muzlatgich 350L", "Kir yuvish 6kg", "Kir yuvish 8kg", "Mikroto'lqinli", "Pechka", "Idish yuvgich", "Plita"],
        "Midea":    ["Konditsioner 9000 BTU", "Konditsioner 12000 BTU", "Muzlatgich", "Kir yuvish 7kg", "Mikroto'lqinli", "Idish yuvgich", "Plita induksion", "Pechka", "Konditsioner Inverter", "Vodogrey"],
        "Hisense":  ["Konditsioner Smart", "Muzlatgich PureFlat", "Kir yuvish", "Mikroto'lqinli", "Idish yuvgich", "Plita gaz", "Pechka", "Konditsioner Eco", "Multisplit", "Vodogrey"],
        "Bosch":    ["Idish yuvgich SMS", "Muzlatgich KGN", "Kir yuvish WAN", "Mikroto'lqinli BFL", "Pechka HBA", "Plita PCH", "Quritgich WTH", "Plita HBN", "Pylesos BGB", "Mikser MUM"],
        "Beko":     ["Muzlatgich RCNA", "Kir yuvish WTV", "Idish yuvgich BDFN", "Plita FSE", "Mikroto'lqinli MGB", "Pechka BIM", "Quritgich DHX", "Multipech", "Plita induksion", "Pylesos"],
        "Whirlpool":["Muzlatgich W-Series", "Kir yuvish FreshCare", "Idish yuvgich W-Coll", "Plita gaz", "Mikroto'lqinli", "Pechka built-in", "Plita induksion", "Quritgich", "Konditsioner", "Multipech"],
        "Indesit":  ["Muzlatgich BIA", "Kir yuvish IWUC", "Idish yuvgich DSFE", "Plita IS5G5", "Mikroto'lqinli MWI", "Pechka FI4", "Plita induksion", "Quritgich", "Multipech", "Vodogrey"],
        "Gorenje":  ["Muzlatgich RK", "Kir yuvish W7", "Idish yuvgich GS", "Plita GW", "Mikroto'lqinli BM", "Pechka BO", "Plita induksion", "Quritgich D", "Multipech", "Vodogrey"],
    }),
    "Avtomobillar": ("car", "car", {
        "Chevrolet":["Cobalt", "Nexia 3", "Onix Premier", "Onix Active", "Tracker LT", "Tracker Premier", "Malibu 2 LT", "Captiva", "Spark", "Lacetti"],
        "BYD":      ["Chazor", "Song Plus", "Song Plus DM-i", "Han", "Seal", "Yuan Plus", "Atto 3", "Dolphin", "Seagull", "Tang"],
        "Kia":      ["K5", "Sportage", "Sorento", "Carnival", "Rio", "Cerato", "Picanto", "Seltos", "Sonet", "Stinger"],
        "Hyundai":  ["Sonata", "Tucson", "Santa Fe", "Elantra", "Accent", "Creta", "Palisade", "IONIQ 5", "IONIQ 6", "Kona"],
        "Toyota":   ["Camry", "Corolla", "RAV4", "Highlander", "Land Cruiser 300", "Prado", "Hilux", "Yaris", "C-HR", "Avalon"],
        "Honda":    ["Civic", "Accord", "CR-V", "HR-V", "Pilot", "Odyssey", "Fit", "Ridgeline", "Passport", "Insight"],
        "Mitsubishi":["ASX", "Outlander", "Lancer", "Pajero Sport", "L200", "Eclipse Cross", "Outlander PHEV", "Galant", "Mirage", "Xpander"],
        "Nissan":   ["Sentra", "Altima", "Maxima", "Rogue", "Murano", "Pathfinder", "X-Trail", "Qashqai", "Patrol", "Sunny"],
        "Geely":    ["Coolray", "Emgrand", "Tugella", "Atlas", "Monjaro", "Okavango", "Boyue", "Vision", "Geometry C", "Preface"],
        "Volkswagen":["Polo", "Jetta", "Passat", "Tiguan", "Touareg", "Atlas", "ID.4", "T-Roc", "Golf", "Arteon"],
    }),
    "Audio": ("audio_generic", "audio", {
        "Apple":    ["AirPods Pro 2 USB-C", "AirPods 4", "AirPods 4 ANC", "AirPods Max", "AirPods Pro 2", "AirPods 3", "AirPods 2", "HomePod", "HomePod mini", "HomePod 2"],
        "Samsung":  ["Galaxy Buds 3 Pro", "Galaxy Buds 3", "Galaxy Buds 2 Pro", "Galaxy Buds 2", "Galaxy Buds FE", "Galaxy Buds Live", "Galaxy Buds+", "Galaxy Buds Pro", "Soundbar Q990D", "Soundbar S60D"],
        "JBL":      ["Tune 520BT", "Tune 720BT", "Tune 770NC", "Live 660NC", "Live 770NC", "Flip 6", "Flip 7", "Charge 5", "Charge 6", "Boombox 3"],
        "Sony":     ["WH-1000XM5", "WH-1000XM6", "WF-1000XM5", "WF-1000XM6", "LinkBuds S", "LinkBuds", "ULT Wear", "ULT Tower 10", "SRS-XB100", "SRS-XG500"],
        "Bose":     ["QuietComfort Ultra", "QuietComfort 45", "QuietComfort 50", "QC Ultra Earbuds", "QC Earbuds II", "SoundLink Flex", "SoundLink Revolve+ II", "Sport Earbuds", "Smart Soundbar 900", "Solo 5"],
        "Marshall": ["Acton III", "Stanmore III", "Woburn III", "Emberton II", "Willen", "Major IV", "Major V", "Monitor II ANC", "Motif II A.N.C.", "Middleton"],
        "Beats":    ["Studio Pro", "Solo 4", "Solo Buds", "Studio Buds+", "Studio Buds", "Beats Pill 2024", "Flex", "Powerbeats Pro 2", "Fit Pro", "Solo3 Wireless"],
        "Soundcore":["Liberty 4 NC", "Liberty 4 Pro", "Liberty 4", "Liberty Air 2 Pro", "Space One", "Q45", "Q30", "Q35", "P40i", "AeroFit Pro"],
        "Edifier":  ["W820NB Plus", "NB2 Pro", "NeoBuds Pro 2", "X3 Lite", "R1280T", "R1380T", "P12", "R2750DB", "S350DB", "M60"],
        "Xiaomi":   ["Buds 5 Pro", "Buds 5", "Buds 4 Pro", "Buds 4", "Buds 3 Star Wars", "Redmi Buds 6 Pro", "Redmi Buds 6", "Redmi Buds 5 Pro", "Redmi Buds 5", "Smart Speaker IR"],
    }),
    "Konsollar": ("console_generic", "console", {
        "Sony PlayStation": ["PS5 Pro", "PS5", "PS5 Slim", "PS5 Digital", "DualSense Edge", "DualSense", "PlayStation VR2", "Pulse Elite", "Access Controller", "PSP Camera HD"],
        "Xbox":     ["Xbox Series X", "Xbox Series S", "Xbox Series X 2TB", "Xbox One X", "Xbox One S", "Wireless Controller", "Elite Controller Series 2", "Adaptive Controller", "Stereo Headset", "Kinect"],
        "Nintendo": ["Switch OLED", "Switch", "Switch Lite", "Switch 2", "Switch Pro Controller", "Joy-Con Pair", "Joy-Con Charging Grip", "Ring Fit", "Labo Kit", "Switch Sports Set"],
        "Steam Deck":["Deck OLED 512GB", "Deck OLED 1TB", "Deck 256GB", "Deck 64GB", "Steam Controller", "Steam Link", "Steam Index VR", "Steam Index Headset", "Steam Index Controllers", "Steam Deck Dock"],
        "ROG":      ["Ally Z1 Extreme", "Ally Z1", "Ally X", "Ally OLED", "Strix Controller", "Delta Headset", "Falchion Ace", "Claymore II", "Cetra True Wireless", "Cetra II"],
        "Razer":    ["Wolverine V2 Pro", "Edge Handheld", "Kishi V2", "Huntsman V3 Pro", "BlackWidow V4 Pro", "BlackShark V2 Pro", "Kraken V3", "Naga V2 Pro", "DeathAdder V3 Pro", "Basilisk V3"],
        "Logitech G":["G Cloud Handheld", "G Pro X Superlight 2", "G502 X Plus", "G733 LIGHTSPEED", "G535 LIGHTSPEED", "G915 X LIGHTSPEED", "G Pro X TKL", "G29 Driving Force", "G923", "Astro A50 X"],
        "Legion":   ["Go", "Go 16", "Go S", "Glasses", "Lite Controller", "M600s Mouse", "K500 RGB", "Glasses Compact", "M500 RGB", "Game Headset"],
        "MSI":      ["Claw 8", "Claw A1M", "Force GC30", "IMMERSE GH50", "IMMERSE GV60", "Force GC20 V2", "IMMERSE GH61", "IMMERSE GH30", "IMMERSE GH40", "Pulse GP65"],
        "Atari":    ["VCS Onyx", "VCS Black Walnut", "VCS Modern Controller", "VCS Classic Joystick", "2600+", "7800+", "Recharged Collection", "Mini Recharged", "Joystick Plus", "Wired Controller"],
    }),
    "Mebel": ("furniture_generic", "furniture", {
        "IKEA":     ["HEMNES Karavot", "MALM Karavot", "BRIMNES Komod", "BILLY Kitabhojka", "KIVIK Divan", "EKTORP Divan", "POÄNG Kreslo", "MARKUS Ofis kresloti", "LACK Stol", "INGATORP Yemak stoli"],
        "Hoff":     ["Quartz Karavot", "Verona Komod", "Milano Divan", "Roma Kreslo", "Florence Stol", "Pisa Shkaf", "Torino Yotoq", "Venice Yemak stoli", "Genova Ofis stoli", "Napoli Kitabhojka"],
        "Lerom":    ["Romeo Karavot 160", "Olivia Komod", "Verona Shkaf", "Bari Divan", "Capri Kreslo", "Sicilia Yemak stoli", "Palermo Stol", "Catania Yotoq", "Vesuvio Ofis stoli", "Etna Kitabhojka"],
        "Olimp":    ["Standart Karavot", "Lux Karavot", "Hozyaika Komod", "Tradision Shkaf", "Verona Divan", "Modern Kreslo", "Klassik Yemak stoli", "Bolalar yotoq", "Talaba stoli", "Universal Stelaj"],
        "Mr.Doors": ["Modern Karavot", "Standart Yotoq", "Lux Komod", "Premium Shkaf", "Klassik Divan", "Eco Kreslo", "Compact Stol", "Office Stol", "Bukva Polk", "Stelaj"],
        "Askona":   ["Smart Matras", "Compact Matras", "Comfort Matras", "Sleep Smart", "Sleep Style", "Cocoon", "Premium Sky", "Hi-Box", "Genesis Forest", "Genesis Ocean"],
        "Orma":     ["Standart Matras", "Premium Matras", "Memory Foam", "Cocon", "Comfort Plus", "Luxe", "Eco", "Spring", "Spring Plus", "Royal"],
        "Ascona":   ["Sleep Lab", "Smart Lite", "Comfort Pro", "Active Memory", "Premium Sky", "Hi-Tech", "Bio-Tech", "Spring Wave", "Spring Plus", "Luxe"],
        "Belmebel": ["Klassik Yotoq", "Modern Yotoq", "Eco Komod", "Standart Shkaf", "Lux Divan", "Eco Kreslo", "Office Stol", "Yemak Stoli", "Bolalar mebeli", "Kitabhojka"],
        "Stolplit": ["Standart Yotoq", "Lux Komod", "Verona Shkaf", "Modern Divan", "Klassik Kreslo", "Bolalar Polka", "Talaba Stoli", "Yemak Yashik", "Office Komplekt", "Stelaj"],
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
                cat = GlobalCategory(
                    name=cat_name, name_ru=_CATEGORY_RU.get(cat_name),
                    slug=cat_slug, schema_id=schema.id, is_active=True,
                )
                session.add(cat)
                await session.flush()
            elif cat.name_ru is None and cat_name in _CATEGORY_RU:
                # Backfill RU name on existing rows so re-running the seed
                # populates translations without touching anything else.
                cat.name_ru = _CATEGORY_RU[cat_name]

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
