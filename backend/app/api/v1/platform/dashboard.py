from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from datetime import timedelta

from app.api.deps import Principal, db_session, require_platform
from app.core.enums import InstallmentStatus, PlatformPaymentStatus, TenantStatus
from app.models.installments import Installment
from app.models.platform import AuditLog, Plan, PlatformPayment, Tenant
from app.models.tenant import Client

router = APIRouter(prefix="/platform/dashboard", tags=["platform:dashboard"])


def last_months(n: int = 6) -> list[tuple[str, datetime, datetime]]:
    """[(label 'Mon', start, end)] for the last n months (UTC), oldest first."""
    now = datetime.now(tz=timezone.utc)
    y, m = now.year, now.month
    months: list[tuple[int, int]] = []
    for _ in range(n):
        months.append((y, m))
        m -= 1
        if m == 0:
            m, y = 12, y - 1
    out: list[tuple[str, datetime, datetime]] = []
    for (yy, mm) in reversed(months):
        start = datetime(yy, mm, 1, tzinfo=timezone.utc)
        end = datetime(yy + (1 if mm == 12 else 0), 1 if mm == 12 else mm + 1, 1, tzinfo=timezone.utc)
        out.append((start.strftime("%b"), start, end))
    return out


@router.get("")
async def dashboard(months: int = 6, session: AsyncSession = Depends(db_session), _: Principal = Depends(require_platform)):
    months = max(3, min(12, months))

    async def count(stmt) -> int:
        return await session.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    base = select(Tenant).where(Tenant.status != TenantStatus.DELETED)
    total = await count(base)
    active = await count(base.where(Tenant.status == TenantStatus.ACTIVE))
    demo = await count(base.where(Tenant.status == TenantStatus.DEMO_ACTIVE))
    suspended = await count(base.where(Tenant.status == TenantStatus.SUSPENDED))
    blocked = await count(base.where(Tenant.status == TenantStatus.BLOCKED))
    ad_tenants = await count(base.where(Tenant.ads_enabled.is_(True)))

    pending_payments = await count(select(PlatformPayment).where(PlatformPayment.status == PlatformPaymentStatus.PENDING))

    now = datetime.now(tz=timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    approved_this_month = await session.scalar(
        select(func.coalesce(func.sum(PlatformPayment.approved_amount), 0)).where(
            PlatformPayment.status == PlatformPaymentStatus.APPROVED,
            PlatformPayment.reviewed_at >= month_start,
        )
    ) or 0

    # MRR estimate: sum of active/unlimited tenants' plan prices.
    mrr = await session.scalar(
        select(func.coalesce(func.sum(Plan.price), 0))
        .select_from(Tenant).join(Plan, Tenant.plan_id == Plan.id)
        .where(Tenant.status.in_([TenantStatus.ACTIVE, TenantStatus.UNLIMITED]))
    ) or 0

    active_installments = await count(select(Installment).where(Installment.status == InstallmentStatus.ACTIVE))

    # End-clients across ad-supported tenants.
    ad_tenant_ids = select(Tenant.id).where(Tenant.ads_enabled.is_(True), Tenant.status != TenantStatus.DELETED)
    ad_clients = await count(select(Client).where(Client.telegram_id.is_not(None), Client.tenant_id.in_(ad_tenant_ids)))

    # Approved-payment revenue series (for the chart; period from ?months=).
    revenue_series = []
    for label, start, end in last_months(months):
        amt = await session.scalar(
            select(func.coalesce(func.sum(PlatformPayment.approved_amount), 0)).where(
                PlatformPayment.status == PlatformPaymentStatus.APPROVED,
                PlatformPayment.reviewed_at >= start, PlatformPayment.reviewed_at < end)
        ) or 0
        revenue_series.append({"month": label, "amount": float(amt)})

    # Client-side crashes in the last 24h — surface on the platform dashboard
    # so the super-admin sees a notification badge whenever the frontend has
    # been throwing for users. The full list lives on the Audit page filtered
    # by action="client_error".
    one_day_ago = now - timedelta(hours=24)
    client_errors_24h = await session.scalar(
        select(func.count()).select_from(
            select(AuditLog.id)
            .where(AuditLog.action == "client_error", AuditLog.created_at >= one_day_ago)
            .subquery()
        )
    ) or 0

    return {
        "tenants": {"total": total, "active": active, "demo": demo, "suspended": suspended, "blocked": blocked},
        "ad_supported_tenants": ad_tenants,
        "ad_supported_end_clients": ad_clients,
        "pending_platform_payments": pending_payments,
        "approved_payments_this_month": float(approved_this_month),
        "mrr_estimate": float(mrr),
        "active_installments": active_installments,
        "revenue_series": revenue_series,
        "client_errors_24h": int(client_errors_24h),
    }
