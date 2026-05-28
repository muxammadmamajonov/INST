"""Click webhook — production-shaped stub. Real provider wiring happens once
the tenant fills in their merchant_id / secret_key via the admin UI."""
from __future__ import annotations

import hashlib
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db

router = APIRouter(prefix="/click", tags=["webhooks"])

# Click error codes — see https://docs.click.uz/click-api/
ERR_OK = 0
ERR_SIGN_CHECK_FAILED = -1
ERR_BAD_AMOUNT = -2
ERR_ACTION_NOT_FOUND = -3
ERR_TRANSACTION_NOT_FOUND = -5


@router.post("/prepare")
async def prepare(
    click_trans_id: Annotated[str, Form()],
    service_id: Annotated[str, Form()],
    click_paydoc_id: Annotated[str, Form()],
    merchant_trans_id: Annotated[str, Form()],
    amount: Annotated[str, Form()],
    action: Annotated[str, Form()],
    sign_time: Annotated[str, Form()],
    sign_string: Annotated[str, Form()],
    db: Annotated[AsyncSession, Depends(get_db)],  # noqa: ARG001
):
    """Stage 1: ask the merchant if the payment can be accepted."""
    # TODO: look up tenant by service_id, verify sign_string with their secret_key,
    # mark the candidate payment row as prepared.
    return {
        "click_trans_id": click_trans_id,
        "merchant_trans_id": merchant_trans_id,
        "merchant_prepare_id": click_paydoc_id,
        "error": ERR_OK,
        "error_note": "OK",
    }


@router.post("/complete")
async def complete(
    click_trans_id: Annotated[str, Form()],
    service_id: Annotated[str, Form()],
    merchant_trans_id: Annotated[str, Form()],
    merchant_prepare_id: Annotated[str, Form()],
    amount: Annotated[str, Form()],
    action: Annotated[str, Form()],
    error: Annotated[str, Form()],
    error_note: Annotated[str, Form()],
    sign_time: Annotated[str, Form()],
    sign_string: Annotated[str, Form()],
    db: Annotated[AsyncSession, Depends(get_db)],  # noqa: ARG001
):
    """Stage 2: Click confirms the user paid → flip the payment to approved."""
    return {
        "click_trans_id": click_trans_id,
        "merchant_trans_id": merchant_trans_id,
        "merchant_confirm_id": merchant_prepare_id,
        "error": ERR_OK,
        "error_note": "OK",
    }


def _click_sign(*, click_trans_id: str, service_id: str, secret_key: str,
                merchant_trans_id: str, amount: str, action: str, sign_time: str,
                merchant_prepare_id: str | None = None) -> str:
    parts = [click_trans_id, service_id, secret_key, merchant_trans_id]
    if merchant_prepare_id is not None:
        parts.append(merchant_prepare_id)
    parts += [amount, action, sign_time]
    return hashlib.md5("".join(parts).encode()).hexdigest()


# Re-exported for tests / future use.
__all__ = ("router", "_click_sign")


def _unused_signal_helper() -> None:
    raise HTTPException(status_code=500, detail="placeholder")
