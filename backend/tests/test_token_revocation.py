"""(#123) A session token issued before the user's revocation epoch
(``tokens_valid_from``) is rejected at auth — the mechanism behind "log out
everywhere" and a leaked-token reset, without waiting out the 14-day TTL."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.security import current_user, issue_token
from app.models import User


async def test_token_revocation_epoch(migrated_db) -> None:
    Session = async_sessionmaker(migrated_db, expire_on_commit=False)
    async with Session() as s:
        u = User(telegram_id=960123, is_active=True)
        s.add(u)
        await s.flush()
        token = issue_token(user_id=str(u.id))

        # No epoch → valid.
        assert (await current_user(token=token, db=s)).id == u.id

        # Epoch in the future (after the token's iat) → revoked.
        u.tokens_valid_from = datetime.now(UTC) + timedelta(hours=1)
        await s.commit()
        with pytest.raises(HTTPException) as ei:
            await current_user(token=token, db=s)
        assert ei.value.status_code == 401

        # Epoch in the past (before the token's iat) → valid again.
        u.tokens_valid_from = datetime.now(UTC) - timedelta(hours=1)
        await s.commit()
        assert (await current_user(token=token, db=s)).id == u.id
