"""Tokenized client invite links (section 8.1)."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ActorType, InviteStatus
from app.core.security import generate_invite_token, hash_invite_token
from app.models.tenant import Client, ClientInvite
from app.services import audit_service
from app.services.errors import ConflictError, NotFoundError, ValidationError


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


def build_deep_link(bot_username: str, token: str) -> str:
    return f"https://t.me/{bot_username}?start={token}"


async def create_invite(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    client_id: uuid.UUID,
    installment_id: uuid.UUID | None = None,
    ttl_days: int = 30,
) -> tuple[ClientInvite, str]:
    client = await session.get(Client, client_id)
    if not client or client.tenant_id != tenant_id:
        raise NotFoundError("client not found")

    token = generate_invite_token()
    invite = ClientInvite(
        tenant_id=tenant_id,
        client_id=client_id,
        installment_id=str(installment_id) if installment_id else None,
        token_hash=hash_invite_token(token),
        status=InviteStatus.PENDING,
        expires_at=_now() + timedelta(days=ttl_days),
    )
    session.add(invite)
    await session.flush()
    return invite, token


async def consume_token(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    token: str,
    telegram_id: int,
    telegram_username: str | None = None,
) -> Client:
    """Validate a start-token and bind the Telegram user to the client."""
    token_hash = hash_invite_token(token)
    invite = await session.scalar(
        select(ClientInvite).where(
            ClientInvite.tenant_id == tenant_id,
            ClientInvite.token_hash == token_hash,
        )
    )
    if not invite:
        raise NotFoundError("invite not found")
    if invite.status == InviteStatus.USED:
        # Allow re-entry if the same Telegram user is re-opening their own link.
        client = await session.get(Client, invite.client_id)
        if client and client.telegram_id == telegram_id:
            return client
        raise ConflictError("invite already used")
    if invite.status in (InviteStatus.REVOKED, InviteStatus.EXPIRED):
        raise ConflictError("invite is no longer valid")
    if invite.expires_at and invite.expires_at < _now():
        invite.status = InviteStatus.EXPIRED
        await session.flush()
        raise ConflictError("invite expired")

    client = await session.get(Client, invite.client_id)
    if not client or client.tenant_id != tenant_id:
        raise NotFoundError("client not found")

    # Guard: a Telegram account may already belong to another client in this tenant.
    other = await session.scalar(
        select(Client).where(
            Client.tenant_id == tenant_id,
            Client.telegram_id == telegram_id,
            Client.id != client.id,
        )
    )
    if other:
        raise ConflictError("this Telegram account is already linked to another client")

    client.telegram_id = telegram_id
    if telegram_username:
        client.telegram_username = telegram_username
    invite.status = InviteStatus.USED
    invite.used_at = _now()
    await session.flush()

    await audit_service.log_action(
        session, action="client.linked", actor_type=ActorType.CLIENT, actor_id=telegram_id,
        tenant_id=tenant_id, entity_type="client", entity_id=client.id,
        new_values={"telegram_id": telegram_id},
    )
    return client


async def find_client_by_telegram(session: AsyncSession, tenant_id: uuid.UUID, telegram_id: int) -> Client | None:
    return await session.scalar(
        select(Client).where(Client.tenant_id == tenant_id, Client.telegram_id == telegram_id)
    )
