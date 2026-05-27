"""Per-user language injection for the constructor bot.

Reads bot_user_prefs by telegram_id and exposes `lang` to handlers. Returns
None for the language when the user has never picked one — the /start handler
uses that signal to show the language picker.
"""
from __future__ import annotations

from typing import Any, Awaitable, Callable

from aiogram import BaseMiddleware
from aiogram.types import CallbackQuery, Message, TelegramObject

from app.services import bot_prefs_service


class LanguageMiddleware(BaseMiddleware):
    async def __call__(
        self,
        handler: Callable[[TelegramObject, dict[str, Any]], Awaitable[Any]],
        event: TelegramObject,
        data: dict[str, Any],
    ) -> Any:
        tg_user = None
        if isinstance(event, Message):
            tg_user = event.from_user
        elif isinstance(event, CallbackQuery):
            tg_user = event.from_user

        if tg_user is not None:
            picked = await bot_prefs_service.get_language(tg_user.id)
            data["lang"] = picked or "uz"
            data["lang_picked"] = picked is not None
        else:
            data["lang"] = "uz"
            data["lang_picked"] = False

        return await handler(event, data)
