"""Loads the tenant for each tenant-bot update and enforces status gating.

`tenant_id` is injected as workflow data by the dispatcher (webhook) or polling
runner. This middleware loads the Tenant, blocks non-operational tenants with the
proper message, and exposes `tenant` + `lang` to handlers."""
from __future__ import annotations

import uuid
from typing import Any, Awaitable, Callable

from aiogram import BaseMiddleware
from aiogram.types import CallbackQuery, Message, TelegramObject

from app.core.enums import TenantStatus
from app.core.i18n import t
from app.db.session import session_scope
from app.models.platform import Tenant
from app.services.tenant_service import is_operational


class TenantContextMiddleware(BaseMiddleware):
    async def __call__(
        self,
        handler: Callable[[TelegramObject, dict[str, Any]], Awaitable[Any]],
        event: TelegramObject,
        data: dict[str, Any],
    ) -> Any:
        tenant_id = data.get("tenant_id")
        if not tenant_id:
            return await handler(event, data)
        if isinstance(tenant_id, str):
            tenant_id = uuid.UUID(tenant_id)

        async with session_scope() as session:
            tenant = await session.get(Tenant, tenant_id)
        if not tenant:
            return None

        data["tenant"] = tenant
        data["lang"] = tenant.language or "uz"

        if not is_operational(tenant):
            key = "tenant.blocked" if tenant.status in (TenantStatus.BLOCKED, TenantStatus.DELETED) else "tenant.suspended"
            text = t(key, tenant.language)
            if isinstance(event, Message):
                await event.answer(text)
            elif isinstance(event, CallbackQuery):
                await event.answer(text, show_alert=True)
            return None

        return await handler(event, data)
