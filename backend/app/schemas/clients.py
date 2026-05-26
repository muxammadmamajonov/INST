from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from app.core.enums import ClientStatus
from app.schemas.common import ORMModel


class ClientIn(BaseModel):
    first_name: str
    last_name: str | None = None
    phone: str | None = None
    notes: str | None = None
    status: ClientStatus = ClientStatus.ACTIVE


class ClientUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    phone: str | None = None
    notes: str | None = None
    status: ClientStatus | None = None


class ClientOut(ORMModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    full_name: str
    first_name: str | None
    last_name: str | None
    phone: str | None
    telegram_id: int | None
    telegram_username: str | None
    status: ClientStatus
    notes: str | None
    created_at: datetime


class InviteOut(BaseModel):
    invite_id: uuid.UUID
    token: str
    deep_link: str
    expires_at: datetime | None
