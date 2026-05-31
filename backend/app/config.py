"""Application settings — loaded from .env at the repo root or process env."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = REPO_ROOT / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # runtime
    environment: str = Field(default="development")
    project_name: str = Field(default="Muddato")
    secret_key: str = Field(default="change-me")
    log_level: str = Field(default="info")

    # urls
    frontend_url: str = Field(default="http://localhost:5173")
    backend_url: str = Field(default="http://localhost:8000")
    allowed_origins: str = Field(default="http://localhost:5173")

    # database
    database_url: str = Field(...)        # asyncpg (runtime)
    database_url_sync: str = Field(...)   # psycopg (Alembic / one-offs)
    supabase_project_ref: str | None = Field(default=None)

    # redis
    redis_url: str = Field(...)

    # telegram
    telegram_bot_token: str = Field(...)
    telegram_bot_username: str = Field(default="MuddatoBot")
    telegram_login_client_id: str | None = Field(default=None)
    telegram_login_client_secret: str | None = Field(default=None)

    # payments (per-tenant in DB; these are only platform-level fallbacks)
    click_merchant_id: str | None = Field(default=None)
    click_service_id: str | None = Field(default=None)
    click_secret_key: str | None = Field(default=None)
    payme_merchant_id: str | None = Field(default=None)
    payme_secret_key: str | None = Field(default=None)

    # SMS fallback (Round 25 — Eskiz.uz). Env-driven; sandbox creds added to
    # .env later. When email/password are unset the SMS path is a no-op and
    # the reminder cron silently falls back to Telegram-only.
    eskiz_email: str | None = Field(default=None)
    eskiz_password: str | None = Field(default=None)
    eskiz_base_url: str = Field(default="https://notify.eskiz.uz/api")
    # Default numeric sender (Eskiz test code is "4546"). Pro+ tenants can
    # override with a registered alpha-name via tenant_settings.sms_sender_alpha.
    eskiz_default_sender: str = Field(default="4546")
    # Estimated cost per SMS part in so'm — used for budget accounting (Eskiz
    # bills per 160-char GSM part / 70-char unicode part).
    sms_cost_per_part_uzs: int = Field(default=45)

    # archive.org IAS3 keys for hosting global catalog media (brand logos,
    # category/model images). Set as Fly secrets ARCHIVE_S3_ACCESS / _SECRET —
    # never committed. When unset, the in-app upload endpoint returns 503 and
    # admins can still paste an external URL.
    archive_s3_access: str | None = Field(default=None)
    archive_s3_secret: str | None = Field(default=None)

    sentry_dsn: str | None = Field(default=None)

    # cross-tenant risk network (Round 23) — salt for hashing JSHSHIR before
    # it crosses the tenant boundary. MUST be set & kept stable in prod;
    # rotating it orphans every existing signal hash.
    risk_hash_salt: str = Field(default="muddato-risk-dev-salt")

    @field_validator("allowed_origins")
    @classmethod
    def _normalise_origins(cls, v: str) -> str:
        return v.strip()

    @property
    def allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @model_validator(mode="after")
    def _enforce_production_secrets(self) -> Settings:
        """Fail fast at startup if production is running on insecure defaults.

        ``secret_key`` signs every session JWT (and the bot webhook secret is
        derived from it), so a leftover ``change-me`` means anyone can forge a
        token for any user. ``risk_hash_salt`` must be stable & non-default in
        prod or the cross-tenant risk network is trivially de-anonymisable.
        These are dev-only defaults; refuse to boot with them in production.
        """
        if not self.is_production:
            return self

        weak: list[str] = []
        if self.secret_key in {"", "change-me"} or len(self.secret_key) < 32:
            weak.append("SECRET_KEY (must be set to a 32+ char random value)")
        if self.risk_hash_salt in {"", "muddato-risk-dev-salt"}:
            weak.append("RISK_HASH_SALT (must be set to a stable non-default value)")
        if weak:
            raise ValueError(
                "Refusing to start in production with insecure config: "
                + "; ".join(weak)
            )
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]


settings = get_settings()
