"""Bot user preferences (language).

Stored per-telegram-id, decoupled from PlatformUser / Tenant / Client so we can
remember a user's language choice on /start before they've signed up for
anything. Populated by the constructor bot's language-picker.
"""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import BigInteger, DateTime, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class BotUserPrefs(Base):
    __tablename__ = "bot_user_prefs"

    telegram_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    language: Mapped[str] = mapped_column(String(5), nullable=False, server_default="uz")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
