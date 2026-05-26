from __future__ import annotations

import uuid

from pydantic import BaseModel


class TelegramAuthIn(BaseModel):
    init_data: str
    bot_scope: str = "constructor"          # 'constructor' | 'tenant'
    tenant_id: uuid.UUID | None = None       # required for tenant-bot Mini Apps


class LoginIn(BaseModel):
    email: str
    password: str


class RefreshIn(BaseModel):
    refresh_token: str


class Membership(BaseModel):
    tenant_id: uuid.UUID
    business_name: str
    role: str
    status: str


class PrincipalOut(BaseModel):
    type: str                                # platform | tenant_admin | client
    role: str | None = None
    telegram_id: int | None = None
    user_id: str | None = None
    tenant_id: uuid.UUID | None = None
    name: str | None = None


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    principal: PrincipalOut
    memberships: list[Membership] = []
