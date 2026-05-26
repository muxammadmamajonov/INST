"""FastAPI application entrypoint (super-admin + tenant Mini App APIs + webhooks)."""
from __future__ import annotations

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
from app.api.v1.platform import ads as p_ads
from app.api.v1.platform import catalog as p_catalog
from app.api.v1.platform import dashboard as p_dashboard
from app.api.v1.platform import payments as p_payments
from app.api.v1.platform import plans as p_plans
from app.api.v1.platform import settings as p_settings
from app.api.v1.platform import tenants as p_tenants
from app.api.v1.tenant import broadcasts as t_broadcasts
from app.api.v1.tenant import catalog as t_catalog
from app.api.v1.tenant import clients as t_clients
from app.api.v1.tenant import dashboard as t_dashboard
from app.api.v1.tenant import installments as t_installments
from app.api.v1.tenant import payments as t_payments
from app.api.v1.tenant import products as t_products
from app.api.v1.tenant import settings as t_settings
from app.api.v1.tg import webhooks as tg_webhooks

log = get_logger("api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    log.info("API starting (env=%s, bot_mode=%s)", settings.app_env, settings.bot_run_mode)
    yield


app = FastAPI(
    title="Installment Bot Constructor SaaS",
    version="0.1.0",
    lifespan=lifespan,
    # Hide API schema/docs in production (info-disclosure hardening).
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)

# CORS: the Mini App is served same-origin (via nginx), so cross-origin requests
# are only the dev case. Never use "*" with credentials.
_cors_origins = [settings.web_base_url, "https://web.telegram.org"]
if not settings.is_production:
    _cors_origins += ["http://localhost:5173", "http://localhost:8080"]
_cors_origins = [o for o in dict.fromkeys(_cors_origins) if o]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_origin_regex=r"https://.*\.telegram\.org",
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
    t_dashboard.router,
    t_clients.router,
    t_products.router,
    t_catalog.router,
    t_installments.router,
    t_payments.router,
    t_settings.router,
    t_broadcasts.router,
):
    app.include_router(r, prefix=API)

# Telegram webhooks live at root (/tg/webhook/...), not under /api/v1.
app.include_router(tg_webhooks.router)
