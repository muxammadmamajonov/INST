"""Outbound notification queue. Handlers/services enqueue rows; the worker
delivers them via the correct bot (constructor vs tenant)."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import NotificationChannel, NotificationStatus
from app.models.files import Notification


_POWERED_FOOTER_UZ = "\n\n— Bot @MuddatoBot orqali yaratilgan"
_POWERED_FOOTER_RU = "\n\n— Бот создан через @MuddatoBot"


async def enqueue(
    session: AsyncSession,
    *,
    telegram_id: int,
    body: str,
    bot_scope: str = "tenant",          # 'tenant' | 'constructor'
    tenant_id: uuid.UUID | None = None,
    title: str | None = None,
    payload: dict | None = None,
    scheduled_at: datetime | None = None,
) -> Notification:
    """Enqueue an outbound message.

    Quest 14 — if the message goes through a tenant's own bot AND that tenant
    is on an ad-supported plan (tenant.ads_enabled), append a small footer
    pointing at @MuddatoBot. Tenants on paid/no-ads plans never see it.
    """
    final_body = body
    if bot_scope == "tenant" and tenant_id is not None:
        from app.models.platform import Tenant
        tn = await session.get(Tenant, tenant_id)
        if tn and tn.ads_enabled:
            footer = _POWERED_FOOTER_RU if (tn.language or "uz") == "ru" else _POWERED_FOOTER_UZ
            final_body = body + footer

    note = Notification(
        tenant_id=str(tenant_id) if tenant_id else None,
        channel=NotificationChannel.TELEGRAM,
        target_telegram_id=telegram_id,
        bot_scope=bot_scope,
        title=title,
        body=final_body,
        payload=payload or {},
        status=NotificationStatus.PENDING,
        scheduled_at=scheduled_at,
    )
    session.add(note)
    await session.flush()
    return note
