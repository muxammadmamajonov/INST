from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class LoginResponse(BaseModel):
    token: str
    expires_in_seconds: int = Field(default=14 * 86_400)


class MeTenant(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)
    id: UUID
    slug: str
    name: str
    role: str
    status: str
    plan_code: str = Field(serialization_alias="planCode")
    trial_ends_at: str | None = Field(default=None, serialization_alias="trialEndsAt")


class MeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)
    id: UUID
    telegram_id: int = Field(serialization_alias="telegramId")
    telegram_username: str | None = Field(default=None, serialization_alias="telegramUsername")
    first_name: str | None = Field(default=None, serialization_alias="firstName")
    last_name: str | None = Field(default=None, serialization_alias="lastName")
    photo_url: str | None = Field(default=None, serialization_alias="photoUrl")
    phone: str | None = None
    email: str | None = None
    birthdate: str | None = None
    gender: str | None = None
    locale: str
    platform_role: str | None = Field(default=None, serialization_alias="platformRole")
    tenants: list[MeTenant] = Field(default_factory=list)
