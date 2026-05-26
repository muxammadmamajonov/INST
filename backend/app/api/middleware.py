"""API hardening middleware: security headers + per-IP rate limiting.

Defense-in-depth — nginx also applies edge rate limiting + headers, but these
protect the API even if it is reached directly."""
from __future__ import annotations

import time
from collections import defaultdict, deque

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("X-Robots-Tag", "noindex, nofollow")
        response.headers.setdefault(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()"
        )
        # Allow embedding only inside Telegram (clickjacking protection).
        response.headers.setdefault(
            "Content-Security-Policy",
            "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org;",
        )
        if settings.is_production:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Sliding-window per-IP limiter. Stricter on /auth (brute-force / abuse).

    In-memory (per process). For multi-worker scale, back this with Redis; the
    edge nginx limiter remains the first line against volumetric floods/DDoS.
    """

    def __init__(self, app, *, window: float = 60.0, default_limit: int = 240, auth_limit: int = 40):
        super().__init__(app)
        self.window = window
        self.default_limit = default_limit
        self.auth_limit = auth_limit
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        # Only rate-limit the API surface; static assets are served by nginx.
        if not path.startswith("/api/") and not path.startswith("/tg/"):
            return await call_next(request)

        limit = self.auth_limit if path.startswith("/api/v1/auth/") else self.default_limit
        key = f"{_client_ip(request)}:{'auth' if limit == self.auth_limit else 'api'}"
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= limit:
            return JSONResponse(status_code=429, content={"detail": "Too many requests", "code": "rate_limited"})
        q.append(now)
        return await call_next(request)
