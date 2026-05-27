"""FastAPI application entrypoint (super-admin + tenant Mini App APIs + webhooks)."""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.logging import get_logger, setup_logging
from app.services.errors import DomainError

# Routers
from app.api.v1 import auth as auth_router
from app.api.v1 import client as client_router
from app.api.v1 import files as files_router
from app.api.v1 import internal as internal_router
from app.api.v1 import me as me_router
from app.api.v1 import public as public_router
from app.api.v1.payments import webhooks as payments_webhooks
from app.api.v1.platform import ads as p_ads
from app.api.v1.platform import audit as p_audit
from app.api.v1.platform import catalog as p_catalog
from app.api.v1.platform import dashboard as p_dashboard
from app.api.v1.platform import payments as p_payments
from app.api.v1.platform import plans as p_plans
from app.api.v1.platform import promos as p_promos
from app.api.v1.platform import referrals as p_referrals
from app.api.v1.platform import settings as p_settings
from app.api.v1.platform import tenants as p_tenants
from app.api.v1.platform import users as p_users
from app.api.v1.tenant import broadcasts as t_broadcasts
from app.api.v1.tenant import catalog as t_catalog
from app.api.v1.tenant import clients as t_clients
from app.api.v1.tenant import dashboard as t_dashboard
from app.api.v1.tenant import installments as t_installments
from app.api.v1.tenant import notes as t_notes
from app.api.v1.tenant import payments as t_payments
from app.api.v1.tenant import products as t_products
from app.api.v1.tenant import reports as t_reports
from app.api.v1.tenant import settings as t_settings
from app.api.v1.tg import webhooks as tg_webhooks

log = get_logger("api")


async def _register_webhooks_background() -> None:
    """Best-effort Telegram webhook registration, run after api is serving.

    Skipped in polling mode (the bot.runner long-polls instead).
    Errors are swallowed by register_webhooks_once() per-tenant; we wrap
    the whole call too so a Telegram outage never crashes the api process.
    """
    if settings.bot_run_mode != "webhook":
        return
    # Tiny delay so /health is already green before we hit the network.
    await asyncio.sleep(2)
    try:
        from app.bot.runner import register_webhooks_once
        await register_webhooks_once()
    except Exception as exc:  # noqa: BLE001 - never crash the api on webhook setup
        log.warning("webhook registration failed (will retry on next deploy): %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    log.info("API starting (env=%s, bot_mode=%s)", settings.app_env, settings.bot_run_mode)
    task = asyncio.create_task(_register_webhooks_background())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(
    title="Installment Bot Constructor SaaS",
    version="0.1.0",
    lifespan=lifespan,
    # Hide API schema/docs in production (info-disclosure hardening).
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)

# CORS: WEB_BASE_URL may be a single URL or comma-separated list — this
# lets us support multiple frontends at once during migrations (e.g. the
# Cloudflare Pages prod URL + the Vercel URL during cutover). Never use
# "*" with credentials.
_web_urls: list[str] = []
for url in (settings.web_base_url or "").split(","):
    url = url.strip().rstrip("/")
    if url:
        _web_urls.append(url)
_cors_origins = _web_urls + ["https://web.telegram.org"]
if not settings.is_production:
    _cors_origins += ["http://localhost:5173", "http://localhost:8080"]
_cors_origins = [o for o in dict.fromkeys(_cors_origins) if o]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    # Allow Cloudflare Pages preview/branch URLs (*.pages.dev) + Telegram embeds.
    allow_origin_regex=r"https://(.*\.telegram\.org|.*\.pages\.dev)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security headers + per-IP rate limiting (defense-in-depth alongside nginx).
from app.api.middleware import RateLimitMiddleware, SecurityHeadersMiddleware  # noqa: E402

app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware)


@app.exception_handler(DomainError)
async def domain_error_handler(request: Request, exc: DomainError):
    return JSONResponse(status_code=exc.http_status, content={"detail": exc.message, "code": exc.code})


@app.get("/health")
async def health():
    return {"status": "ok", "env": settings.app_env}


API = "/api/v1"
for r in (
    auth_router.router,
    files_router.router,
    client_router.router,
    p_dashboard.router,
    p_tenants.router,
    p_plans.router,
    p_payments.router,
    p_catalog.router,
    p_ads.router,
    p_settings.router,
    p_referrals.router,
    p_promos.router,
    p_users.router,
    p_audit.router,
    me_router.router,
    public_router.router,
    internal_router.router,
    payments_webhooks.router,
    t_dashboard.router,
    t_clients.router,
    t_products.router,
    t_catalog.router,
    t_installments.router,
    t_payments.router,
    t_settings.router,
    t_reports.router,
    t_notes.router,
    t_broadcasts.router,
):
    app.include_router(r, prefix=API)

# Telegram webhooks live at root (/tg/webhook/...), not under /api/v1.
app.include_router(tg_webhooks.router)
