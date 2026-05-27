"""Per-telegram-id bot user preferences (just language for now)."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.i18n import DEFAULT_LANG, SUPPORTED_LANGS
from app.db.session import session_scope
from app.models.bot_prefs import BotUserPrefs


async def get_language(telegram_id: int) -> str | None:
    """Look up a user's stored language. None = never picked."""
    async with session_scope() as session:
        row = await session.get(BotUserPrefs, telegram_id)
        return row.language if row else None


async def set_language(telegram_id: int, language: str) -> str:
    """Persist (or update) a user's language. Returns the value actually saved."""
    lang = language if language in SUPPORTED_LANGS else DEFAULT_LANG
    async with session_scope() as session:
        stmt = pg_insert(BotUserPrefs).values(telegram_id=telegram_id, language=lang)
        stmt = stmt.on_conflict_do_update(
            index_elements=[BotUserPrefs.telegram_id],
            set_={"language": lang},
        )
        await session.execute(stmt)
    return lang


async def get_or_default(telegram_id: int) -> str:
    """Lookup with default fallback (no I/O if not needed by caller)."""
    return (await get_language(telegram_id)) or DEFAULT_LANG
