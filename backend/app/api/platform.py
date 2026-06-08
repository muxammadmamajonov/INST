"""Platform-admin scoped endpoints — visible only to super_admin/support."""
from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete as sa_delete
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import current_user
from app.db import get_db
from app.models import (
    Broadcast,
    Customer,
    Installment,
    Invitation,
    Payment,
    Plan,
    Tenant,
    TenantBalanceTxn,
    TenantSubscription,
    TenantUser,
    User,
)
from app.models.enums import (
    BroadcastStatus,
    BroadcastTarget,
    InstallmentStatus,
    PaymentMethod,
    PaymentStatus,
    PlatformRole,
    TenantStatus,
)

router = APIRouter(prefix="/platform", tags=["platform"])


def _require_platform(user: User) -> None:
    if user.platform_role not in (PlatformRole.super_admin, PlatformRole.support):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "platform_only")


#: How long a freshly-minted owner-invite link stays valid.
OWNER_INVITE_HOURS = 72


def _owner_invite_url(token: str) -> str:
    """Deep link to a single-use owner-claim token. The first person to open it
    and confirm becomes the business owner; the token is then consumed and the
    link can't be reused or guessed (unlike the old ``business_<slug>`` link)."""
    from app.config import settings
    bot = settings.telegram_bot_username
    return f"https://t.me/{bot}?startapp=inv_{token}"


# ── platform-wide broadcasts (#203) ──────────────────────────────────────────
class PlatformBroadcastIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    body_uz: str = Field(min_length=1, max_length=4000)
    body_ru: str | None = Field(default=None, max_length=4000)
    media_url: str | None = Field(default=None, max_length=500)
    button_label: str | None = Field(default=None, max_length=64)
    button_url: str | None = Field(default=None, max_length=500)
    # Which slice of the user base to message. Defaults to "owners" — the
    # historical behaviour (an HQ announcement to active shop owners).
    segment: str = Field(default="owners")


def _broadcast_segment(b: Broadcast) -> str:
    tf = b.target_filter or {}
    seg = tf.get("segment") if isinstance(tf, dict) else None
    return seg or "owners"


def _platform_broadcast_dict(b: Broadcast) -> dict:
    return {
        "id": str(b.id),
        "title": b.title,
        "body_uz": b.body_uz,
        "body_ru": b.body_ru,
        "media_url": b.media_url,
        "button_label": b.button_label,
        "button_url": b.button_url,
        "segment": _broadcast_segment(b),
        "status": b.status.value,
        "sent_count": b.sent_count,
        "failed_count": b.failed_count,
        "created_at": b.created_at.isoformat() if b.created_at else None,
    }


@router.get("/broadcasts")
async def list_platform_broadcasts(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Recent HQ broadcasts (tenant_id NULL = platform-wide)."""
    _require_platform(user)
    rows = (await db.execute(
        select(Broadcast).where(Broadcast.tenant_id.is_(None))
        .order_by(Broadcast.created_at.desc()).limit(100)
    )).scalars().all()
    return {"items": [_platform_broadcast_dict(b) for b in rows], "total": len(rows)}


@router.post("/broadcasts", status_code=status.HTTP_201_CREATED)
async def create_platform_broadcast(
    payload: PlatformBroadcastIn,
    background: BackgroundTasks,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """(#203) Compose an HQ announcement to a chosen user SEGMENT (clients,
    demo-shop owners, …); delivered off the request path via the bot
    (notifications.deliver_platform_broadcast_bg)."""
    _require_platform(user)
    from app.services.user_segments import VALID_SEGMENTS
    if payload.segment not in VALID_SEGMENTS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "unknown_segment")
    b = Broadcast(
        tenant_id=None,
        title=payload.title.strip(),
        body_uz=payload.body_uz.strip(),
        body_ru=(payload.body_ru or None),
        media_url=(payload.media_url or None),
        button_label=payload.button_label or None,
        button_url=payload.button_url or None,
        target=BroadcastTarget.all if payload.segment == "all" else BroadcastTarget.custom,
        target_filter={"segment": payload.segment},
        status=BroadcastStatus.sending,
        created_by_user_id=user.id,
        started_at=datetime.now(UTC),
    )
    db.add(b)
    await db.flush()
    await db.commit()
    await db.refresh(b)
    from app.services.notifications import deliver_platform_broadcast_bg
    background.add_task(deliver_platform_broadcast_bg, broadcast_id=b.id)
    return _platform_broadcast_dict(b)


# ── all-users directory + segmentation (advanced broadcasting) ────────────────
@router.get("/users/segments")
async def list_user_segments(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Distinct Telegram-recipient counts per segment — the broadcast composer's
    reach preview. Platform-admin only."""
    _require_platform(user)
    from app.services.user_segments import SEGMENTS, segment_counts
    counts = await segment_counts(db)
    return {"segments": [
        {"key": k, "label_uz": SEGMENTS[k][0], "label_ru": SEGMENTS[k][1], "count": counts.get(k, 0)}
        for k in SEGMENTS
    ]}


@router.get("/users")
async def list_platform_users(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    segment: str = "all",
    q: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0, le=100_000),
) -> dict:
    """Every Muddato user (a Telegram recipient), filterable by segment +
    name/phone/username search, with their shop memberships and client flag.
    Platform-admin only (PII — phones)."""
    _require_platform(user)
    from app.services.user_segments import VALID_SEGMENTS, users_query
    if segment not in VALID_SEGMENTS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "unknown_segment")

    stmt = users_query(segment, q)
    total = (await db.execute(
        select(func.count()).select_from(stmt.order_by(None).subquery())
    )).scalar_one()
    rows = (await db.execute(
        stmt.order_by(User.created_at.desc()).limit(limit).offset(offset)
    )).scalars().all()

    # Batch the two enrichments for the page (no N+1): client flag + memberships.
    tg_ids = [u.telegram_id for u in rows if u.telegram_id is not None]
    client_tg: set[int] = set()
    if tg_ids:
        client_tg = {
            tid for tid in (await db.execute(
                select(Customer.telegram_id).where(Customer.telegram_id.in_(tg_ids)).distinct()
            )).scalars().all() if tid is not None
        }
    user_ids = [u.id for u in rows]
    memb: dict[UUID, list[dict]] = {}
    if user_ids:
        for uid, role, tname, tstatus in (await db.execute(
            select(TenantUser.user_id, TenantUser.role, Tenant.name, Tenant.status)
            .join(Tenant, Tenant.id == TenantUser.tenant_id)
            .where(TenantUser.user_id.in_(user_ids), TenantUser.is_active.is_(True))
        )).all():
            memb.setdefault(uid, []).append(
                {"tenant": tname, "role": role.value, "status": tstatus.value}
            )

    items = [{
        "id": str(u.id),
        "telegram_id": u.telegram_id,
        "telegram_username": u.telegram_username,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "phone": u.phone,
        "locale": u.locale,
        "platform_role": u.platform_role.value if u.platform_role else None,
        "is_client": u.telegram_id in client_tg,
        "memberships": memb.get(u.id, []),
        "created_at": u.created_at.isoformat() if u.created_at else None,
        "last_seen_at": u.last_seen_at.isoformat() if u.last_seen_at else None,
    } for u in rows]
    return {"items": items, "total": total, "limit": limit, "offset": offset}


async def _mint_owner_invite(db: AsyncSession, *, tenant_id, actor_user_id) -> str:
    """Create a one-shot owner invitation and return its share URL.
    Any previous unused owner invites for this tenant are invalidated so only
    the latest link works."""
    from app.api.invitations import _token

    # Invalidate older, still-open owner invites for this tenant.
    stale = (await db.execute(
        select(Invitation).where(
            Invitation.tenant_id == tenant_id,
            Invitation.kind == "staff",
            Invitation.role == "owner",
            Invitation.used_at.is_(None),
        )
    )).scalars().all()
    for s in stale:
        s.expires_at = datetime.now(UTC)

    inv = Invitation(
        token=_token(),
        tenant_id=tenant_id,
        kind="staff",
        role="owner",
        created_by_user_id=actor_user_id,
        expires_at=datetime.now(UTC) + timedelta(hours=OWNER_INVITE_HOURS),
    )
    db.add(inv)
    await db.flush()
    return _owner_invite_url(inv.token)


@router.get("/overview")
async def overview(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)

    tenants_total = (await db.execute(select(func.count(Tenant.id)))).scalar_one()
    by_status_rows = (await db.execute(
        select(Tenant.status, func.count(Tenant.id)).group_by(Tenant.status)
    )).all()
    by_status = {row[0].value: row[1] for row in by_status_rows}

    active_installments = (
        await db.execute(
            select(func.count(Installment.id)).where(Installment.status == InstallmentStatus.active)
        )
    ).scalar_one()
    pending_receipts = (
        await db.execute(
            select(func.count(Payment.id)).where(Payment.status == PaymentStatus.pending)
        )
    ).scalar_one()
    mrr_estimate = (
        await db.execute(
            select(func.coalesce(func.sum(Plan.price_monthly), 0))
            .select_from(Tenant)
            .join(Plan, Plan.code == Tenant.plan_code)
            .where(Tenant.status == TenantStatus.active)
        )
    ).scalar_one()

    # ── Real money metrics (GMV processed = approved customer payments) ──────
    now = datetime.now(UTC)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    # First day of the month 6 months back → 7 monthly buckets incl. this one.
    y, m = month_start.year, month_start.month - 6
    while m <= 0:
        m += 12
        y -= 1
    window_start = month_start.replace(year=y, month=m)

    approved_this_month = (await db.execute(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.status == PaymentStatus.approved,
            Payment.method != PaymentMethod.late_fee,  # (#121) exclude fee accruals from revenue
            Payment.approved_at.is_not(None),
            Payment.approved_at >= month_start,
        )
    )).scalar_one()

    pending_tenant_count = (await db.execute(
        select(func.count(func.distinct(Payment.tenant_id))).where(
            Payment.status == PaymentStatus.pending
        )
    )).scalar_one()

    customers_total = (await db.execute(select(func.count(Customer.id)))).scalar_one()

    month_col = func.date_trunc("month", Payment.approved_at)
    series_rows = (await db.execute(
        select(month_col.label("m"), func.coalesce(func.sum(Payment.amount), 0))
        .where(
            Payment.status == PaymentStatus.approved,
            Payment.method != PaymentMethod.late_fee,  # (#121) exclude fee accruals from GMV
            Payment.approved_at.is_not(None),
            Payment.approved_at >= window_start,
        )
        .group_by("m")
    )).all()
    by_month: dict[str, int] = {}
    for row in series_rows:
        dt = row[0]
        by_month[f"{dt.year}-{dt.month:02d}"] = int(row[1] or 0)
    revenue_series = []
    yy, mm = window_start.year, window_start.month
    for _ in range(7):
        key = f"{yy}-{mm:02d}"
        revenue_series.append({"year": yy, "month": mm, "amount": by_month.get(key, 0)})
        mm += 1
        if mm > 12:
            mm = 1
            yy += 1

    return {
        "tenants_total": tenants_total,
        "tenants_by_status": {
            "active": by_status.get("active", 0),
            "demo": by_status.get("demo", 0),
            "suspended": by_status.get("suspended", 0),
            "blocked": by_status.get("blocked", 0),
        },
        "active_installments": active_installments,
        "pending_receipts": pending_receipts,
        "pending_tenant_count": int(pending_tenant_count or 0),
        "mrr_estimate_uzs": int(mrr_estimate or 0),
        "approved_this_month_uzs": int(approved_this_month or 0),
        "customers_total": int(customers_total or 0),
        "revenue_series": revenue_series,
    }


@router.get("/payments")
async def platform_payments(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
) -> dict:
    """Cross-tenant payment oversight (read-only). Receipt approval stays with
    the tenant; this is the platform's monitoring view + the Overview CTA."""
    _require_platform(user)

    now = datetime.now(UTC)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    collected = (await db.execute(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.status == PaymentStatus.approved,
            Payment.method != PaymentMethod.late_fee,  # (#121) exclude fee accruals from revenue
            Payment.approved_at.is_not(None),
            Payment.approved_at >= month_start,
        )
    )).scalar_one()
    pending_amount = (await db.execute(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.status == PaymentStatus.pending)
    )).scalar_one()
    pending_count = (await db.execute(
        select(func.count(Payment.id)).where(Payment.status == PaymentStatus.pending)
    )).scalar_one()

    q = (
        select(Payment, Tenant.name)
        .join(Tenant, Tenant.id == Payment.tenant_id)
        .order_by(Payment.created_at.desc())
    )
    if status_filter:
        try:
            statuses = [PaymentStatus(s.strip()) for s in status_filter.split(",") if s.strip()]
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_status") from None
        if statuses:
            q = q.where(Payment.status.in_(statuses))
    rows = (await db.execute(q.limit(min(limit, 200)))).all()
    items = [
        {
            "id": str(p.id),
            "tenant_id": str(p.tenant_id),
            "tenant_name": tname,
            "amount": int(p.amount or 0),
            "method": p.method.value,
            "status": p.status.value,
            "receipt_image_url": p.receipt_image_url,
            "created_at": p.created_at.isoformat(),
            "paid_at": p.paid_at.isoformat() if p.paid_at else None,
        }
        for (p, tname) in rows
    ]
    return {
        "collected_this_month_uzs": int(collected or 0),
        "pending_amount_uzs": int(pending_amount or 0),
        "pending_count": int(pending_count or 0),
        "items": items,
    }


# ── tenant create + status change ──────────────────────────────────────────

class TenantIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str | None = Field(default=None, max_length=64)
    plan_code: str = Field(default="lite", min_length=1, max_length=32)
    locale: str = Field(default="uz", pattern="^(uz|ru)$")
    contact_phone: str | None = Field(default=None, max_length=32)
    billing_email: str | None = Field(default=None, max_length=254)


@router.post("/tenants", status_code=status.HTTP_201_CREATED)
async def create_tenant(
    body: TenantIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    import re
    base = body.slug or re.sub(r"[^a-z0-9]+", "-", body.name.lower()).strip("-") or "biznes"
    candidate = base
    n = 0
    while (await db.execute(select(Tenant.id).where(Tenant.slug == candidate))).first():
        n += 1
        candidate = f"{base}-{n}"
    tenant = Tenant(
        name=body.name, slug=candidate,
        plan_code=body.plan_code,
        status=TenantStatus.demo,
        locale=body.locale,
        contact_phone=body.contact_phone,
        billing_email=body.billing_email,
    )
    db.add(tenant)
    await db.flush()    # need tenant.id for the audit row
    share_url = await _mint_owner_invite(db, tenant_id=tenant.id, actor_user_id=user.id)
    from app.services import audit
    await audit.record(
        db, action="tenant.create", tenant_id=tenant.id,
        actor_user_id=user.id, entity_type="tenant", entity_id=str(tenant.id),
        after={"slug": tenant.slug, "plan_code": tenant.plan_code},
    )
    await db.commit()
    await db.refresh(tenant)
    return {
        "id": str(tenant.id), "slug": tenant.slug, "name": tenant.name,
        "status": tenant.status.value, "share_url": share_url,
    }


@router.post("/tenants/{tenant_id}/owner-invite", status_code=status.HTTP_201_CREATED)
async def regenerate_owner_invite(
    tenant_id: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Mint a fresh single-use owner-claim link for an existing tenant."""
    _require_super(user)
    try:
        tid = UUID(tenant_id)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
    tenant = (await db.execute(select(Tenant).where(Tenant.id == tid))).scalar_one_or_none()
    if tenant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    share_url = await _mint_owner_invite(db, tenant_id=tenant.id, actor_user_id=user.id)
    await db.commit()
    return {"share_url": share_url, "expires_hours": OWNER_INVITE_HOURS}


@router.delete("/tenants/{tenant_id}", status_code=status.HTTP_200_OK)
async def delete_tenant(
    tenant_id: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    try:
        tid = UUID(tenant_id)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
    tenant = (await db.execute(select(Tenant).where(Tenant.id == tid))).scalar_one_or_none()
    if tenant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    slug, name, st = tenant.slug, tenant.name, tenant.status.value
    from app.services import audit
    await audit.record(
        db, action="tenant.delete", actor_user_id=user.id,
        entity_type="tenant", entity_id=str(tid),
        before={"slug": slug, "name": name, "status": st},
    )
    # (#172) Purge the tenant's KYC + receipt OBJECTS from object storage before the FK
    # cascade drops their rows — the cascade frees DB rows but would orphan bucket objects.
    from app.services.privacy import purge_tenant_media
    await purge_tenant_media(db, tid)
    # Drop the ORM object so its (non-cascade) relationships aren't walked at flush.
    db.expunge(tenant)
    # `payments.customer_id` and `installments.customer_id` are ON DELETE RESTRICT,
    # so the tenant→customers cascade would abort while payments/installments still
    # reference those customers. Delete installments first — that DB-cascades their
    # items, guarantor links and payments — then the tenant delete cascades the rest
    # (customers, products, settings, staff, notifications, …).
    await db.execute(sa_delete(Installment).where(Installment.tenant_id == tid))
    await db.execute(sa_delete(Tenant).where(Tenant.id == tid))
    await db.commit()
    return {"deleted": tenant_id, "slug": slug}


# ── tenant detail (professional view) + balance + plan ───────────────────────

async def _apply_balance(db, *, tenant: Tenant, amount: int, kind: str, note: str | None, user_id) -> None:
    """Mutate a tenant's balance and append a ledger row. amount is signed."""
    from decimal import Decimal
    tenant.balance = (tenant.balance or Decimal(0)) + amount
    db.add(TenantBalanceTxn(
        tenant_id=tenant.id, amount=amount, kind=kind, note=note,
        balance_after=tenant.balance, created_by_user_id=user_id,
    ))


@router.get("/tenants/{tenant_id}/detail")
async def tenant_detail(
    tenant_id: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Rich tenant snapshot for the platform drawer — stats + balance + plan."""
    _require_platform(user)
    try:
        tid = UUID(tenant_id)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
    t = (await db.execute(select(Tenant).where(Tenant.id == tid))).scalar_one_or_none()
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")

    customers = (await db.execute(
        select(func.count(Customer.id)).where(Customer.tenant_id == tid)
    )).scalar_one()
    active_contracts = (await db.execute(
        select(func.count(Installment.id)).where(
            Installment.tenant_id == tid,
            Installment.status.in_([InstallmentStatus.active, InstallmentStatus.overdue]),
        )
    )).scalar_one()
    financed = (await db.execute(
        select(func.coalesce(func.sum(Installment.principal), 0)).where(Installment.tenant_id == tid)
    )).scalar_one()
    received = (await db.execute(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.tenant_id == tid, Payment.status == PaymentStatus.approved,
        )
    )).scalar_one()
    staff = (await db.execute(
        select(func.count(TenantUser.id)).where(TenantUser.tenant_id == tid, TenantUser.is_active.is_(True))
    )).scalar_one()

    return {
        "id": str(t.id), "name": t.name, "slug": t.slug,
        "status": t.status.value, "plan_code": t.plan_code, "locale": t.locale,
        "contact_phone": t.contact_phone, "billing_email": t.billing_email,
        "balance": int(t.balance or 0),
        "plan_overrides": t.plan_overrides or {},
        "created_at": t.created_at.isoformat(),
        "trial_ends_at": t.trial_ends_at.isoformat() if t.trial_ends_at else None,
        "stats": {
            "customers": customers,
            "active_contracts": active_contracts,
            "financed": int(financed or 0),
            "received": int(received or 0),
            "staff": staff,
        },
    }


class BalanceTopupIn(BaseModel):
    # (#200) Sane single-credit cap (~$8k) so a fat-finger extra zero is rejected
    # with 422 instead of silently crediting up to a billion so'm.
    amount: int = Field(gt=0, le=100_000_000)   # so'm
    note: str | None = Field(default=None, max_length=300)


@router.post("/tenants/{tenant_id}/balance")
async def topup_balance(
    tenant_id: str,
    body: BalanceTopupIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Add funds to a tenant's prepaid balance (super-admin only)."""
    _require_super(user)
    try:
        tid = UUID(tenant_id)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
    t = (await db.execute(select(Tenant).where(Tenant.id == tid))).scalar_one_or_none()
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    await _apply_balance(db, tenant=t, amount=body.amount, kind="topup", note=body.note, user_id=user.id)
    from app.services import audit
    await audit.record(
        db, action="tenant.balance_topup", tenant_id=t.id, actor_user_id=user.id,
        entity_type="tenant", entity_id=str(t.id), after={"amount": body.amount, "balance": int(t.balance)},
    )
    await db.commit()
    return {"balance": int(t.balance)}


# ── tenant-initiated top-ups (review queue) ──────────────────────────────────

@router.get("/topups")
async def list_topups(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = "pending",
) -> dict:
    """Tenant balance top-up requests for the review queue (pending by default)."""
    _require_platform(user)
    from app.models import TenantTopup
    q = (
        select(TenantTopup, Tenant.name)
        .join(Tenant, Tenant.id == TenantTopup.tenant_id)
        .order_by(TenantTopup.created_at.desc())
    )
    if status_filter:
        q = q.where(TenantTopup.status == status_filter)
    rows = (await db.execute(q.limit(200))).all()
    return {"items": [{
        "id": str(r.id), "tenant_id": str(r.tenant_id), "tenant_name": name,
        "amount": int(r.amount), "method": r.method, "status": r.status,
        "receipt_url": r.receipt_url, "created_at": r.created_at.isoformat(),
    } for r, name in rows]}


@router.post("/topups/{topup_id}/approve")
async def approve_topup(
    topup_id: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Confirm a card-transfer top-up and credit the tenant's balance."""
    _require_super(user)
    from app.models import TenantTopup
    from app.services import audit
    from app.services import subscription_checkout as sc
    try:
        tid = UUID(topup_id)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_id") from None
    topup = (await db.execute(select(TenantTopup).where(TenantTopup.id == tid))).scalar_one_or_none()
    if topup is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "topup_not_found")
    if topup.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, "not_pending")
    credited = await sc.mark_topup_paid(db, topup, reviewed_by_user_id=user.id)
    await audit.record(
        db, action="subscription.confirm", tenant_id=topup.tenant_id, actor_user_id=user.id,
        entity_type="topup", entity_id=str(topup.id),
        after={"amount": int(topup.amount), "method": topup.method},
    )
    await db.commit()
    return {"id": str(topup.id), "status": topup.status, "credited": credited}


@router.post("/topups/{topup_id}/reject")
async def reject_topup(
    topup_id: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    from datetime import datetime as _dt

    from app.models import TenantTopup
    try:
        tid = UUID(topup_id)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_id") from None
    topup = (await db.execute(select(TenantTopup).where(TenantTopup.id == tid))).scalar_one_or_none()
    if topup is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "topup_not_found")
    if topup.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, "not_pending")
    topup.status = "rejected"
    topup.reviewed_by_user_id = user.id
    topup.reviewed_at = _dt.now(UTC)
    await db.commit()
    return {"id": str(topup.id), "status": topup.status}


class SetPlanIn(BaseModel):
    plan_code: str = Field(min_length=1, max_length=32)


@router.post("/tenants/{tenant_id}/set-plan")
async def set_tenant_plan(
    tenant_id: str,
    body: SetPlanIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Platform override — set a tenant's plan directly (no balance charge)."""
    _require_super(user)
    try:
        tid = UUID(tenant_id)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
    # The target plan must exist (or be the built-in "trial").
    if body.plan_code != "trial":
        exists = (await db.execute(
            select(Plan.id).where(Plan.code == body.plan_code)
        )).first()
        if not exists:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "unknown_plan")
    t = (await db.execute(select(Tenant).where(Tenant.id == tid))).scalar_one_or_none()
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    prev = t.plan_code
    t.plan_code = body.plan_code
    if body.plan_code != "trial" and t.status in (TenantStatus.demo, TenantStatus.suspended):
        t.status = TenantStatus.active
        t.trial_ends_at = None
        t.suspended_at = None
    from app.services import audit
    await audit.record(
        db, action="tenant.set_plan", tenant_id=t.id, actor_user_id=user.id,
        entity_type="tenant", entity_id=str(t.id), after={"from": prev, "to": body.plan_code},
    )
    await db.commit()
    return {"plan_code": t.plan_code, "status": t.status.value}


def _reject_negative_overage(v: dict | None) -> dict | None:
    """(#134) Reject negative per-unit prices in an overage map {key: {price, ...}};
    a negative overage price flows into compute_amount and yields a negative line."""
    if v:
        for key, spec in v.items():
            if not isinstance(spec, dict) or spec.get("price") is None:
                continue
            try:
                price = float(spec["price"])
            except (TypeError, ValueError) as e:
                raise ValueError(f"overage.{key}.price must be a number") from e
            if price < 0:
                raise ValueError(f"overage.{key}.price must be >= 0")
    return v


def _reject_negative_limits(v: dict | None) -> dict | None:
    """(#134) Reject negative caps in a limits map {key: int|null}."""
    if v:
        for key, val in v.items():
            if val is None:
                continue
            try:
                n = int(val)
            except (TypeError, ValueError) as e:
                raise ValueError(f"limit.{key} must be an integer") from e
            if n < 0:
                raise ValueError(f"limit.{key} must be >= 0")
    return v


class PlanOverridesIn(BaseModel):
    # Any subset; null clears that override.
    price_monthly: int | None = Field(default=None, ge=0)
    limits:        dict | None = None     # {limit_key: int|null}
    overage:       dict | None = None     # {limit_key: {price, enabled, mode}}

    @field_validator("overage")
    @classmethod
    def _ck_overage(cls, v: dict | None) -> dict | None:
        return _reject_negative_overage(v)

    @field_validator("limits")
    @classmethod
    def _ck_limits(cls, v: dict | None) -> dict | None:
        return _reject_negative_limits(v)


@router.put("/tenants/{tenant_id}/plan-overrides")
async def set_plan_overrides(
    tenant_id: str,
    body: PlanOverridesIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Per-customer plan overrides — custom subscription price, limits, and
    overage prices for one business (Round 39)."""
    _require_super(user)
    try:
        tid = UUID(tenant_id)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
    t = (await db.execute(select(Tenant).where(Tenant.id == tid))).scalar_one_or_none()
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    ov: dict = {}
    if body.price_monthly is not None:
        ov["price_monthly"] = body.price_monthly
    if body.limits is not None:
        ov["limits"] = body.limits
    if body.overage is not None:
        ov["overage"] = body.overage
    t.plan_overrides = ov
    await db.commit()
    return {"plan_overrides": t.plan_overrides}


class TenantStatusIn(BaseModel):
    status: str = Field(pattern="^(active|demo|suspended|blocked)$")


@router.patch("/tenants/{tenant_id}/status")
async def set_tenant_status(
    tenant_id: str,
    body: TenantStatusIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    tenant = (await db.execute(select(Tenant).where(Tenant.id == tenant_id))).scalar_one_or_none()
    if tenant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    prev = tenant.status.value
    tenant.status = TenantStatus(body.status)
    from app.services import audit
    await audit.record(
        db, action="tenant.status_change", tenant_id=tenant.id,
        actor_user_id=user.id, entity_type="tenant", entity_id=str(tenant.id),
        before={"status": prev}, after={"status": tenant.status.value},
    )
    await db.commit()
    return {"id": str(tenant.id), "status": tenant.status.value}


# ── admin invite ───────────────────────────────────────────────────────────

class AdminInviteIn(BaseModel):
    telegram_id: int
    role: str = Field(pattern="^(super_admin|support)$")
    first_name: str | None = None


@router.post("/admins", status_code=status.HTTP_201_CREATED)
async def invite_admin(
    body: AdminInviteIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    target = (await db.execute(select(User).where(User.telegram_id == body.telegram_id))).scalar_one_or_none()
    if target is None:
        target = User(
            telegram_id=body.telegram_id,
            first_name=body.first_name or "Admin",
            platform_role=PlatformRole(body.role),
            is_active=True, locale="uz",
        )
        db.add(target)
        action = "created"
    else:
        target.platform_role = PlatformRole(body.role)
        target.is_active = True
        action = "promoted"
    await db.commit()
    await db.refresh(target)
    assert target.platform_role is not None  # set to PlatformRole(...) in both branches above
    return {"id": str(target.id), "telegram_id": target.telegram_id,
            "role": target.platform_role.value, "action": action}


class AdminInviteLinkIn(BaseModel):
    role: str = Field(default="support", pattern="^(super_admin|support)$")
    expires_hours: int = Field(default=72, ge=1, le=720)


@router.post("/admin-invitations", status_code=status.HTTP_201_CREATED)
async def create_admin_invitation(
    body: AdminInviteLinkIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Mint a single-use, role-scoped link that promotes whoever claims it.

    Security: only an existing platform admin can mint it, the role is baked
    into the token row (not chosen by the claimer), it is single-use and
    expires. The opener logs in via Telegram and is promoted on claim — no
    open ``anyone-becomes-admin`` URL.
    """
    _require_super(user)
    from datetime import timedelta

    from app.api.invitations import _token
    from app.config import settings
    from app.models import Invitation

    inv = Invitation(
        token=_token(),
        tenant_id=None,
        kind="platform_admin",
        role=body.role,
        preset={},
        created_by_user_id=user.id,
        expires_at=datetime.now(UTC) + timedelta(hours=body.expires_hours),
    )
    db.add(inv)
    await db.flush()
    from app.services import audit
    await audit.record(
        db, action="admin_invitation.create",
        actor_user_id=user.id, entity_type="invitation", entity_id=str(inv.id),
        after={"role": body.role},
    )
    await db.commit()
    await db.refresh(inv)

    base = settings.frontend_url.rstrip("/")
    bot = settings.telegram_bot_username
    return {
        "id": str(inv.id),
        "token": inv.token,
        "role": inv.role,
        "telegram_url": f"https://t.me/{bot}?startapp=inv_{inv.token}",
        "web_url": f"{base}/i/{inv.token}",
        "expires_at": inv.expires_at.isoformat(),
    }


# ── plan edit ──────────────────────────────────────────────────────────────

from decimal import Decimal as _Decimal


class PlanPatchIn(BaseModel):
    price_monthly:           _Decimal | None = Field(default=None, ge=0)
    max_active_installments: int | None = Field(default=None, ge=0)
    is_active:               bool | None = None
    name_uz:                 str | None = None
    name_ru:                 str | None = None
    description_uz:          str | None = None
    description_ru:          str | None = None
    # New plan capability flags (admin can rebalance plans without code change)
    bot_mode:                Literal["shared", "tenant"] | None = None
    allow_custom_domain:     bool | None = None
    max_custom_fields:       int | None = Field(default=None, ge=0)
    max_staff:               int | None = Field(default=None, ge=0)
    broadcasts_per_month:    int | None = Field(default=None, ge=0)
    # Round 26 capability flags + marketing badge + custom-plan unit price
    allow_pdf_template_upload: bool | None = None
    allow_api_keys:            bool | None = None
    allow_outbound_webhooks:   bool | None = None
    sms_included_per_month:    int | None = Field(default=None, ge=0)
    commission_management:     bool | None = None
    multi_branch:              bool | None = None
    risk_network_access:       bool | None = None
    reports_advanced:          bool | None = None
    badge:                     Literal["limited", "most_popular", "full", "custom"] | None = None
    price_per_installment:     _Decimal | None = Field(default=None, ge=0)
    sort_order:                int | None = Field(default=None, ge=0)
    # Round 39 — subscription + overage model
    max_branches:              int | None = Field(default=None, ge=0)
    overage:                   dict | None = None
    features:                  dict | None = None
    is_popular:                bool | None = None
    is_public:                 bool | None = None
    is_contact_sales:          bool | None = None

    @field_validator("overage")
    @classmethod
    def _ck_overage(cls, v: dict | None) -> dict | None:
        return _reject_negative_overage(v)


@router.patch("/plans/{code}")
async def update_plan(
    code: str,
    body: PlanPatchIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    plan = (await db.execute(select(Plan).where(Plan.code == code))).scalar_one_or_none()
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "plan_not_found")
    changes = body.model_dump(exclude_unset=True)
    for k, v in changes.items():
        setattr(plan, k, v)
    from app.services import audit
    await audit.record(
        db, action="plan.update", actor_user_id=user.id,
        entity_type="plan", entity_id=plan.code,
        after={k: (float(v) if hasattr(v, "is_finite") else v) for k, v in changes.items()},
    )
    await db.commit()
    return {"code": plan.code, "price_monthly": int(plan.price_monthly or 0)}


# How many plans the platform owner may create. "trial" is the built-in tier
# (not stored as a row), so this caps the manageable, owner-defined plans.
MAX_PLANS = 5


class PlanCreateIn(BaseModel):
    # Free-form slug — lowercase letters/digits/hyphen, owner's choice.
    code: str = Field(pattern="^[a-z0-9][a-z0-9-]{0,31}$")
    name_uz: str = Field(min_length=1, max_length=80)
    name_ru: str = Field(min_length=1, max_length=80)
    price_monthly: _Decimal = Field(default=_Decimal("0"), ge=0)
    max_active_installments: int | None = Field(default=None, ge=0)
    description_uz: str | None = None
    description_ru: str | None = None
    is_active: bool = True


@router.post("/plans", status_code=status.HTTP_201_CREATED)
async def create_plan(
    body: PlanCreateIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Create an owner-defined plan. Codes are free-form (any slug) but the
    total number of stored plans is capped at ``MAX_PLANS``. ``trial`` is a
    reserved built-in tier and cannot be created as a row."""
    _require_super(user)
    if body.code == "trial":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "reserved_code")
    existing = (await db.execute(select(Plan).where(Plan.code == body.code))).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "plan_exists")
    count = (await db.execute(select(func.count(Plan.id)))).scalar_one()
    if count >= MAX_PLANS:
        raise HTTPException(status.HTTP_409_CONFLICT, "plan_limit_reached")
    plan = Plan(
        code=body.code,
        name_uz=body.name_uz, name_ru=body.name_ru,
        description_uz=body.description_uz, description_ru=body.description_ru,
        price_monthly=body.price_monthly,
        max_active_installments=body.max_active_installments,
        is_active=body.is_active,
    )
    db.add(plan)
    from app.services import audit
    await audit.record(
        db, action="plan.create", actor_user_id=user.id,
        entity_type="plan", entity_id=body.code,
    )
    await db.commit()
    await db.refresh(plan)
    return {"id": str(plan.id), "code": plan.code}


@router.delete("/plans/{code}", status_code=status.HTTP_200_OK)
async def delete_plan(
    code: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    plan = (await db.execute(select(Plan).where(Plan.code == code))).scalar_one_or_none()
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "plan_not_found")
    in_use = (await db.execute(
        select(func.count(Tenant.id)).where(Tenant.plan_code == code)
    )).scalar_one()
    if in_use:
        raise HTTPException(status.HTTP_409_CONFLICT, "plan_in_use")
    from app.services import audit
    await audit.record(
        db, action="plan.delete", actor_user_id=user.id,
        entity_type="plan", entity_id=code,
    )
    await db.delete(plan)
    await db.commit()
    return {"deleted": code}


# ── platform setting upsert ────────────────────────────────────────────────

class SettingIn(BaseModel):
    value: dict | list | str | int | bool | None
    description: str | None = None


@router.put("/settings/{key}")
async def put_setting(
    key: str,
    body: SettingIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    # `PlatformSetting` is imported lazily below; declare it here too.
    from app.models import PlatformSetting as _PS
    s = (await db.execute(select(_PS).where(_PS.key == key))).scalar_one_or_none()
    value_dict = body.value if isinstance(body.value, dict) else {"v": body.value}
    if s is None:
        s = _PS(key=key, value=value_dict, description=body.description)
        db.add(s)
    else:
        s.value = value_dict
        if body.description is not None:
            s.description = body.description
    await db.commit()
    return {"key": s.key, "value": s.value}


# ── tenant list (unchanged below) ──────────────────────────────────────────

@router.get("/tenants")
async def list_tenants(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0, le=100_000),
) -> dict:
    _require_platform(user)
    q = select(Tenant).order_by(Tenant.created_at.desc())
    if status_filter:
        try:
            q = q.where(Tenant.status == TenantStatus(status_filter))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_status") from None
    rows = (await db.execute(q.offset(offset).limit(min(limit, 200)))).scalars().all()
    # (#139) Count the FILTERED query so the total matches the status filter.
    total = (await db.execute(
        select(func.count()).select_from(q.order_by(None).subquery())
    )).scalar_one()
    return {
        "items": [
            {
                "id": str(t.id),
                "slug": t.slug,
                "name": t.name,
                "status": t.status.value,
                "plan_code": t.plan_code,
                "locale": t.locale,
                "contact_phone": t.contact_phone,
                # Owner links are single-use tokens minted on demand, never a
                # guessable slug — the drawer fetches a fresh one when needed.
                "share_url": None,
                "created_at": t.created_at.isoformat(),
            }
            for t in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/plans")
async def list_plans(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(select(Plan).order_by(Plan.sort_order))).scalars().all()
    return {
        "items": [
            {
                "id": str(p.id),
                "code": p.code,
                "name_uz": p.name_uz, "name_ru": p.name_ru,
                "description_uz": p.description_uz, "description_ru": p.description_ru,
                "price_monthly": int(p.price_monthly or 0),
                "max_active_installments": p.max_active_installments,
                "features": p.features,
                "is_active": p.is_active,
                "bot_mode": p.bot_mode,
                "allow_custom_domain": p.allow_custom_domain,
                "max_custom_fields": p.max_custom_fields,
                "max_staff": p.max_staff,
                "broadcasts_per_month": p.broadcasts_per_month,
                "allow_pdf_template_upload": p.allow_pdf_template_upload,
                "allow_api_keys": p.allow_api_keys,
                "allow_outbound_webhooks": p.allow_outbound_webhooks,
                "sms_included_per_month": p.sms_included_per_month,
                "commission_management": p.commission_management,
                "multi_branch": p.multi_branch,
                "risk_network_access": p.risk_network_access,
                "reports_advanced": p.reports_advanced,
                "badge": p.badge,
                "price_per_installment": int(p.price_per_installment) if p.price_per_installment is not None else None,
                "sort_order": p.sort_order,
                "max_branches": p.max_branches,
                "overage": p.overage or {},
                "is_popular": p.is_popular,
                "is_public": p.is_public,
                "is_contact_sales": p.is_contact_sales,
            }
            for p in rows
        ],
    }


# ── admins ─────────────────────────────────────────────────────────────────

@router.get("/admins")
async def list_admins(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(User).where(User.platform_role.is_not(None)).order_by(User.created_at.desc())
    )).scalars().all()
    return {
        "items": [
            {
                "id": str(u.id),
                "telegram_id": u.telegram_id,
                "telegram_username": u.telegram_username,
                "first_name": u.first_name,
                "last_name": u.last_name,
                "photo_url": u.photo_url,
                "platform_role": u.platform_role.value if u.platform_role else None,
                "is_active": u.is_active,
                "last_seen_at": u.last_seen_at.isoformat() if u.last_seen_at else None,
                "created_at": u.created_at.isoformat(),
            }
            for u in rows
        ],
    }


def _require_super(user: User) -> None:
    if user.platform_role != PlatformRole.super_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "super_admin_only")


class AdminUpdateIn(BaseModel):
    role: str | None = Field(default=None, pattern="^(super_admin|support)$")
    is_active: bool | None = None


@router.patch("/admins/{user_id}")
async def update_admin(
    user_id: str,
    body: AdminUpdateIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Change a platform admin's role or active flag. Super-admin only; you
    cannot demote or deactivate yourself (prevents locking the platform out)."""
    _require_super(user)
    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if target is None or target.platform_role is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "admin_not_found")
    is_self = str(target.id) == str(user.id)
    if is_self and (body.is_active is False or (body.role is not None and body.role != PlatformRole.super_admin.value)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "cannot_demote_self")
    if body.role is not None:
        target.platform_role = PlatformRole(body.role)
    if body.is_active is not None:
        target.is_active = body.is_active
    await db.commit()
    await db.refresh(target)
    from app.services import audit
    await audit.record(db, action="admin.update", actor_user_id=user.id,
                       entity_type="user", entity_id=str(target.id))
    return {"id": str(target.id), "platform_role": target.platform_role.value if target.platform_role else None,
            "is_active": target.is_active}


@router.delete("/admins/{user_id}", status_code=status.HTTP_200_OK)
async def remove_admin(
    user_id: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Revoke platform access (strips platform_role; the user record stays, since
    they may also be a tenant member). Super-admin only; cannot remove yourself."""
    _require_super(user)
    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if target is None or target.platform_role is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "admin_not_found")
    if str(target.id) == str(user.id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "cannot_remove_self")
    target.platform_role = None
    await db.commit()
    from app.services import audit
    await audit.record(db, action="admin.revoke", actor_user_id=user.id,
                       entity_type="user", entity_id=str(target.id))
    return {"removed": str(target.id)}


# ── audit log ──────────────────────────────────────────────────────────────

from app.models import AuditLog


@router.get("/audit")
async def list_audit(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=200), offset: int = Query(default=0, ge=0, le=100_000),
    action: str | None = None,        # exact action OR a "tenant." category prefix
    tenant_id: str | None = None,
    date_from: str | None = None,     # ISO date (inclusive)
    date_to: str | None = None,       # ISO date (inclusive)
) -> dict:
    _require_platform(user)
    q = select(AuditLog)
    cnt = select(func.count(AuditLog.id))
    # ``action`` and ``tenant_id`` accept comma-separated lists (multi-select
    # filters); any action token ending with "." is a category prefix.
    if action:
        tokens = [a for a in (s.strip() for s in action.split(",")) if a]
        if tokens:
            from sqlalchemy import or_ as _or
            clauses = [
                AuditLog.action.like(f"{tok}%") if tok.endswith(".") else AuditLog.action == tok
                for tok in tokens
            ]
            q = q.where(_or(*clauses))
            cnt = cnt.where(_or(*clauses))
    if tenant_id:
        try:
            tids = [UUID(s.strip()) for s in tenant_id.split(",") if s.strip()]
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
        if tids:
            q = q.where(AuditLog.tenant_id.in_(tids))
            cnt = cnt.where(AuditLog.tenant_id.in_(tids))
    if date_from:
        from datetime import date as _date
        try:
            df = datetime.combine(_date.fromisoformat(date_from), datetime.min.time(), tzinfo=UTC)
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_date") from None
        q = q.where(AuditLog.created_at >= df)
        cnt = cnt.where(AuditLog.created_at >= df)
    if date_to:
        from datetime import date as _date
        try:
            dt = datetime.combine(_date.fromisoformat(date_to), datetime.max.time(), tzinfo=UTC)
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_date") from None
        q = q.where(AuditLog.created_at <= dt)
        cnt = cnt.where(AuditLog.created_at <= dt)

    rows = (await db.execute(
        q.order_by(AuditLog.created_at.desc()).offset(offset).limit(min(limit, 200))
    )).scalars().all()
    total = (await db.execute(cnt)).scalar_one()
    # Distinct actions present (for the filter dropdown).
    actions = [r[0] for r in (await db.execute(
        select(AuditLog.action).distinct().order_by(AuditLog.action)
    )).all()]
    return {
        "actions": actions,
        "items": [
            {
                "id": str(a.id),
                "tenant_id": str(a.tenant_id) if a.tenant_id else None,
                "actor_user_id": str(a.actor_user_id) if a.actor_user_id else None,
                "action": a.action,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "ip": a.ip,
                "created_at": a.created_at.isoformat(),
            }
            for a in rows
        ],
        "total": total,
    }


@router.delete("/audit", status_code=status.HTTP_200_OK)
async def clear_audit(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Wipe the audit log (platform-admin only). Like clearing notifications —
    READ + this bulk delete are the only operations the audit page exposes."""
    _require_super(user)
    deleted = (await db.execute(sa_delete(AuditLog))).rowcount or 0  # type: ignore[attr-defined]  # rowcount lives on CursorResult (DELETE), not the base Result stub
    await db.commit()
    return {"deleted": int(deleted)}


# ── promo codes ────────────────────────────────────────────────────────────

from decimal import Decimal

from app.models import PromoCode


class PromoCodeIn(BaseModel):
    code: str = Field(min_length=2, max_length=32)
    description: str | None = None
    kind: str = Field(pattern="^(percent|fixed)$")
    value: Decimal
    max_uses: int | None = None
    valid_from: datetime | None = None
    valid_until: datetime | None = None


@router.get("/promos")
async def list_promos(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0, le=100_000),
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(PromoCode).order_by(PromoCode.created_at.desc())
        .offset(offset).limit(limit)
    )).scalars().all()
    return {
        "items": [
            {
                "id": str(p.id),
                "code": p.code,
                "description": p.description,
                "kind": p.kind,
                "value": float(p.value or 0),
                "max_uses": p.max_uses,
                "used_count": p.used_count,
                "valid_from": p.valid_from.isoformat() if p.valid_from else None,
                "valid_until": p.valid_until.isoformat() if p.valid_until else None,
                "is_active": p.is_active,
            }
            for p in rows
        ],
    }


@router.post("/promos", status_code=status.HTTP_201_CREATED)
async def create_promo(
    body: PromoCodeIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    promo = PromoCode(**body.model_dump(exclude_unset=True))
    db.add(promo)
    await db.commit()
    await db.refresh(promo)
    return {"id": str(promo.id), "code": promo.code}


class PromoPatchIn(BaseModel):
    description: str | None = None
    kind: str | None = Field(default=None, pattern="^(percent|fixed)$")
    value: Decimal | None = None
    max_uses: int | None = None
    valid_from: datetime | None = None
    valid_until: datetime | None = None
    is_active: bool | None = None


@router.patch("/promos/{promo_id}")
async def update_promo(
    promo_id: str,
    body: PromoPatchIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    promo = (await db.execute(select(PromoCode).where(PromoCode.id == promo_id))).scalar_one_or_none()
    if promo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "promo_not_found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(promo, k, v)
    await db.commit()
    return {"id": str(promo.id), "code": promo.code, "is_active": promo.is_active}


@router.delete("/promos/{promo_id}", status_code=status.HTTP_200_OK)
async def delete_promo(
    promo_id: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    promo = (await db.execute(select(PromoCode).where(PromoCode.id == promo_id))).scalar_one_or_none()
    if promo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "promo_not_found")
    await db.delete(promo)
    await db.commit()
    return {"deleted": str(promo_id)}


# ── ad campaigns ───────────────────────────────────────────────────────────

from app.models import AdCampaign


@router.get("/ads")
async def list_ads(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0, le=100_000),
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(AdCampaign).order_by(AdCampaign.created_at.desc())
        .offset(offset).limit(limit)
    )).scalars().all()
    return {
        "items": [
            {
                "id": str(a.id),
                "name": a.name,
                "channel": a.channel,
                "status": a.status,
                "budget": int(a.budget or 0),
                "spent": int(a.spent or 0),
                "leads_count": a.leads_count,
                "converted_tenants": a.converted_tenants,
                "started_at": a.started_at.isoformat() if a.started_at else None,
                "ended_at": a.ended_at.isoformat() if a.ended_at else None,
                "notes": a.notes,
            }
            for a in rows
        ],
    }


class AdCampaignIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    channel: str = Field(min_length=2, max_length=40)
    status: str = Field(default="draft", pattern="^(draft|active|paused|ended)$")
    budget: int = 0
    spent: int = 0
    notes: str | None = None
    started_at: datetime | None = None
    ended_at: datetime | None = None


@router.post("/ads", status_code=status.HTTP_201_CREATED)
async def create_ad(
    body: AdCampaignIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    ad = AdCampaign(**body.model_dump(exclude_unset=True))
    db.add(ad)
    await db.commit()
    await db.refresh(ad)
    return {"id": str(ad.id), "name": ad.name}


class AdCampaignPatchIn(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    channel: str | None = Field(default=None, max_length=40)
    status: str | None = Field(default=None, pattern="^(draft|active|paused|ended)$")
    budget: int | None = None
    spent: int | None = None
    leads_count: int | None = None
    converted_tenants: int | None = None
    notes: str | None = None
    started_at: datetime | None = None
    ended_at: datetime | None = None


@router.patch("/ads/{ad_id}")
async def update_ad(
    ad_id: str,
    body: AdCampaignPatchIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    ad = (await db.execute(select(AdCampaign).where(AdCampaign.id == ad_id))).scalar_one_or_none()
    if ad is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "ad_not_found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(ad, k, v)
    await db.commit()
    return {"id": str(ad.id), "name": ad.name, "status": ad.status}


@router.delete("/ads/{ad_id}", status_code=status.HTTP_200_OK)
async def delete_ad(
    ad_id: str,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_super(user)
    ad = (await db.execute(select(AdCampaign).where(AdCampaign.id == ad_id))).scalar_one_or_none()
    if ad is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "ad_not_found")
    await db.delete(ad)
    await db.commit()
    return {"deleted": str(ad_id)}


# ── referrals ──────────────────────────────────────────────────────────────

from app.models import Referral


def _display_name(u: User | None) -> str | None:
    if u is None:
        return None
    full = f"{u.first_name or ''} {u.last_name or ''}".strip()
    return full or (f"@{u.telegram_username}" if u.telegram_username else None)


@router.get("/referrals")
async def list_referrals(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0, le=100_000),
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(Referral).order_by(Referral.created_at.desc())
        .offset(offset).limit(limit)
    )).scalars().all()

    # Resolve human-readable names so the UI shows people/businesses, not UUIDs.
    user_ids = {r.referrer_user_id for r in rows if r.referrer_user_id}
    tenant_ids = {r.referee_tenant_id for r in rows if r.referee_tenant_id}
    users: dict = {}
    tenants: dict = {}
    if user_ids:
        for u in (await db.execute(select(User).where(User.id.in_(user_ids)))).scalars():
            users[u.id] = u
    if tenant_ids:
        for tn in (await db.execute(select(Tenant).where(Tenant.id.in_(tenant_ids)))).scalars():
            tenants[tn.id] = tn

    return {
        "items": [
            {
                "id": str(r.id),
                "referrer_user_id": str(r.referrer_user_id),
                "referrer_name": _display_name(users.get(r.referrer_user_id)),
                "referee_tenant_id": str(r.referee_tenant_id) if r.referee_tenant_id else None,
                "referee_name": tenants[r.referee_tenant_id].name if (r.referee_tenant_id and r.referee_tenant_id in tenants) else None,
                "status": r.status,
                "credit_amount": float(r.credit_amount or 0),
                "notes": r.notes,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


def _referral_share_url(code: str) -> str:
    from app.config import settings
    return f"https://t.me/{settings.telegram_bot_username}?startapp=ref_{code}"


# Short, unambiguous codes (no 0/O/1/l/I) — easy to read and forward in chat.
_REF_ALPHABET = "abcdefghijkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789"
_REF_LEN = 8


async def _ensure_ref_code(db: AsyncSession, user: User) -> str:
    """Return the user's stable short referral code, minting one on first use.
    Replaces the old UUID-based deep link (?startapp=ref_<uuid>, 36 chars)."""
    if user.ref_code:
        return user.ref_code
    for _ in range(10):
        code = "".join(secrets.choice(_REF_ALPHABET) for _ in range(_REF_LEN))
        clash = (await db.execute(
            select(User.id).where(User.ref_code == code)
        )).first()
        if not clash:
            user.ref_code = code
            await db.commit()
            return code
    raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "ref_code_mint_failed")


@router.get("/referrals/my-link")
async def my_referral_link(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Self-invite: the signed-in user's own short, stable referral deep link."""
    _require_platform(user)
    code = await _ensure_ref_code(db, user)
    return {"share_url": _referral_share_url(code)}


class ReferralIn(BaseModel):
    notes: str | None = Field(default=None, max_length=500)


@router.post("/referrals", status_code=status.HTTP_201_CREATED)
async def create_referral(
    body: ReferralIn,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Return the signed-in user's share link. Idempotent: reuses an existing
    open (pending, no referee) referral instead of stacking duplicates — those
    duplicate rows were the reason the list filled up with un-removable entries."""
    _require_super(user)
    code = await _ensure_ref_code(db, user)
    existing = (await db.execute(
        select(Referral).where(
            Referral.referrer_user_id == user.id,
            Referral.referee_tenant_id.is_(None),
            Referral.status == "pending",
        ).order_by(Referral.created_at.desc())
    )).scalars().first()
    if existing is not None:
        if body.notes is not None:
            existing.notes = body.notes
            await db.commit()
        return {"id": str(existing.id), "share_url": _referral_share_url(code)}
    ref = Referral(referrer_user_id=user.id, status="pending", notes=body.notes)
    db.add(ref)
    await db.commit()
    await db.refresh(ref)
    return {"id": str(ref.id), "share_url": _referral_share_url(code)}


@router.delete("/referrals/{referral_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_referral(
    referral_id: UUID,
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Remove a referral row (e.g. a duplicate or test entry)."""
    _require_super(user)
    ref = (await db.execute(
        select(Referral).where(Referral.id == referral_id)
    )).scalars().first()
    if ref is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "referral_not_found")
    await db.delete(ref)
    await db.commit()


# ── settings (singleton key/value) ─────────────────────────────────────────

from app.models import PlatformSetting


@router.get("/settings")
async def list_settings(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    _require_platform(user)
    rows = (await db.execute(
        select(PlatformSetting).order_by(PlatformSetting.key)
    )).scalars().all()
    return {
        "items": [
            {"key": s.key, "value": s.value, "description": s.description}
            for s in rows
        ],
    }


@router.get("/risk/stats")
async def risk_network_stats(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Platform-wide health of the cross-tenant risk network (Round 23)."""
    _require_platform(user)
    from app.models import CustomerRiskSignal, TenantSettings
    from app.models.enums import RiskSignalStatus

    total_signals = (await db.execute(
        select(func.count(CustomerRiskSignal.id))
    )).scalar_one()
    by_status_rows = (await db.execute(
        select(CustomerRiskSignal.status, func.count(CustomerRiskSignal.id))
        .group_by(CustomerRiskSignal.status)
    )).all()
    by_severity_rows = (await db.execute(
        select(CustomerRiskSignal.severity, func.count(CustomerRiskSignal.id))
        .where(CustomerRiskSignal.status == RiskSignalStatus.published)
        .group_by(CustomerRiskSignal.severity)
    )).all()
    opt_in_count = (await db.execute(
        select(func.count(TenantSettings.id)).where(
            TenantSettings.risk_network_opt_in.is_(True)
        )
    )).scalar_one()
    distinct_hashes = (await db.execute(
        select(func.count(func.distinct(CustomerRiskSignal.jshshir_hash)))
        .where(CustomerRiskSignal.status == RiskSignalStatus.published)
    )).scalar_one()
    return {
        "total_signals": int(total_signals),
        "by_status": {st.value: cnt for st, cnt in by_status_rows},
        "published_by_severity": {sev.value: cnt for sev, cnt in by_severity_rows},
        "opt_in_tenant_count": int(opt_in_count),
        "flagged_customers": int(distinct_hashes),
    }


# Silence unused imports — kept available for future endpoints.
_ = (TenantSubscription, TenantUser)
