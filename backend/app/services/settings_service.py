"""Editable PLATFORM settings stored in DB (not .env).

Business/operational config the platform owner edits from the super-admin panel.
Each logical setting is one row in `platform_settings` (key -> JSON value).
DEFAULTS document the full surface and provide fallbacks before first edit.
"""
from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import (
    DEFAULT_ALLOWED_RECEIPT_EXT,
    DEFAULT_ALLOWED_RECEIPT_MIME,
    DEFAULT_MAX_FILE_SIZE_MB,
)
from app.models.platform import PlatformSetting

DEFAULTS: dict[str, Any] = {
    "platform_support_username": "",
    "demo_days_default": 1,
    "billing_period_default_days": 30,
    "low_balance_warning_days": [7, 3, 1],
    "default_language": "uz",
    "legal_text": "",
    "ad_notice_text": (
        "Eslatma: bu bot vaqti-vaqti bilan platforma tomonidan xizmat yoki "
        "hamkor xabarlarini yuborishi mumkin."
    ),
    "max_file_size_mb": DEFAULT_MAX_FILE_SIZE_MB,
    "allowed_receipt_mime": DEFAULT_ALLOWED_RECEIPT_MIME,
    "allowed_receipt_ext": DEFAULT_ALLOWED_RECEIPT_EXT,
    "notification_templates": {},
    # Webhook base override (falls back to .env WEBHOOK_BASE_URL when empty).
    "webhook_base_url": "",
    "ad_throttle_per_second": 20,
}


async def get_setting(session: AsyncSession, key: str, default: Any = None) -> Any:
    row = await session.get(PlatformSetting, key)
    if row is None:
        return DEFAULTS.get(key, default)
    # JSON value is wrapped as {"v": <value>} to allow scalars uniformly.
    return row.value.get("v", DEFAULTS.get(key, default))


async def set_setting(session: AsyncSession, key: str, value: Any) -> None:
    row = await session.get(PlatformSetting, key)
    if row is None:
        row = PlatformSetting(key=key, value={"v": value})
        session.add(row)
    else:
        row.value = {"v": value}
    await session.flush()


async def get_all(session: AsyncSession) -> dict[str, Any]:
    result = await session.execute(select(PlatformSetting))
    stored = {r.key: r.value.get("v") for r in result.scalars()}
    return {**DEFAULTS, **stored}


async def update_many(session: AsyncSession, values: dict[str, Any]) -> dict[str, Any]:
    for key, value in values.items():
        await set_setting(session, key, value)
    return await get_all(session)
