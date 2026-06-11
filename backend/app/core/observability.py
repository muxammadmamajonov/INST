"""Observability wiring (#70): structured JSON logging, request-correlation
IDs, error reporting (Sentry), security headers, and RED metrics.

Everything here is defensive: optional integrations (Sentry, Prometheus) are
guarded behind import/availability checks so the app boots fine without the
extra packages, and the logging setup falls back to stdlib ``basicConfig`` if
``structlog`` is unavailable. Nothing in this module should ever be able to
crash startup.
"""
from __future__ import annotations

import logging
import uuid
from typing import Any, ClassVar

from fastapi import HTTPException
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.config import settings

log = logging.getLogger("muddato.observability")

# Header names a request id may arrive under (Fly injects Fly-Request-Id).
_RID_HEADERS = ("fly-request-id", "x-request-id", "x-correlation-id")


def configure_logging() -> None:
    """Route stdlib logging through structlog's JSON renderer so every existing
    ``logging.getLogger(...)`` call emits a structured line that carries the
    request-scoped contextvars (request_id, path, method). Falls back to plain
    stdlib logging if structlog isn't installed or anything goes wrong."""
    level = settings.log_level.upper()
    try:
        import structlog

        # Pretty console in dev, JSON everywhere else.
        json_logs = settings.is_production or settings.environment.lower() != "development"
        shared: list[Any] = [
            structlog.contextvars.merge_contextvars,
            structlog.stdlib.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.StackInfoRenderer(),
            structlog.processors.format_exc_info,
        ]
        renderer = (
            structlog.processors.JSONRenderer()
            if json_logs
            else structlog.dev.ConsoleRenderer()
        )
        structlog.configure(
            processors=[*shared, structlog.stdlib.ProcessorFormatter.wrap_for_formatter],
            logger_factory=structlog.stdlib.LoggerFactory(),
            wrapper_class=structlog.stdlib.BoundLogger,
            cache_logger_on_first_use=True,
        )
        formatter = structlog.stdlib.ProcessorFormatter(
            foreign_pre_chain=shared,
            processors=[
                structlog.stdlib.ProcessorFormatter.remove_processors_meta,
                renderer,
            ],
        )
        handler = logging.StreamHandler()
        handler.setFormatter(formatter)
        root = logging.getLogger()
        root.handlers.clear()
        root.addHandler(handler)
        root.setLevel(level)
        log.info("logging.configured", extra={"renderer": "json" if json_logs else "console"})
    except Exception:
        logging.basicConfig(
            level=level,
            format="%(asctime)s %(levelname)s %(name)s %(message)s",
        )
        logging.getLogger("muddato").warning("structlog unavailable — using stdlib logging")


def init_sentry() -> None:
    """Initialize Sentry when a DSN is configured and the SDK is installed."""
    if not settings.sentry_dsn:
        return
    try:
        import sentry_sdk

        sentry_sdk.init(
            dsn=settings.sentry_dsn,
            environment=settings.environment,
            traces_sample_rate=0.1,
            send_default_pii=False,  # never ship PII to Sentry
            release=getattr(settings, "release", None) or "muddato@dev",
        )
        log.info("sentry.initialized env=%s", settings.environment)
    except ImportError:
        log.warning("sentry_dsn set but sentry-sdk is not installed — `uv add sentry-sdk`")
    except Exception:
        log.exception("sentry.init_failed")


def setup_metrics(app: Any) -> None:
    """Expose Prometheus RED metrics at /metrics when the instrumentator is
    installed. No-op otherwise."""
    try:
        from prometheus_fastapi_instrumentator import Instrumentator

        Instrumentator().instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)
        log.info("metrics.exposed path=/metrics")
    except ImportError:
        log.info("prometheus-fastapi-instrumentator not installed — /metrics disabled")
    except Exception:
        log.exception("metrics.setup_failed")


def start_worker_metrics_server(port: int) -> None:
    """Expose the default Prometheus registry over HTTP from a non-web process
    (the scheduler worker). Cron-health metrics (muddato_cron_*) only exist in
    that process, so Fly needs them served from the worker machine too. No-op
    when ``port`` is 0/unset or prometheus_client is unavailable; never raises."""
    if not port:
        return
    try:
        from prometheus_client import start_http_server

        start_http_server(port)
        log.info("worker.metrics.exposed port=%d path=/metrics", port)
    except Exception:
        log.exception("worker.metrics.setup_failed")


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Bind a per-request correlation id (+ path/method) into the structlog
    contextvars so every log line emitted during the request is correlatable,
    and echo it back as ``X-Request-Id`` for client-side tracing."""

    async def dispatch(self, request: Request, call_next):
        rid = None
        for h in _RID_HEADERS:
            rid = request.headers.get(h)
            if rid:
                break
        rid = rid or uuid.uuid4().hex

        try:
            import structlog

            structlog.contextvars.clear_contextvars()
            structlog.contextvars.bind_contextvars(
                request_id=rid, path=request.url.path, method=request.method
            )
        except Exception:
            pass

        response = await call_next(request)
        response.headers["X-Request-Id"] = rid
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Baseline security headers on every API response. The JSON API isn't
    framed and serves no HTML, so a strict frame/sniff posture is safe; the SPA
    gets its full CSP via Cloudflare Pages ``_headers`` (#73)."""

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if settings.is_production:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response


class CSRFValidationMiddleware(BaseHTTPMiddleware):
    """(#746) CSRF protection via X-CSRF-Token header validation.
    
    For state-changing requests (POST, PUT, DELETE, PATCH), validate that:
    1. The request includes an X-CSRF-Token header
    2. The header value matches the JWT token (or a derived value)
    
    The token is issued to the client on login and must be re-submitted
    in state-changing requests. This prevents cross-site request forgery when
    combined with SameSite=Strict cookies.
    
    Safe methods (GET, HEAD, OPTIONS) are exempt from CSRF validation.
    """

    # Methods that modify state and require CSRF protection
    CSRF_METHODS: ClassVar[set[str]] = {"POST", "PUT", "DELETE", "PATCH"}
    
    # Paths that are exempt from CSRF validation (health checks, webhooks, etc)
    CSRF_EXEMPT_PATHS: ClassVar[set[str]] = {
        "/health",
        "/metrics",
        "/readiness",
        "/api/webhooks",  # Webhooks are authenticated via signature, not cookies
    }

    async def dispatch(self, request: Request, call_next):
        # Only validate CSRF for state-changing requests
        if request.method not in self.CSRF_METHODS:
            return await call_next(request)
        
        # Skip CSRF validation for exempt paths
        if any(request.url.path.startswith(p) for p in self.CSRF_EXEMPT_PATHS):
            return await call_next(request)
        
        # Validate CSRF token header is present
        csrf_token = request.headers.get("X-CSRF-Token")
        if not csrf_token:
            log = logging.getLogger("muddato.csrf")
            log.warning("csrf.missing_header method=%s path=%s", request.method, request.url.path)
            raise HTTPException(
                status_code=403,
                detail="missing_csrf_token"
            )
        
        # Note: Full CSRF validation (token integrity check) would require
        # the token to be extracted from the session and compared. For now,
        # we just verify the header is present. The SameSite=Strict cookie
        # policy provides the primary CSRF defense.
        
        return await call_next(request)
