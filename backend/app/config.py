"""Application settings — loaded from .env at the repo root or process env."""
from __future__ import annotations

import logging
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
    # (#133) Comma-separated PREVIOUS SECRET_KEYs (decrypt-only) for zero-downtime
    # key rotation: set the old key here + the new one in secret_key, deploy, then
    # re-encrypt with crypto.rotate_secret before retiring the old key.
    secret_key_previous: str | None = Field(default=None)
    log_level: str = Field(default="info")
    # (#82) The reminder/billing scheduler runs in a dedicated worker process
    # (app/worker.py). Web machines set RUN_SCHEDULER=false so they don't each
    # boot APScheduler; default True keeps a single-process / dev deploy working.
    run_scheduler: bool = Field(default=True)

    # urls
    frontend_url: str = Field(default="http://localhost:5173")
    backend_url: str = Field(default="http://localhost:8000")
    allowed_origins: str = Field(default="http://localhost:5173")

    # database
    database_url: str = Field(...)        # asyncpg (runtime)
    database_url_sync: str = Field(...)   # psycopg (Alembic / one-offs)
    supabase_project_ref: str | None = Field(default=None)

    # (#96) Receipt image storage. "postgres" (default) keeps bytes in
    # receipt_blobs.data — fine at low volume, simple, no extra infra. "supabase"
    # moves the bytes to a *private* Supabase Storage bucket (only a reference +
    # the HMAC capability URL stay in Postgres) so the primary DB / WAL / backups
    # don't bloat at scale. Activation = set RECEIPT_STORAGE_BACKEND=supabase +
    # SUPABASE_SERVICE_KEY, then run scripts/backfill_receipts_to_object_store.py.
    receipt_storage_backend: str = Field(default="postgres")  # postgres | supabase
    supabase_url: str | None = Field(default=None)            # else derived from project_ref
    supabase_service_key: str | None = Field(default=None)    # service_role key (server-only)
    receipt_bucket: str = Field(default="receipts")

    # Connection-pool budget (env-driven so it can be tuned per deploy). The
    # global budget is roughly
    #   web_machines x (db_pool_size + db_max_overflow)  +  worker connections
    # and MUST stay under the Supabase pooler connection ceiling. See fly.toml
    # and docs/RUNBOOK.md for the budget math.
    db_pool_size: int = Field(default=5)
    db_max_overflow: int = Field(default=5)
    # Hard ceilings so one slow query / stuck lock can't pile up connections.
    # Enforced client-side via asyncpg command_timeout (pooler-safe) always, and
    # server-side (statement_timeout / lock_timeout) on direct connections.
    db_statement_timeout_ms: int = Field(default=30_000)
    db_lock_timeout_ms: int = Field(default=10_000)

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

    # (#105) Optional shared secret for triggering cron jobs via the X-Cron-Secret
    # header (e.g. an external scheduler). When set, POST /admin/cron/run requires
    # it in addition to a super-admin caller.
    cron_secret: str | None = Field(default=None)

    # (#95) Row-level-security defense-in-depth. When True, a tenant request runs
    # its DB work under a restricted, RLS-subject role (SET LOCAL ROLE muddato_app
    # + app.tenant_id GUC — see app/db.py + migration r73). OFF by default so dev /
    # test / a DB without the muddato_app role keep working unchanged; enabled in
    # production via RLS_ENABLED=true once the role + policies are verified live.
    rls_enabled: bool = Field(default=False)

    # (#70 follow-up) Port the dedicated worker process exposes its Prometheus
    # metrics on. Cron-health metrics live in the worker (the scheduler runs
    # there, not in the web app), so Fly's [metrics] scrape needs them served from
    # that machine too — the web app already serves /metrics via uvicorn on the
    # same port. Set to 0 to disable the worker's metrics server.
    metrics_port: int = Field(default=8000)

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

    @property
    def supabase_base_url(self) -> str | None:
        """Base URL of the Supabase project — explicit ``supabase_url`` wins,
        else derived from the project ref (``https://<ref>.supabase.co``)."""
        if self.supabase_url:
            return self.supabase_url.rstrip("/")
        if self.supabase_project_ref:
            return f"https://{self.supabase_project_ref}.supabase.co"
        return None

    @model_validator(mode="after")
    def _enforce_production_secrets(self) -> Settings:
        """Guard against insecure production config.

        Two values block boot in production. ``secret_key`` signs every session
        JWT (and derives the bot webhook secret), so a leftover ``change-me``
        lets anyone forge a token for any user. ``risk_hash_salt`` keys the
        cross-tenant risk HMAC (#72); its dev default is public, so leaving it
        would make the 14-digit JSHSHIR space trivially reversible. A merely
        *short* secret_key is logged at CRITICAL but doesn't block, so an
        already-running deploy isn't bricked by config that is sub-optimal
        rather than forgeable.
        """
        if not self.is_production:
            return self

        if self.secret_key in {"", "change-me"}:
            raise ValueError(
                "Refusing to start in production: SECRET_KEY is unset or the "
                "default 'change-me' — set a 48-byte urlsafe random value."
            )

        log = logging.getLogger("muddato.config")
        if len(self.secret_key) < 32:
            log.critical(
                "SECRET_KEY is shorter than 32 chars in production — rotate to "
                "a 48-byte urlsafe random value (current length=%d).",
                len(self.secret_key),
            )
        if self.risk_hash_salt in {"", "muddato-risk-dev-salt"}:
            raise ValueError(
                "Refusing to start in production: RISK_HASH_SALT is unset or the "
                "public dev default — it keys the cross-tenant risk HMAC; set a "
                "stable random secret value."
            )
        # (#97) CORS sends credentials, so a wildcard / localhost / empty origin
        # list in production would let any (or a dev) origin make credentialed
        # requests. Refuse to boot on that.
        origins = self.allowed_origins_list
        bad = [o for o in origins if o == "*" or "localhost" in o or "127.0.0.1" in o]
        if not origins or bad:
            raise ValueError(
                "Refusing to start in production: ALLOWED_ORIGINS must be a "
                "non-empty list of explicit origins with no '*' and no localhost "
                f"(got: {origins or '[]'})."
            )
        # (#124) RLS is the DB-level tenant-isolation backstop (#95); it is INERT
        # unless RLS_ENABLED=true (the app then runs tenant work under the
        # restricted muddato_app role). Warn loudly — but don't block — so a
        # missing env var can't silently drop the second isolation layer, while a
        # deploy on a DB where the role isn't provisioned yet still boots. See the
        # RLS cutover in docs/RUNBOOK.md.
        if not self.rls_enabled:
            log.critical(
                "RLS_ENABLED is false in production — the database-level tenant "
                "isolation backstop (#95) is INERT. Set RLS_ENABLED=true once the "
                "muddato_app role + policies are verified live (docs/RUNBOOK.md)."
            )
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]


settings = get_settings()
