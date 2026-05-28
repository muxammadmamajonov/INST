"""Payme JSON-RPC webhook — production-shaped stub.

Payme uses Basic auth (Paycom:<merchant_key>) and JSON-RPC 2.0:
CheckPerformTransaction, CreateTransaction, PerformTransaction,
CheckTransaction, CancelTransaction, GetStatement.
"""
from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db

router = APIRouter(prefix="/payme", tags=["webhooks"])

# Standard Payme error codes (subset).
ERR_AUTH = -32504
ERR_METHOD_NOT_FOUND = -32601


@router.post("")
async def payme_rpc(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],  # noqa: ARG001
) -> dict[str, Any]:
    body = await request.json()
    method = body.get("method")
    rpc_id = body.get("id")

    # TODO: verify Basic auth against tenant's payme_secret_key.

    if method == "CheckPerformTransaction":
        return {"jsonrpc": "2.0", "id": rpc_id, "result": {"allow": True}}

    if method == "CreateTransaction":
        return {"jsonrpc": "2.0", "id": rpc_id, "result": {
            "transaction": body.get("params", {}).get("id"),
            "state": 1,
            "create_time": 0,
        }}

    if method == "PerformTransaction":
        return {"jsonrpc": "2.0", "id": rpc_id, "result": {
            "transaction": body.get("params", {}).get("id"),
            "state": 2,
            "perform_time": 0,
        }}

    if method == "CheckTransaction":
        return {"jsonrpc": "2.0", "id": rpc_id, "result": {
            "transaction": body.get("params", {}).get("id"),
            "state": 0,
            "create_time": 0,
            "perform_time": 0,
            "cancel_time": 0,
            "reason": None,
        }}

    if method == "CancelTransaction":
        return {"jsonrpc": "2.0", "id": rpc_id, "result": {
            "transaction": body.get("params", {}).get("id"),
            "state": -1,
            "cancel_time": 0,
        }}

    return {"jsonrpc": "2.0", "id": rpc_id, "error": {
        "code": ERR_METHOD_NOT_FOUND, "message": "method_not_found",
    }}
