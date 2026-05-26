"""FastAPI dependencies: DB session, JWT principal, RBAC, tenant context."""
from __future__ import annotations

import uuid
from collections.abc import AsyncGenerator
from dataclasses import dataclass

import jwt
from fastapi import Depends, Header, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import PlatformRole, TenantStatus
from app.core.security import decode_token
from app.db.session import get_session
from app.models.platform import Tenant

bearer = HTTPBearer(auto_error=True)


@dataclass
class Principal:
    type: str                    # platform | tenant_admin | client
    role: str | None = None
    telegram_id: int | None = None
    user_id: str | None = None
    tenant_id: uuid.UUID | None = None
    name: str | None = None

    @property
    def is_platform(self) -> bool:
        return self.type == "platform"

    @property
    def is_platform_owner(self) -> bool:
        return self.type == "platform" and self.role == PlatformRole.OWNER.value


async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async for s in get_session():
        yield s


def _claims(creds: HTTPAuthorizationCredentials) -> dict:
    try:
        return decode_token(creds.credentials)
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid token")


def get_principal(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> Principal:
    data = _claims(creds)
    if data.get("type") != "access":
        raise HTTPException(status_code=401, detail="invalid token type")
    tid = data.get("tid")
    return Principal(
        type=data.get("ptype", ""),
        role=data.get("role"),
        telegram_id=data.get("tg"),
        user_id=data.get("uid"),
        tenant_id=uuid.UUID(tid) if tid else None,
        name=data.get("name"),
    )


def require_platform(principal: Principal = Depends(get_principal)) -> Principal:
    if not principal.is_platform:
        raise HTTPException(status_code=403, detail="platform access required")
    return principal


def require_platform_owner(principal: Principal = Depends(get_principal)) -> Principal:
    if not principal.is_platform_owner:
        raise HTTPException(status_code=403, detail="platform owner access required")
    return principal


async def tenant_context(
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(db_session),
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-Id"),
    tenant_id_q: str | None = Query(default=None, alias="tenant_id"),
) -> tuple[uuid.UUID, Principal]:
    """Resolve the active tenant for tenant-scoped endpoints.

    - tenant_admin: locked to their own tenant (header/query ignored).
    - platform user: may target any tenant via X-Tenant-Id / ?tenant_id (impersonation).
    """
    if principal.type == "tenant_admin" and principal.tenant_id:
        tenant_id = principal.tenant_id
    elif principal.is_platform:
        raw = x_tenant_id or tenant_id_q
        if not raw:
            raise HTTPException(status_code=400, detail="tenant_id required for platform access")
        try:
            tenant_id = uuid.UUID(raw)
        except ValueError:
            raise HTTPException(status_code=400, detail="invalid tenant_id")
    else:
        raise HTTPException(status_code=403, detail="tenant access required")

    tenant = await session.get(Tenant, tenant_id)
    if not tenant or tenant.status == TenantStatus.DELETED:
        raise HTTPException(status_code=404, detail="tenant not found")
    return tenant_id, principal


async def get_active_tenant(
    ctx: tuple[uuid.UUID, Principal] = Depends(tenant_context),
    session: AsyncSession = Depends(db_session),
) -> Tenant:
    tenant_id, _ = ctx
    tenant = await session.get(Tenant, tenant_id)
    if not tenant:
        raise HTTPException(status_code=404, detail="tenant not found")
    return tenant
