"""H1 — rate limiter: blocks over-limit, fails open when Redis is down."""
from __future__ import annotations

import asyncio

import pytest
from fastapi import HTTPException

import app.core.ratelimit as rl


class _Req:
    def __init__(self, headers=None, ip="1.2.3.4"):
        self.headers = headers or {}
        self.client = type("C", (), {"host": ip})()


class _FakeRedis:
    def __init__(self):
        self.store: dict[str, int] = {}

    async def incr(self, key):
        self.store[key] = self.store.get(key, 0) + 1
        return self.store[key]

    async def expire(self, key, ttl):
        return True


class _DeadRedis:
    async def incr(self, key):
        raise ConnectionError("redis down")

    async def expire(self, key, ttl):
        raise ConnectionError("redis down")


def test_blocks_after_limit(monkeypatch):
    fake = _FakeRedis()
    monkeypatch.setattr(rl, "get_redis", lambda: fake)
    dep = rl.rate_limit("t", limit=3, window_seconds=60)
    req = _Req()

    async def run():
        for _ in range(3):
            await dep(req)  # 1..3 allowed
        with pytest.raises(HTTPException) as ei:
            await dep(req)  # 4th blocked
        assert ei.value.status_code == 429

    asyncio.run(run())


def test_fails_open_when_redis_down(monkeypatch):
    monkeypatch.setattr(rl, "get_redis", lambda: _DeadRedis())
    dep = rl.rate_limit("t", limit=1, window_seconds=60)

    async def run():
        for _ in range(10):
            await dep(_Req())  # never raises — fail open

    asyncio.run(run())


def test_identity_prefers_ip_for_anonymous():
    assert rl._identity(_Req(ip="9.9.9.9")) == "ip:9.9.9.9"


def test_identity_uses_xff_first_hop():
    req = _Req(headers={"x-forwarded-for": "5.5.5.5, 10.0.0.1"})
    assert rl._identity(req) == "ip:5.5.5.5"
