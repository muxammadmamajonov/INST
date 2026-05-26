"""Outbound notification queue. Handlers/services enqueue rows; the worker
delivers them via the correct bot (constructor vs tenant)."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import NotificationChannel, NotificationStatus
from app.models.files import Notification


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
    note = Notification(
        tenant_id=str(tenant_id) if tenant_id else None,
        channel=NotificationChannel.TELEGRAM,
        target_telegram_id=telegram_id,
        bot_scope=bot_scope,
        title=title,
        body=body,
        payload=payload or {},
        status=NotificationStatus.PENDING,
        scheduled_at=scheduled_at,
    )
    session.add(note)
    await session.flush()
    return note
