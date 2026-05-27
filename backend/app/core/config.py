"""Application settings — INFRASTRUCTURE & SECRETS ONLY.

Business configuration (plans, prices, demo duration, card numbers, reminder
templates, allowed MIME types, etc.) is intentionally NOT here — it lives in the
database (`platform_settings`, `tenant_settings`, `plans`, ...) and is edited
from the web panels. See app.services.settings_service.
"""
from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- Runtime ---
    app_env: Literal["development", "staging", "production"] = "development"
    log_level: str = "INFO"

    api_base_url: str = "http://localhost:8000"
    web_base_url: str = "http://localhost:5173"
    webhook_base_url: str = ""

    # webhook | polling
    bot_run_mode: Literal["webhook", "polling"] = "polling"

    # --- Database ---
    database_url: str = "postgresql+asyncpg://postgres:postgres@postgres:5432/installment_saas"
    database_url_sync: str = ""

    # --- Redis ---
    redis_url: str = "redis://redis:6379/0"

    # --- Security ---
    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    jwt_access_ttl_minutes: int = 60
    jwt_refresh_ttl_days: int = 30
    encryption_key: str = ""  # Fernet key

    # --- Telegram constructor bot ---
    constructor_bot_token: str = ""
    platform_owner_telegram_ids: str = ""  # comma separated
    platform_admin_chat_id: str = ""

    # --- Telegram Login OAuth (new BotFather "Native login" flow) ---
    # client_id is the bot's numeric ID (same prefix as bot_token).
    # client_secret comes from BotFather → Bot Settings → Configure Login →
    # Generate Secret. Used to HMAC-sign callback payloads from
    # oauth.telegram.org/js/telegram-login.js?5.
    telegram_oauth_client_id: str = ""
    telegram_oauth_client_secret: str = ""

    # --- File storage ---
    file_storage_driver: Literal["local", "s3"] = "local"
    local_storage_path: str = "./storage"
    s3_endpoint: str = ""
    s3_bucket: str = ""
    s3_region: str = ""
    s3_access_key: str = ""
    s3_secret_key: str = ""

    # --- Bootstrap ---
    bootstrap_admin_email: str = ""
    bootstrap_admin_password: str = ""

    @field_validator("database_url_sync", mode="after")
    @classmethod
    def _derive_sync_url(cls, v: str, info) -> str:
        if v:
            return v
        async_url: str = info.data.get("database_url", "")
        # Map the async driver to a sync driver for Alembic.
        return (
            async_url.replace("+asyncpg", "+psycopg")
            .replace("+aiosqlite", "")
        )

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def owner_telegram_ids(self) -> list[int]:
        out: list[int] = []
        for chunk in self.platform_owner_telegram_ids.split(","):
            chunk = chunk.strip()
            if chunk.isdigit():
                out.append(int(chunk))
        return out

    @property
    def admin_chat_id(self) -> int | None:
        cid = self.platform_admin_chat_id.strip()
        if cid.lstrip("-").isdigit():
            return int(cid)
        ids = self.owner_telegram_ids
        return ids[0] if ids else None


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
