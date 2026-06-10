"""Lightweight Redis fixed-window rate limiting.

Used as a FastAPI dependency on abuse-prone endpoints (login/signup, payment
initiation, public contact/demo). Keyed by client IP for unauthenticated routes
and by user id where a bearer token is present. Fails **open**: if Redis is
unavailable we allow the request rather than locking everyone out — a limiter
outage must not become an availability outage.
"""
from __future__ import annotations

import logging
from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import Depends, HTTPException, Request, status

from app.core.redis import get_redis

log = logging.getLogger("muddato.ratelimit")


def _client_ip(request: Request) -> str:
    # Behind the Cloudflare Pages proxy + Fly; X-Forwarded-For's first hop is
    # the closest thing to the real client. Best-effort only.
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    fly = request.headers.get("fly-client-ip")
    if fly:
        return fly
    return request.client.host if request.client else "unknown"


def _identity(request: Request) -> str:
    """Prefer the authenticated user id (stable, proxy-independent); fall back
    to client IP for anonymous callers."""
    authz = request.headers.get("authorization", "")
    if authz.lower().startswith("bearer "):
        try:
            from app.core.security import decode_token
            sub = decode_token(authz.split(" ", 1)[1]).get("sub")
            if sub:
                return f"u:{sub}"
        except Exception:
            pass
    return f"ip:{_client_ip(request)}"


def rate_limit(
    bucket: str, *, limit: int, window_seconds: int, fail_closed: bool = False,
) -> Callable[[Request], Coroutine[Any, Any, None]]:
    """Return a dependency enforcing ``limit`` requests per ``window_seconds``
    per (bucket, identity).

    ``fail_closed`` controls what happens when the limiter backend (Redis) is
    unreachable:

    * ``False`` (default) — **fail open**: allow the request. Correct for paths
      where availability beats enforcement (payment initiation, provider
      webhooks, the public contact form) — a Redis blip must not block money
      flow or a real settlement.
    * ``True`` — **fail closed**: refuse with 503. Correct for abuse-sensitive
      auth paths (login, signup) where silently dropping brute-force protection
      during a Redis outage is the more dangerous failure. Either way the
      degraded path is now **observable** (metric + warning log), never silent.
    """
    async def dependency(request: Request) -> None:
        key = f"rl:{bucket}:{_identity(request)}"
        try:
            r = get_redis()
            count = await r.incr(key)
            if count == 1:
                await r.expire(key, window_seconds)
        except HTTPException:
            raise
        except Exception:
            # The limiter backend is down. Make it loud (was a silent allow),
            # then decide per the bucket's policy.
            decision = "deny" if fail_closed else "allow"
            try:
                from app.core.metrics import record_ratelimit_degraded
                record_ratelimit_degraded(bucket, decision)
            except Exception:
                pass
            log.warning(
                "ratelimit.redis_unavailable bucket=%s fail_closed=%s decision=%s",
                bucket, fail_closed, decision,
            )
            if fail_closed:
                raise HTTPException(
                    status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="rate_limiter_unavailable",
                    headers={"Retry-After": str(min(window_seconds, 30))},
                ) from None
            return
        if count > limit:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                detail="rate_limited",
                headers={"Retry-After": str(window_seconds)},
            )
    return dependency


# Pre-built dependencies for common buckets.
# Auth + signup fail CLOSED: dropping brute-force / account-creation-abuse
# protection during a Redis outage is more dangerous than a brief, alerted
# auth-unavailability. Payment-init, public form, and webhooks fail OPEN so a
# Redis blip never blocks money flow or a provider settlement.
def login_limit() -> Any:
    return Depends(rate_limit("auth", limit=30, window_seconds=60, fail_closed=True))


def signup_limit() -> Any:
    return Depends(rate_limit("signup", limit=10, window_seconds=3600, fail_closed=True))


def payment_init_limit() -> Any:
    return Depends(rate_limit("pay_init", limit=30, window_seconds=60))


def public_form_limit() -> Any:
    return Depends(rate_limit("public_form", limit=10, window_seconds=600))


def webhook_limit() -> Any:
    """IP-keyed throttle for payment-provider callbacks (Payme/Click/subscription).

    Generous on purpose — providers legitimately retry, and a stuck transaction
    can fire many times — but bounded so a spoofed caller can't hammer the
    O(N)-tenant-scan auth (one linear secret match per request). Fails open like
    the rest of the limiter, so a Redis outage never blocks a real settlement.
    """
    return Depends(rate_limit("webhook", limit=600, window_seconds=60))
