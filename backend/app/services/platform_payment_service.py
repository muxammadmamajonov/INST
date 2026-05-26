"""Platform (tenant->owner) payments: receipt submission + approval/rejection.

Approval credits the tenant balance via billing_service.topup using the amount
the platform owner enters (not the amount the tenant declares)."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ActorType, Currency, PlatformPaymentStatus
from app.models.platform import PlatformPayment, Tenant
from app.services import audit_service, billing_service
from app.services.errors import ConflictError, NotFoundError, ValidationError


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


async def create_payment(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID | None,
    submitted_by_telegram_id: int | None,
    receipt_file_id: uuid.UUID | None = None,
    declared_amount: Decimal | None = None,
    currency: Currency = Currency.UZS,
) -> PlatformPayment:
    payment = PlatformPayment(
        tenant_id=tenant_id,
        submitted_by_telegram_id=submitted_by_telegram_id,
        receipt_file_id=receipt_file_id,
        declared_amount=declared_amount,
        currency=currency,
        status=PlatformPaymentStatus.PENDING,
    )
    session.add(payment)
    await session.flush()
    return payment


async def approve_payment(
    session: AsyncSession,
    payment: PlatformPayment,
    *,
    amount: Decimal,
    actor_id: str | None = None,
) -> PlatformPayment:
    if payment.status != PlatformPaymentStatus.PENDING:
        raise ConflictError("payment is not pending")
    amount = Decimal(str(amount))
    if amount <= 0:
        raise ValidationError("approved amount must be positive")
    if not payment.tenant_id:
        raise ValidationError("payment has no tenant")

    tenant = await session.get(Tenant, payment.tenant_id)
    if not tenant:
        raise NotFoundError("tenant not found")

    payment.status = PlatformPaymentStatus.APPROVED
    payment.approved_amount = amount
    payment.reviewed_by = actor_id
    payment.reviewed_at = _now()
    await session.flush()

    await billing_service.topup(
        session, tenant, amount,
        platform_payment_id=payment.id,
        actor_type=ActorType.PLATFORM_USER,
        actor_id=actor_id,
    )

    await audit_service.log_action(
        session,
        action="platform_payment.approved",
        actor_type=ActorType.PLATFORM_USER,
        actor_id=actor_id,
        tenant_id=tenant.id,
        entity_type="platform_payment",
        entity_id=payment.id,
        new_values={"amount": str(amount), "balance_after": str(tenant.balance)},
    )
    return payment


async def reject_payment(
    session: AsyncSession,
    payment: PlatformPayment,
    *,
    reason: str,
    actor_id: str | None = None,
) -> PlatformPayment:
    if payment.status != PlatformPaymentStatus.PENDING:
        raise ConflictError("payment is not pending")
    payment.status = PlatformPaymentStatus.REJECTED
    payment.review_reason = reason
    payment.reviewed_by = actor_id
    payment.reviewed_at = _now()
    await session.flush()

    await audit_service.log_action(
        session,
        action="platform_payment.rejected",
        actor_type=ActorType.PLATFORM_USER,
        actor_id=actor_id,
        tenant_id=payment.tenant_id,
        entity_type="platform_payment",
        entity_id=payment.id,
        new_values={"reason": reason},
    )
    return payment
