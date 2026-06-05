"""Single shared async Redis client."""
from __future__ import annotations

from redis.asyncio import Redis

from app.config import settings

_client: Redis | None = None


def get_redis() -> Redis:
    global _client
    if _client is None:
        # (#77) Socket timeouts so a hung/unreachable Redis can't block a request
        # forever; keepalive + periodic health check recycle dead pooled sockets
        # (important behind Upstash's serverless proxy).
        _client = Redis.from_url(
            settings.redis_url,
            decode_responses=True,
            socket_timeout=5,
            socket_connect_timeout=5,
            socket_keepalive=True,
            health_check_interval=30,
        )
    return _client


async def close_redis() -> None:
    global _client
    if _client is not None:
        await _client.aclose()  # type: ignore[attr-defined]  # redis-py stub lacks aclose() (exists at runtime)
        _client = None
