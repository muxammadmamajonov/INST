"""End-client self-service API (Mini App client surface).

Scoped strictly to the authenticated client (principal.user_id) within their
tenant. Clients can only ever read their own data."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, db_session, get_principal
from app.core.enums import InstallmentStatus, ScheduleStatus
from app.models.installments import Installment, InstallmentSchedule
from app.models.payments import ClientPayment
from app.models.tenant import Client

router = APIRouter(prefix="/client", tags=["client"])


def require_client(principal: Principal = Depends(get_principal)) -> Principal:
    if principal.type != "client" or not principal.tenant_id or not principal.user_id:
        raise HTTPException(status_code=403, detail="client access required")
    return principal


@router.get("/overview")
async def overview(principal: Principal = Depends(require_client), session: AsyncSession = Depends(db_session)):
    tenant_id = principal.tenant_id
    client_id = uuid.UUID(principal.user_id)

    client = await session.get(Client, client_id)
    if not client or client.tenant_id != tenant_id:
        raise HTTPException(status_code=404, detail="client not found")

    installments = list((await session.execute(
        select(Installment).where(
            Installment.tenant_id == tenant_id, Installment.client_id == client_id,
        ).order_by(Installment.created_at.desc())
    )).scalars())

    next_row = await session.scalar(
        select(InstallmentSchedule)
        .join(Installment, Installment.id == InstallmentSchedule.installment_id)
        .where(
            Installment.tenant_id == tenant_id, Installment.client_id == client_id,
            InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL, ScheduleStatus.OVERDUE]),
        )
        .order_by(InstallmentSchedule.due_date)
        .limit(1)
    )

    payments = list((await session.execute(
        select(ClientPayment).where(
            ClientPayment.tenant_id == tenant_id, ClientPayment.client_id == client_id,
        ).order_by(ClientPayment.created_at.desc()).limit(10)
    )).scalars())

    return {
        "client": {"full_name": client.full_name, "phone": client.phone},
        "installments": [
            {
                "id": str(i.id), "label": i.product_label, "currency": str(i.currency),
                "total_payable": float(i.total_payable), "paid_amount": float(i.paid_amount),
                "remaining_amount": float(i.remaining_amount), "status": str(i.status),
            }
            for i in installments
        ],
        "next_payment": (
            {
                "amount": float(next_row.amount) - float(next_row.paid_amount),
                "due_date": next_row.due_date.isoformat(),
            }
            if next_row else None
        ),
        "payments": [
            {"amount": float(p.amount), "currency": str(p.currency), "status": str(p.status),
             "created_at": p.created_at.isoformat()}
            for p in payments
        ],
    }
