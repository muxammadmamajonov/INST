"""Simple per-user sliding-window rate limit (in-memory).

Protects against accidental flooding of sensitive flows. For multi-process
deployments a Redis-backed limiter can replace this; the interface is the same."""
from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Any, Awaitable, Callable

from aiogram import BaseMiddleware
from aiogram.types import TelegramObject, User


class RateLimitMiddleware(BaseMiddleware):
    def __init__(self, limit: int = 12, window: float = 5.0):
        self.limit = limit
        self.window = window
        self._hits: dict[int, deque[float]] = defaultdict(deque)

    async def __call__(
        self,
        handler: Callable[[TelegramObject, dict[str, Any]], Awaitable[Any]],
        event: TelegramObject,
        data: dict[str, Any],
    ) -> Any:
        user: User | None = data.get("event_from_user")
        if user:
            now = time.monotonic()
            q = self._hits[user.id]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                return None
            q.append(now)
        return await handler(event, data)
