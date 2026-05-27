"""Client payments: submission (cash/card+receipt) + admin approve/reject.

Approval applies the amount to the installment schedule (installment_service)."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ActorType, ClientPaymentStatus, Currency, PaymentMethod
from app.models.installments import Installment
from app.models.payments import ClientPayment
from app.services import audit_service, installment_service
from app.services.errors import ConflictError, NotFoundError, ValidationError


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


async def create_payment(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    *,
    client_id: uuid.UUID,
    installment_id: uuid.UUID | None,
    amount: Decimal | float | str,
    currency: Currency = Currency.UZS,
    method: PaymentMethod = PaymentMethod.CASH,
    receipt_file_id: uuid.UUID | None = None,
    card_id: uuid.UUID | None = None,
    submitted_via: str = "bot",
    submitted_by_telegram_id: int | None = None,
    auto_approve: bool = False,
    actor_id: str | None = None,
) -> ClientPayment:
    amount = Decimal(str(amount))
    if amount <= 0:
        raise ValidationError("amount must be positive")
    if method == PaymentMethod.CARD and not receipt_file_id and submitted_via == "bot":
        raise ValidationError("card payments require a receipt")
    # Quest 6 — server-side overpayment guard. Cap to remaining_amount.
    # If a client tries to over-pay, we accept ONLY the remaining and require
    # the caller to surface the difference (which they pass through `amount`).
    # Admin can override by setting `auto_approve=True` on a deliberate
    # rebate/correction; that's logged in audit.
    if installment_id and not auto_approve:
        installment = await session.get(Installment, installment_id)
        if installment and installment.tenant_id == tenant_id:
            remaining = Decimal(str(installment.remaining_amount or 0))
            if amount > remaining and remaining > 0:
                raise ValidationError(
                    f"amount exceeds remaining ({remaining}); use auto_approve=True to override",
                    code="overpayment",
                )

    payment = ClientPayment(
        tenant_id=tenant_id,
        client_id=client_id,
        installment_id=installment_id,
        amount=amount,
        currency=currency,
        method=method,
        status=ClientPaymentStatus.PENDING,
        receipt_file_id=receipt_file_id,
        card_id=card_id,
        submitted_via=submitted_via,
        submitted_by_telegram_id=submitted_by_telegram_id,
    )
    session.add(payment)
    await session.flush()

    if auto_approve:  # e.g. admin records a confirmed cash payment manually
        await approve_payment(session, payment, admin_id=actor_id)
    return payment


async def approve_payment(
    session: AsyncSession,
    payment: ClientPayment,
    *,
    admin_id: str | None = None,
) -> tuple[ClientPayment, Installment | None]:
    if payment.status != ClientPaymentStatus.PENDING:
        raise ConflictError("payment is not pending")

    payment.status = ClientPaymentStatus.APPROVED
    payment.reviewed_by_admin_id = admin_id
    payment.reviewed_at = _now()
    await session.flush()

    installment: Installment | None = None
    if payment.installment_id:
        installment = await session.get(Installment, payment.installment_id)
        if installment and installment.tenant_id == payment.tenant_id:
            await installment_service.apply_payment(session, installment, payment.amount, when=payment.reviewed_at)

    await audit_service.log_action(
        session, action="client_payment.approved", actor_type=ActorType.TENANT_ADMIN, actor_id=admin_id,
        tenant_id=payment.tenant_id, entity_type="client_payment", entity_id=payment.id,
        new_values={"amount": str(payment.amount)},
    )
    return payment, installment


async def reject_payment(
    session: AsyncSession,
    payment: ClientPayment,
    *,
    reason: str,
    admin_id: str | None = None,
) -> ClientPayment:
    if payment.status != ClientPaymentStatus.PENDING:
        raise ConflictError("payment is not pending")
    # Quest 6 — mandatory cancellation reason. UI should validate too, but the
    # server is authoritative so screenshots stay accountable.
    cleaned = (reason or "").strip()
    if not cleaned or len(cleaned) < 3:
        raise ValidationError("rejection reason is required (min 3 chars)", code="missing_reason")
    payment.status = ClientPaymentStatus.REJECTED
    payment.review_reason = cleaned
    payment.reviewed_by_admin_id = admin_id
    payment.reviewed_at = _now()
    await session.flush()

    await audit_service.log_action(
        session, action="client_payment.rejected", actor_type=ActorType.TENANT_ADMIN, actor_id=admin_id,
        tenant_id=payment.tenant_id, entity_type="client_payment", entity_id=payment.id,
        new_values={"reason": reason},
    )
    return payment


async def get_payment(session: AsyncSession, tenant_id: uuid.UUID, payment_id: uuid.UUID) -> ClientPayment:
    payment = await session.get(ClientPayment, payment_id)
    if not payment or payment.tenant_id != tenant_id:
        raise NotFoundError("payment not found")
    return payment
