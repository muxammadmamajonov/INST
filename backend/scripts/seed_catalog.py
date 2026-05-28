"""Seed the global product catalog with popular categories / brands / models.

Run once after the catalog migration:

    python -m scripts.seed_catalog

Idempotent — re-running upserts by slug.
"""
from __future__ import annotations

import asyncio
import logging
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import SessionLocal
from app.models import CatalogBrand, CatalogCategory, CatalogModel

log = logging.getLogger(__name__)

# Compact template for phone-style variants (color × storage).
PHONE_TPL: dict[str, list[str]] = {
    "color":   ["Black", "White", "Blue", "Green", "Purple", "Red", "Gold"],
    "storage": ["64GB", "128GB", "256GB", "512GB", "1TB"],
}
LAPTOP_TPL: dict[str, list[str]] = {
    "color":   ["Silver", "Space Gray", "Midnight"],
    "ram":     ["8GB", "16GB", "32GB", "64GB"],
    "storage": ["256GB SSD", "512GB SSD", "1TB SSD", "2TB SSD"],
}
APPLIANCE_TPL: dict[str, list[str]] = {
    "color":    ["White", "Silver", "Black"],
    "capacity": ["6kg", "7kg", "8kg", "9kg", "10kg"],
}
TV_TPL: dict[str, list[str]] = {
    "size":       ["32\"", "43\"", "50\"", "55\"", "65\"", "75\""],
    "resolution": ["HD", "Full HD", "4K UHD", "8K UHD"],
}
CAR_TPL: dict[str, list[str]] = {
    "color":        ["White", "Black", "Silver", "Blue", "Red"],
    "transmission": ["Manual", "Automatic"],
    "engine":       ["1.2L", "1.4L", "1.6L", "1.8L", "2.0L"],
}

# (category_slug, name_uz, name_ru, icon, sort) +
#   [(brand_slug, brand_name, model_slug, model_name, year, template, suggested_price_uzs)]
CATALOG: list[tuple[tuple[str, str, str, str, int], list[tuple[str, str, str, str, int | None, dict, int | None]]]] = [
    (
        ("phone", "Telefon", "Телефон", "Smartphone", 10),
        [
            ("apple", "Apple", "iphone-15-pro-max", "iPhone 15 Pro Max", 2023, PHONE_TPL, 17_000_000),
            ("apple", "Apple", "iphone-15-pro",     "iPhone 15 Pro",     2023, PHONE_TPL, 14_500_000),
            ("apple", "Apple", "iphone-15",         "iPhone 15",         2023, PHONE_TPL, 11_000_000),
            ("apple", "Apple", "iphone-14-pro-max", "iPhone 14 Pro Max", 2022, PHONE_TPL, 13_500_000),
            ("apple", "Apple", "iphone-14",         "iPhone 14",         2022, PHONE_TPL,  9_500_000),
            ("apple", "Apple", "iphone-13-pro-max", "iPhone 13 Pro Max", 2021, PHONE_TPL, 11_000_000),
            ("apple", "Apple", "iphone-13",         "iPhone 13",         2021, PHONE_TPL,  7_500_000),
            ("apple", "Apple", "iphone-12",         "iPhone 12",         2020, PHONE_TPL,  6_000_000),
            ("apple", "Apple", "iphone-11",         "iPhone 11",         2019, PHONE_TPL,  4_500_000),

            ("samsung", "Samsung", "galaxy-s24-ultra", "Galaxy S24 Ultra", 2024, PHONE_TPL, 15_500_000),
            ("samsung", "Samsung", "galaxy-s24",       "Galaxy S24",       2024, PHONE_TPL, 10_500_000),
            ("samsung", "Samsung", "galaxy-s23-ultra", "Galaxy S23 Ultra", 2023, PHONE_TPL, 12_000_000),
            ("samsung", "Samsung", "galaxy-a55",       "Galaxy A55",       2024, PHONE_TPL,  4_800_000),
            ("samsung", "Samsung", "galaxy-a35",       "Galaxy A35",       2024, PHONE_TPL,  3_500_000),
            ("samsung", "Samsung", "galaxy-a25",       "Galaxy A25",       2024, PHONE_TPL,  2_900_000),
            ("samsung", "Samsung", "galaxy-a15",       "Galaxy A15",       2024, PHONE_TPL,  2_100_000),

            ("xiaomi", "Xiaomi", "14-ultra",        "Xiaomi 14 Ultra",    2024, PHONE_TPL,  9_500_000),
            ("xiaomi", "Xiaomi", "14",              "Xiaomi 14",          2024, PHONE_TPL,  6_500_000),
            ("xiaomi", "Xiaomi", "redmi-note-13-pro","Redmi Note 13 Pro", 2024, PHONE_TPL,  3_200_000),
            ("xiaomi", "Xiaomi", "redmi-note-13",   "Redmi Note 13",      2024, PHONE_TPL,  2_400_000),
            ("xiaomi", "Xiaomi", "redmi-13c",       "Redmi 13C",          2024, PHONE_TPL,  1_500_000),

            ("realme", "Realme", "12-pro-plus",     "Realme 12 Pro+",     2024, PHONE_TPL,  3_900_000),
            ("realme", "Realme", "c55",             "Realme C55",         2023, PHONE_TPL,  1_900_000),

            ("infinix", "Infinix", "note-40-pro",   "Infinix Note 40 Pro", 2024, PHONE_TPL, 2_700_000),
            ("infinix", "Infinix", "hot-40i",       "Infinix Hot 40i",     2024, PHONE_TPL, 1_700_000),

            ("tecno",   "Tecno",   "camon-30",      "Tecno Camon 30",      2024, PHONE_TPL, 2_500_000),
            ("tecno",   "Tecno",   "spark-20-pro",  "Tecno Spark 20 Pro",  2024, PHONE_TPL, 1_900_000),

            ("google",  "Google",  "pixel-8-pro",   "Pixel 8 Pro",         2023, PHONE_TPL, 11_000_000),
            ("google",  "Google",  "pixel-8",       "Pixel 8",             2023, PHONE_TPL,  7_500_000),
        ],
    ),
    (
        ("laptop", "Noutbuk", "Ноутбук", "Laptop", 20),
        [
            ("apple",   "Apple",   "macbook-air-m3",   "MacBook Air M3 13\"", 2024, LAPTOP_TPL, 16_500_000),
            ("apple",   "Apple",   "macbook-pro-m3",   "MacBook Pro M3 14\"", 2024, LAPTOP_TPL, 25_000_000),
            ("asus",    "Asus",    "vivobook-15",      "Asus VivoBook 15",    2024, LAPTOP_TPL,  7_500_000),
            ("asus",    "Asus",    "rog-strix-g16",    "Asus ROG Strix G16",  2024, LAPTOP_TPL, 18_000_000),
            ("hp",      "HP",      "pavilion-15",      "HP Pavilion 15",      2024, LAPTOP_TPL,  8_500_000),
            ("hp",      "HP",      "victus-15",        "HP Victus 15",        2024, LAPTOP_TPL, 12_000_000),
            ("lenovo",  "Lenovo",  "ideapad-3",        "Lenovo IdeaPad 3",    2024, LAPTOP_TPL,  6_000_000),
            ("lenovo",  "Lenovo",  "thinkpad-e16",     "Lenovo ThinkPad E16", 2024, LAPTOP_TPL, 14_500_000),
            ("acer",    "Acer",    "aspire-5",         "Acer Aspire 5",       2024, LAPTOP_TPL,  6_500_000),
            ("acer",    "Acer",    "nitro-v-15",       "Acer Nitro V 15",     2024, LAPTOP_TPL, 13_000_000),
            ("dell",    "Dell",    "inspiron-15",      "Dell Inspiron 15",    2024, LAPTOP_TPL,  8_000_000),
            ("dell",    "Dell",    "xps-13",           "Dell XPS 13",         2024, LAPTOP_TPL, 19_000_000),
            ("msi",     "MSI",     "katana-15",        "MSI Katana 15",       2024, LAPTOP_TPL, 15_000_000),
        ],
    ),
    (
        ("tv", "Televizor", "Телевизор", "Tv", 30),
        [
            ("samsung", "Samsung", "qled-q60c-55",     "Samsung QLED Q60C 55\"",    2024, TV_TPL,  9_000_000),
            ("samsung", "Samsung", "crystal-uhd-cu7000-43", "Samsung Crystal UHD 43\"", 2024, TV_TPL, 4_500_000),
            ("lg",      "LG",      "oled-c4-55",       "LG OLED C4 55\"",            2024, TV_TPL, 15_000_000),
            ("lg",      "LG",      "uhd-ur8000-50",    "LG UHD UR8000 50\"",         2024, TV_TPL,  5_500_000),
            ("artel",   "Artel",   "ua43h3401",        "Artel UA43H3401 43\"",       2023, TV_TPL,  3_200_000),
            ("artel",   "Artel",   "ua32h3201",        "Artel UA32H3201 32\"",       2023, TV_TPL,  2_100_000),
            ("xiaomi",  "Xiaomi",  "tv-a-pro-55",      "Xiaomi TV A Pro 55\"",       2024, TV_TPL,  4_900_000),
            ("tcl",     "TCL",     "p635-50",          "TCL P635 50\"",              2024, TV_TPL,  4_200_000),
        ],
    ),
    (
        ("appliance", "Maishiy texnika", "Бытовая техника", "Refrigerator", 40),
        [
            ("samsung", "Samsung", "ww70j5210dw",      "Samsung WW70J5210DW (washer)", 2023, APPLIANCE_TPL, 4_500_000),
            ("samsung", "Samsung", "rt35k5440",        "Samsung RT35K5440 (fridge)",   2023, APPLIANCE_TPL, 7_500_000),
            ("lg",      "LG",      "f1296nd3",         "LG F1296ND3 (washer)",         2023, APPLIANCE_TPL, 5_200_000),
            ("lg",      "LG",      "gn-b272sqcb",      "LG GN-B272SQCB (fridge)",      2023, APPLIANCE_TPL, 8_900_000),
            ("artel",   "Artel",   "art-90l380s",      "Artel ART-90L380S (fridge)",   2023, APPLIANCE_TPL, 5_500_000),
            ("artel",   "Artel",   "art-tj60-1071e",   "Artel TJ60 1071E (washer)",    2023, APPLIANCE_TPL, 3_500_000),
            ("midea",   "Midea",   "mc-am20-15",       "Midea Air Conditioner 1.5HP",  2024, APPLIANCE_TPL, 4_200_000),
        ],
    ),
    (
        ("car", "Avtomobil", "Автомобиль", "Car", 50),
        [
            ("chevrolet", "Chevrolet", "cobalt",       "Chevrolet Cobalt",      2024, CAR_TPL, 145_000_000),
            ("chevrolet", "Chevrolet", "nexia-3",      "Chevrolet Nexia 3",     2024, CAR_TPL, 130_000_000),
            ("chevrolet", "Chevrolet", "lacetti",      "Chevrolet Lacetti",     2024, CAR_TPL, 150_000_000),
            ("chevrolet", "Chevrolet", "spark",        "Chevrolet Spark",       2024, CAR_TPL, 100_000_000),
            ("chevrolet", "Chevrolet", "tracker",      "Chevrolet Tracker",     2024, CAR_TPL, 220_000_000),
            ("chevrolet", "Chevrolet", "captiva",      "Chevrolet Captiva",     2024, CAR_TPL, 270_000_000),
            ("chevrolet", "Chevrolet", "malibu",       "Chevrolet Malibu",      2024, CAR_TPL, 320_000_000),
            ("chevrolet", "Chevrolet", "onix",         "Chevrolet Onix",        2024, CAR_TPL, 175_000_000),
            ("kia",       "Kia",      "sonet",         "Kia Sonet",             2024, CAR_TPL, 250_000_000),
            ("hyundai",   "Hyundai",  "elantra",       "Hyundai Elantra",       2024, CAR_TPL, 240_000_000),
        ],
    ),
    (
        ("furniture", "Mebel", "Мебель", "Sofa", 60),
        [
            ("hilding-anders", "Hilding Anders", "spring-pro-160", "Spring Pro Mattress 160×200", 2024, {"size": ["140×200", "160×200", "180×200"]}, 4_500_000),
            ("local",          "Mahalliy",       "divani-3",       "Yumshoq divan (3-o'rin)",     2024, {"color": ["Bezhevyy", "Kulrang", "Yashil"]}, 3_900_000),
            ("local",          "Mahalliy",       "stol-2m",        "Stol 2m × 90sm",              2024, {"material": ["MDF", "Massiv"]},               1_700_000),
            ("local",          "Mahalliy",       "shkaf-4-eshik",  "Shkaf 4 eshikli",             2024, {"color": ["Oq", "Yong'oq", "Veng"]},          2_800_000),
        ],
    ),
]


async def _upsert_category(db: AsyncSession, slug: str, name_uz: str, name_ru: str, icon: str, sort: int) -> CatalogCategory:
    cat = (await db.execute(select(CatalogCategory).where(CatalogCategory.slug == slug))).scalar_one_or_none()
    if cat is None:
        cat = CatalogCategory(slug=slug, name_uz=name_uz, name_ru=name_ru, icon_key=icon, sort_order=sort)
        db.add(cat); await db.flush()
    else:
        cat.name_uz, cat.name_ru, cat.icon_key, cat.sort_order = name_uz, name_ru, icon, sort
    return cat


async def _upsert_brand(db: AsyncSession, category_id: Any, slug: str, name: str) -> CatalogBrand:
    brand = (await db.execute(
        select(CatalogBrand).where(CatalogBrand.category_id == category_id, CatalogBrand.slug == slug)
    )).scalar_one_or_none()
    if brand is None:
        brand = CatalogBrand(category_id=category_id, slug=slug, name=name)
        db.add(brand); await db.flush()
    else:
        brand.name = name
    return brand


async def _upsert_model(db: AsyncSession, brand_id: Any, slug: str, name: str,
                        year: int | None, template: dict, suggested: int | None) -> CatalogModel:
    m = (await db.execute(
        select(CatalogModel).where(CatalogModel.brand_id == brand_id, CatalogModel.slug == slug)
    )).scalar_one_or_none()
    if m is None:
        m = CatalogModel(
            brand_id=brand_id, slug=slug, name=name,
            release_year=year, attributes_template=template, suggested_price=suggested,
        )
        db.add(m); await db.flush()
    else:
        m.name = name
        m.release_year = year
        m.attributes_template = template
        m.suggested_price = suggested
    return m


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    async with SessionLocal() as db:
        total_cats = total_brands = total_models = 0
        for (cat_meta, models_list) in CATALOG:
            slug, name_uz, name_ru, icon, sort = cat_meta
            cat = await _upsert_category(db, slug, name_uz, name_ru, icon, sort)
            total_cats += 1
            seen_brands: dict[str, CatalogBrand] = {}
            for (brand_slug, brand_name, model_slug, model_name, year, template, suggested) in models_list:
                if brand_slug not in seen_brands:
                    seen_brands[brand_slug] = await _upsert_brand(db, cat.id, brand_slug, brand_name)
                    total_brands += 1
                brand = seen_brands[brand_slug]
                await _upsert_model(db, brand.id, model_slug, model_name, year, template, suggested)
                total_models += 1
        await db.commit()
        log.info("seeded catalog: %d categories, %d brands, %d models",
                 total_cats, total_brands, total_models)


if __name__ == "__main__":
    asyncio.run(main())
