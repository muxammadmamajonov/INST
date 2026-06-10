"""Tenant-scoped endpoints — full CRUD per resource.

Every list / create / update / delete call is scoped to the *active* tenant.
The tenant is resolved from the ``X-Tenant-Id`` header; if absent we fall
back to the first tenant the user is a member of.
"""
from __future__ import annotations

from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from pydantic import BaseModel, Field
from sqlalchemy import Integer, cast, func, or_, select, text
from sqlalchemy import delete as sa_delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import current_user
from app.core.validators import UzPhone, UzPhoneOpt
from app.db import _apply_rls_scope, get_db
from app.models import (
    Broadcast,
    CatalogModel,
    Customer,
    Guarantor,
    Installment,
    InstallmentGuarantor,
    InstallmentItem,
    Invoice,
    Payment,
    Product,
    StockMovement,
    Tenant,
    TenantUser,
    User,
)
from app.models.enums import (
    BroadcastStatus,
    BroadcastTarget,
    CustomerStatus,
    InstallmentStatus,
    PaymentMethod,
    PaymentStatus,
    StockMovementKind,
    TenantRole,
    TenantStatus,
)
from app.schemas.common import LimitQ, OffsetQ

router = APIRouter(prefix="/tenant", tags=["tenant"])


# ── tenant resolution ──────────────────────────────────────────────────────

def _bind_tenant_log(tenant_id: UUID) -> None:
    """(#145) Bind tenant_id into the structlog request context so every log line
    during a tenant-scoped request is attributable to the tenant (the request
    middleware binds only request_id/path/method). Defensive — never raises."""
    try:
        import structlog
        structlog.contextvars.bind_contextvars(tenant_id=str(tenant_id))
    except Exception:
        pass


async def resolve_tenant(
    user: Annotated[User, Depends(current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-Id"),
) -> tuple[Tenant, TenantUser]:
    """Return ``(tenant, membership)`` for the user; 404 if no access."""
    from app.services import audit
    audit.set_impersonator(None)  # (#127) default; only an impersonated request stamps it
    q = select(TenantUser).where(TenantUser.user_id == user.id, TenantUser.is_active.is_(True))
    if x_tenant_id:
        try:
            q = q.where(TenantUser.tenant_id == UUID(x_tenant_id))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
    membership = (await db.execute(q.limit(1))).scalar_one_or_none()
    if membership is None:
        # Platform super-admins can enter any tenant's dashboard (support /
        # fixing issues). We synthesize an owner-level context — not persisted —
        # but require an explicit X-Tenant-Id so they can't act on a tenant by
        # accident. Audit-logged so impersonation is traceable.
        is_super = getattr(user.platform_role, "value", None) == "super_admin"
        if is_super and x_tenant_id:
            try:
                tid = UUID(x_tenant_id)
            except ValueError:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_tenant_id") from None
            tenant = (await db.execute(select(Tenant).where(Tenant.id == tid))).scalar_one_or_none()
            if tenant is None:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
            # (#109) Leave a trace EVERY time a super-admin enters a tenant they
            # are not a member of. The comment above used to claim this was
            # audit-logged; it wasn't. Commit the audit row here (this runs in a
            # dependency, so a read-only handler would otherwise roll it back),
            # then mark the synthesized membership so downstream handlers can
            # flag impersonated mutations.
            # (#128) Dedup: audit the ENTER once per ~hour per (admin, tenant), not
            # on every request — it previously wrote a row + committed each request.
            # Redis SET NX EX is truthy only when newly set; a Redis outage fails
            # OPEN (still audit) so the impersonation trace is never lost.
            should_audit = True
            try:
                from app.core.redis import get_redis
                key = f"superadmin_enter:{user.id}:{tenant.id}"
                should_audit = bool(await get_redis().set(key, "1", nx=True, ex=3600))
            except Exception:
                should_audit = True
            if should_audit:
                await audit.record(
                    db, action="tenant.super_admin_enter",
                    tenant_id=tenant.id, actor_user_id=user.id,
                    entity_type="tenant", entity_id=str(tenant.id),
                    after={"impersonating": True},
                )
                await db.commit()
            # (#127) Stamp the impersonator for the rest of the request so every
            # mutation's audit row is attributed to the entering super-admin.
            audit.set_impersonator(user.id)
            membership = TenantUser(
                tenant_id=tenant.id, user_id=user.id, role=TenantRole.owner, is_active=True,
            )
            membership.impersonated = True  # type: ignore[attr-defined]  # transient flag, not persisted
            # (#95) Scope DB work to the impersonated tenant under RLS too — a
            # super-admin entering one tenant should see only that tenant's rows.
            await _apply_rls_scope(db, tenant.id)
            _bind_tenant_log(tenant.id)
            return tenant, membership
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no_tenant_membership")
    tenant = (await db.execute(select(Tenant).where(Tenant.id == membership.tenant_id))).scalar_one()
    # (#95) Pin the RLS scope for the rest of the request now that the tenant is
    # known: every subsequent query runs as muddato_app with app.tenant_id set.
    await _apply_rls_scope(db, tenant.id)
    _bind_tenant_log(tenant.id)
    return tenant, membership


def _require_owner_or_manager(membership: TenantUser) -> None:
    if membership.role not in (TenantRole.owner, TenantRole.manager):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "owner_or_manager_only")


def _require_owner(membership: TenantUser) -> None:
    if membership.role != TenantRole.owner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "owner_only")


# ── overview ───────────────────────────────────────────────────────────────

@router.get("/overview")
async def tenant_overview(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx

    async def _compute() -> dict:
        debt_total = (await db.execute(
            select(func.coalesce(func.sum(Installment.principal - Installment.paid_amount), 0))
            .where(Installment.tenant_id == tenant.id, Installment.status.in_([
                InstallmentStatus.active, InstallmentStatus.overdue,
            ]))
        )).scalar_one()
        overdue = (await db.execute(
            select(func.coalesce(func.sum(Installment.principal - Installment.paid_amount), 0))
            .where(Installment.tenant_id == tenant.id, Installment.status == InstallmentStatus.overdue)
        )).scalar_one()
        due_today = (await db.execute(
            select(func.coalesce(func.sum(Installment.monthly_amount), 0))
            .where(Installment.tenant_id == tenant.id, Installment.next_due_date == date.today())
        )).scalar_one()
        pending_receipts = (await db.execute(
            select(func.count(Payment.id))
            .where(Payment.tenant_id == tenant.id, Payment.status == PaymentStatus.pending)
        )).scalar_one()

        status_counts_raw = (await db.execute(
            select(Installment.status, func.count(Installment.id))
            .where(Installment.tenant_id == tenant.id)
            .group_by(Installment.status)
        )).all()
        by_status = {row[0].value: row[1] for row in status_counts_raw}

        cust_count = (await db.execute(
            select(func.count(Customer.id)).where(Customer.tenant_id == tenant.id)
        )).scalar_one()
        prod_count = (await db.execute(
            select(func.count(Product.id)).where(
                Product.tenant_id == tenant.id, Product.is_active.is_(True),
            )
        )).scalar_one()

        return {
            "tenant": {"id": str(tenant.id), "name": tenant.name, "status": tenant.status.value},
            "debt_total_uzs": int(debt_total or 0),
            "overdue_uzs": int(overdue or 0),
            "due_today_uzs": int(due_today or 0),
            "pending_receipts": pending_receipts,
            "customers_count": cust_count,
            "active_products_count": prod_count,
            "installments_by_status": by_status,
        }

    # (#256) Read-through cache: this dashboard aggregate runs 6 COUNT/SUM queries
    # on every load and tolerates ~30s of staleness (it's a glanceable summary,
    # not a money-authoritative read). Keyed per tenant; fail-open on Redis fault.
    from app.core.cache import cached_json
    return await cached_json(
        f"overview:{tenant.id}", ttl=30, compute=_compute, label="tenant_overview",
    )


# ── customers ──────────────────────────────────────────────────────────────

class CustomerIn(BaseModel):
    full_name:       str = Field(min_length=2, max_length=120)
    phone:           UzPhone = Field(min_length=4, max_length=32)
    secondary_phone: UzPhoneOpt = Field(default=None, max_length=32)
    # Modern split fields — legacy `passport_id` still accepted for back-compat.
    passport_series: str | None = Field(default=None, max_length=8)
    passport_number: str | None = Field(default=None, max_length=16)
    passport_id:     str | None = Field(default=None, max_length=32)
    jshshir:         str | None = Field(default=None, min_length=14, max_length=14, pattern=r"^\d{14}$")
    birthdate:       date | None = None
    address:         str | None = Field(default=None, max_length=500)
    notes:           str | None = Field(default=None, max_length=1000)
    telegram_id:     int | None = None
    employment_place: str | None = Field(default=None, max_length=200)
    monthly_income:   Decimal | None = None
    mehnat_daftarchasi_photo_urls: list[str] | None = None


class CustomerPatch(BaseModel):
    full_name:       str | None = Field(default=None, min_length=2, max_length=120)
    phone:           UzPhoneOpt = Field(default=None, min_length=4, max_length=32)
    secondary_phone: UzPhoneOpt = None
    passport_series: str | None = None
    passport_number: str | None = None
    passport_id:     str | None = None
    jshshir:         str | None = Field(default=None, min_length=14, max_length=14, pattern=r"^\d{14}$")
    birthdate:       date | None = None
    address:         str | None = None
    notes:           str | None = None
    # (#85) status + telegram_id are intentionally NOT patchable here: status
    # changes must go through the audited approve/reject endpoints, and
    # telegram_id is identity (set only via the Telegram link flow). Exposing
    # them let a PATCH bypass moderation + audit and attach an arbitrary id.
    employment_place: str | None = Field(default=None, max_length=200)
    monthly_income:   Decimal | None = None
    mehnat_daftarchasi_photo_urls: list[str] | None = None


def _proxy_kyc(urls: list[str] | None, tenant_id: object) -> list[str]:
    """Rewrite stored KYC media values — a private ``KycBlob`` id (#113) or a
    legacy public URL — into authenticated, tenant-bound app-proxy URLs so a
    passport/ID scan is never returned to the client as a fetchable link
    (#107/#113). Idempotent: an empty or already-proxied value passes through."""
    from urllib.parse import quote

    from app.services.media import make_kyc_ref

    out: list[str] = []
    for v in urls or []:
        if not v or v.startswith("/api/"):
            out.append(v)
            continue
        ref = make_kyc_ref(value=v, tenant_id=str(tenant_id))
        out.append(f"/api/tenant/kyc-media?ref={quote(ref, safe='')}")
    return out


@router.get("/kyc-media")
async def kyc_media(
    ref: str,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Response:
    """Authenticated, tenant-bound proxy for a KYC photo (#107/#113).

    The media value is encrypted inside ``ref`` and bound to the owning tenant, so
    an anonymous caller or another tenant's member cannot fetch a passport/ID scan.
    New media is a PRIVATE ``KycBlob`` (Postgres or a private bucket); legacy
    values are public archive.org URLs still streamed server-side until backfilled.
    """
    from app.services.media import read_kyc_ref

    tenant, _ = ctx
    parsed = read_kyc_ref(ref)
    if parsed is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_ref")
    tid, value = parsed
    if tid != str(tenant.id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "wrong_tenant")

    headers = {"Cache-Control": "private, max-age=300"}

    # Legacy public archive.org URL (pre-#113): stream server-side until backfilled.
    if value.startswith(("http://", "https://")):
        from urllib.parse import urlparse

        import httpx

        # (#170) SSRF guard: the ref value is tenant-writable, so restrict fetches
        # to the archive.org family (where legacy KYC media lives) — an arbitrary or
        # internal host must never be reachable. archive.org redirects to its own
        # CDN (*.archive.org), so redirects stay in-family and are capped.
        host = (urlparse(value).hostname or "").lower()
        if host != "archive.org" and not host.endswith(".archive.org"):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "media_host_not_allowed")

        try:
            async with httpx.AsyncClient(timeout=20, follow_redirects=True, max_redirects=3) as client:
                resp = await client.get(value)
        except httpx.HTTPError:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, "fetch_failed") from None
        if resp.status_code != 200:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "media_not_found")
        return Response(
            content=resp.content,
            media_type=resp.headers.get("content-type", "application/octet-stream"),
            headers=headers,
        )

    # New private KycBlob: load by id, re-check tenant ownership, serve the bytes.
    from uuid import UUID as _UUID

    from app.models import KycBlob

    try:
        blob_id = _UUID(value)
    except (ValueError, TypeError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_ref") from None
    blob = (await db.execute(
        select(KycBlob).where(KycBlob.id == blob_id, KycBlob.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if blob is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "media_not_found")
    if blob.object_key:
        from app.services.receipt_storage import get_receipt_store
        store = get_receipt_store()
        if store is None:
            raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "kyc_store_unavailable")
        got = await store.get(blob.object_key)
        if got is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "media_not_found")
        content, ct = got
    else:
        content, ct = (blob.data or b""), blob.content_type
    return Response(content=content, media_type=ct, headers=headers)


def _customer_dict(c: Customer) -> dict:
    return {
        "id":              str(c.id),
        "full_name":       c.full_name,
        "phone":           c.phone,
        "secondary_phone": c.secondary_phone,
        "passport_series": c.passport_series,
        "passport_number": c.passport_number,
        "passport_id":     c.passport_id,
        "jshshir":         c.jshshir,
        "birthdate":       c.birthdate.isoformat() if c.birthdate else None,
        "address":         c.address,
        "status":          c.status.value,
        "telegram_id":     c.telegram_id,
        "notes":           c.notes,
        "employment_place": c.employment_place,
        "monthly_income":  int(c.monthly_income) if c.monthly_income is not None else None,
        "mehnat_daftarchasi_photo_urls": _proxy_kyc(c.mehnat_daftarchasi_photo_urls, c.tenant_id),
        "created_at":      c.created_at.isoformat(),
    }


def _derive_passport_id(series: str | None, number: str | None, fallback: str | None) -> str | None:
    if series and number:
        return f"{series.upper().strip()}{number.strip()}"
    return fallback


@router.get("/customers")
async def list_customers(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    q: str | None = None,
    status_filter: str | None = None,
    limit: LimitQ = 50, offset: OffsetQ = 0,
) -> dict:
    tenant, _ = ctx
    base = select(Customer).where(Customer.tenant_id == tenant.id)
    if status_filter:
        try:
            base = base.where(Customer.status == CustomerStatus(status_filter))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_status") from None
    if q:
        # One search box covers the plaintext identity fields. The government-ID
        # columns (passport_*, jshshir) are encrypted at rest (#72) and so are
        # not substring-searchable — a LIKE would scan ciphertext and match
        # nothing — so they're intentionally excluded here.
        term = q.strip().lower()
        like = f"%{term}%"
        digits = "".join(ch for ch in term if ch.isdigit())
        conds = [
            func.lower(Customer.full_name).like(like),
            func.lower(func.coalesce(Customer.phone, "")).like(like),
            func.lower(func.coalesce(Customer.secondary_phone, "")).like(like),
            func.lower(func.coalesce(Customer.address, "")).like(like),
        ]
        if digits:
            dlike = f"%{digits}%"
            conds += [
                func.coalesce(Customer.phone, "").like(dlike),
                func.coalesce(Customer.secondary_phone, "").like(dlike),
            ]
        base = base.where(or_(*conds))
    rows = (await db.execute(
        base.order_by(Customer.created_at.desc()).offset(offset).limit(min(limit, 200))
    )).scalars().all()
    # Total reflects the active filters so the header count + pagination match what
    # the user is actually looking at (not the whole unfiltered tenant book).
    count_q = select(func.count()).select_from(base.order_by(None).subquery())
    total = (await db.execute(count_q)).scalar_one()
    return {"items": [_customer_dict(c) for c in rows], "total": total, "limit": limit, "offset": offset}


# ── customer moderation (auto_approve_customers=false flow) ────────────────

@router.post("/customers/{cid}/approve")
async def approve_customer(
    cid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Flip a self-onboarded ``pending`` customer to ``active``.

    Called from the dashboard's "Yangi mijoz" moderation queue. Owners and
    managers only — sales staff can sell to approved customers but can't
    promote new ones.
    """
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    c = (await db.execute(
        select(Customer).where(Customer.id == cid, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    if c.status != CustomerStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "not_pending")
    c.status = CustomerStatus.active
    from app.services import audit
    user = (await db.execute(select(User).where(User.id == membership.user_id))).scalar_one()
    await audit.record(
        db, action="customer.approve", tenant_id=tenant.id,
        actor_user_id=user.id, entity_type="customer", entity_id=str(c.id),
    )
    await db.commit()
    await db.refresh(c)
    return _customer_dict(c)


@router.post("/customers/{cid}/reject")
async def reject_customer(
    cid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Reject a self-onboarded customer — flips them to ``blocked``.

    We keep the row (rather than deleting) so future invitation attempts
    from the same Telegram account can be matched against their history.
    """
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    c = (await db.execute(
        select(Customer).where(Customer.id == cid, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    if c.status != CustomerStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "not_pending")
    c.status = CustomerStatus.blocked
    from app.services import audit
    user = (await db.execute(select(User).where(User.id == membership.user_id))).scalar_one()
    await audit.record(
        db, action="customer.reject", tenant_id=tenant.id,
        actor_user_id=user.id, entity_type="customer", entity_id=str(c.id),
    )
    await db.commit()
    await db.refresh(c)
    return _customer_dict(c)


@router.get("/customers/{cid}")
async def get_customer(
    cid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    c = (await db.execute(
        select(Customer).where(Customer.id == cid, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    return _customer_dict(c)


async def _mint_customer_invite(db: AsyncSession, tenant: Tenant, customer_id: UUID) -> dict:
    """Mint a one-time invite bound to a specific customer. When the joiner opens
    it, their Telegram id is attached to THIS customer (see invitations.claim),
    which is what gates new contracts on the customer having joined. Returns the
    token + canonical web URL; the caller commits."""
    import secrets
    from datetime import timedelta

    from app.api.invitations import _tenant_bot_username
    from app.config import settings
    from app.models import Invitation

    token = secrets.token_urlsafe(24)[:40]
    db.add(Invitation(
        token=token, tenant_id=tenant.id, kind="customer", customer_id=customer_id,
        expires_at=datetime.now(UTC) + timedelta(days=30),
    ))
    await db.flush()
    bot = await _tenant_bot_username(db, tenant)
    base = settings.frontend_url.rstrip("/")
    # Primary link is the BOT deep link (opens the Mini-App in Telegram via
    # startapp=inv_<token>, the same scheme regular invites use); web_url is a
    # browser fallback.
    return {
        "token": token,
        "url": f"https://t.me/{bot}?startapp=inv_{token}",
        "web_url": f"{base}/i/{token}",
    }


@router.post("/customers", status_code=status.HTTP_201_CREATED)
async def create_customer(
    body: CustomerIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    data = body.model_dump(exclude_unset=True)
    data["passport_id"] = _derive_passport_id(
        body.passport_series, body.passport_number, body.passport_id,
    )
    customer = Customer(tenant_id=tenant.id, status=CustomerStatus.active, **data)
    db.add(customer)
    await db.flush()
    # (#168) National-ID data collected → record the customer's KYC-processing consent
    # (lawful basis = consent; the operator collects it from the customer at intake).
    if customer.passport_id or customer.jshshir:
        from app.services.consent import record_consent
        await record_consent(
            db, subject_kind="customer", subject_id=customer.id, kind="kyc_processing",
            lawful_basis="consent", tenant_id=tenant.id, source="kyc",
        )
    # Auto-issue a one-time invite link the operator hands to the customer; the
    # customer becomes "joined" (gets a telegram_id) only after opening it.
    invite = await _mint_customer_invite(db, tenant, customer.id)
    await db.commit()
    await db.refresh(customer)
    return {**_customer_dict(customer), "invite": invite}


@router.post("/customers/{cid}/invite", status_code=status.HTTP_201_CREATED)
async def resend_customer_invite(
    cid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Re-issue a one-time invite for an existing customer (e.g. one created
    before this flow, or a lost link) so they can join via Telegram."""
    tenant, _ = ctx
    c = (await db.execute(
        select(Customer).where(Customer.id == cid, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    invite = await _mint_customer_invite(db, tenant, c.id)
    await db.commit()
    return invite


@router.patch("/customers/{cid}")
async def update_customer(
    cid: UUID,
    body: CustomerPatch,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    c = (await db.execute(
        select(Customer).where(Customer.id == cid, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    data = body.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(c, k, v)
    # Re-derive combined passport_id if series/number provided.
    if "passport_series" in data or "passport_number" in data:
        c.passport_id = _derive_passport_id(c.passport_series, c.passport_number, c.passport_id)
    await db.commit()
    await db.refresh(c)
    return _customer_dict(c)


@router.delete("/customers/{cid}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_customer(
    cid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    c = (await db.execute(
        select(Customer).where(Customer.id == cid, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    # Soft via status change: if there are active installments, refuse.
    open_ins = (await db.execute(
        select(func.count(Installment.id)).where(
            Installment.customer_id == c.id,
            Installment.status.in_([InstallmentStatus.active, InstallmentStatus.overdue]),
        )
    )).scalar_one()
    if open_ins:
        raise HTTPException(status.HTTP_409_CONFLICT, "customer_has_open_installments")
    # (#172) Purge KYC photos + receipt images (object-store bytes + rows) so the hard
    # delete doesn't orphan the most sensitive PII in storage.
    from app.services.privacy import purge_customer_media
    await purge_customer_media(db, c)
    await db.delete(c)
    await db.commit()


@router.get("/customers/{cid}/export")
async def export_customer_data(
    cid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Owner — export everything linked to a customer as a JSON bundle, to fulfil a
    data-subject access request (#167)."""
    tenant, membership = ctx
    _require_owner(membership)
    c = (await db.execute(
        select(Customer).where(Customer.id == cid, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    from app.services.privacy import export_customer
    return await export_customer(db, c)


@router.post("/customers/{cid}/erase")
async def erase_customer_data(
    cid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Owner — erase a customer's PII (right to erasure, #167). The customer is
    anonymized in place: financial records (installments/payments) are kept but
    every PII field is wiped, private KYC/receipt images are deleted, and
    SMS/notification/invitation PII is purged. Irreversible."""
    tenant, membership = ctx
    _require_owner(membership)
    c = (await db.execute(
        select(Customer).where(Customer.id == cid, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    from app.services.privacy import erase_customer
    counts = await erase_customer(db, c, actor_user_id=membership.user_id)
    await db.commit()
    return {"erased": True, "purged": counts}


# ── guarantors (kafil) ───────────────────────────────────────────────────

class GuarantorIn(BaseModel):
    full_name:       str = Field(min_length=2, max_length=120)
    phone:           UzPhone = Field(min_length=4, max_length=32)
    passport_series: str | None = Field(default=None, max_length=8)
    passport_number: str | None = Field(default=None, max_length=16)
    jshshir:         str | None = Field(default=None, min_length=14, max_length=14, pattern=r"^\d{14}$")
    relationship:    str | None = Field(default=None, max_length=64)
    telegram_id:     int | None = None
    address:         str | None = Field(default=None, max_length=500)
    photo_urls:      list[str] = Field(default_factory=list)


class GuarantorPatch(BaseModel):
    full_name:       str | None = Field(default=None, min_length=2, max_length=120)
    phone:           UzPhoneOpt = Field(default=None, min_length=4, max_length=32)
    passport_series: str | None = None
    passport_number: str | None = None
    jshshir:         str | None = Field(default=None, min_length=14, max_length=14, pattern=r"^\d{14}$")
    relationship:    str | None = None
    telegram_id:     int | None = None
    address:         str | None = None
    photo_urls:      list[str] | None = None


def _guarantor_dict(g: Guarantor) -> dict:
    return {
        "id":              str(g.id),
        "full_name":       g.full_name,
        "phone":           g.phone,
        "passport_series": g.passport_series,
        "passport_number": g.passport_number,
        "jshshir":         g.jshshir,
        "relationship":    g.relationship_label,
        "telegram_id":     g.telegram_id,
        "address":         g.address,
        "photo_urls":      _proxy_kyc(g.photo_urls, g.tenant_id),
        "created_at":      g.created_at.isoformat(),
    }


@router.get("/guarantors")
async def list_guarantors(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    q: str | None = None,
    limit: LimitQ = 50, offset: OffsetQ = 0,
) -> dict:
    tenant, _ = ctx
    base = select(Guarantor).where(Guarantor.tenant_id == tenant.id)
    if q:
        # jshshir is encrypted at rest (#72) and not substring-searchable; search
        # the plaintext name + phone only.
        like = f"%{q.lower()}%"
        base = base.where(
            func.lower(Guarantor.full_name).like(like)
            | Guarantor.phone.like(like)
        )
    rows = (await db.execute(
        base.order_by(Guarantor.created_at.desc()).offset(offset).limit(min(limit, 200))
    )).scalars().all()
    total = (await db.execute(
        select(func.count(Guarantor.id)).where(Guarantor.tenant_id == tenant.id)
    )).scalar_one()
    return {"items": [_guarantor_dict(g) for g in rows], "total": total}


@router.post("/guarantors", status_code=status.HTTP_201_CREATED)
async def create_guarantor(
    body: GuarantorIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    data = body.model_dump(exclude_unset=True)
    rel = data.pop("relationship", None)
    g = Guarantor(tenant_id=tenant.id, relationship_label=rel, **data)
    db.add(g)
    # (#87) A duplicate (tenant_id, phone) raises IntegrityError → the global
    # handler maps it to 409 guarantor_phone_exists. Previously a bare `except
    # Exception` here mislabeled ANY failure as a duplicate phone.
    await db.commit()
    await db.refresh(g)
    return _guarantor_dict(g)


@router.patch("/guarantors/{gid}")
async def update_guarantor(
    gid: UUID,
    body: GuarantorPatch,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    g = (await db.execute(
        select(Guarantor).where(Guarantor.id == gid, Guarantor.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if g is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "guarantor_not_found")
    data = body.model_dump(exclude_unset=True)
    if "relationship" in data:
        g.relationship_label = data.pop("relationship")
    for k, v in data.items():
        setattr(g, k, v)
    await db.commit()
    await db.refresh(g)
    return _guarantor_dict(g)


@router.delete("/guarantors/{gid}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_guarantor(
    gid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    g = (await db.execute(
        select(Guarantor).where(Guarantor.id == gid, Guarantor.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if g is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "guarantor_not_found")
    # (#172) Purge the guarantor's KYC photos from storage before the hard delete.
    from app.services.privacy import purge_guarantor_media
    await purge_guarantor_media(db, g)
    await db.delete(g)
    await db.commit()


# ── IMEI / serial-number lookup ──────────────────────────────────────────

@router.get("/imei-check")
async def imei_check(
    serial: str,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Check whether a serial / IMEI was already sold.

    Returns ``in_tenant`` (this shop — usually a hard duplicate) and
    ``cross_tenant`` (some other shop already sold this device — a soft
    warning that the unit may be re-sold / stolen). Cross-tenant counting
    never leaks which shop; only a boolean + count is returned.
    """
    tenant, _ = ctx
    s = serial.strip()
    if not s:
        return {"serial": s, "in_tenant": False, "cross_tenant_count": 0}
    in_tenant = (await db.execute(
        select(func.count(InstallmentItem.id))
        .join(Installment, Installment.id == InstallmentItem.installment_id)
        .where(Installment.tenant_id == tenant.id, InstallmentItem.serial_number == s)
    )).scalar_one()
    cross = (await db.execute(
        select(func.count(InstallmentItem.id))
        .join(Installment, Installment.id == InstallmentItem.installment_id)
        .where(Installment.tenant_id != tenant.id, InstallmentItem.serial_number == s)
    )).scalar_one()
    return {
        "serial": s,
        "in_tenant": in_tenant > 0,
        "in_tenant_count": int(in_tenant),
        "cross_tenant_count": int(cross),
    }


# ── cross-tenant risk network (Round 23) ────────────────────────────────────

class RiskReportIn(BaseModel):
    customer_id: UUID
    # Defaults to a fraud report — the only severity a tenant can raise by
    # hand. Auto signals (late_*) come from the daily job.
    severity: Literal["fraud_reported", "charged_off"] = "fraud_reported"
    note: str | None = Field(default=None, max_length=500)


@router.get("/risk/score")
async def risk_score(
    customer_id: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Risk profile for one of this tenant's customers — internal history +
    (if opted in) aggregated external signals. No source tenant is leaked."""
    from app.services import risk as risk_svc
    tenant, _ = ctx
    customer = (await db.execute(
        select(Customer).where(Customer.id == customer_id, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if customer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    return await risk_svc.score(db, tenant_id=tenant.id, customer=customer)


@router.post("/risk/report", status_code=status.HTTP_201_CREATED)
async def risk_report(
    body: RiskReportIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Manually flag a customer (e.g. confirmed fraud). Published immediately
    (no peer review yet — every report is audit-logged). Owner/manager only,
    and only meaningful for opted-in tenants with a JSHSHIR on file."""
    from app.models.enums import RiskSeverity, RiskSignalSource, RiskSignalStatus
    from app.services import audit
    from app.services import risk as risk_svc
    tenant, membership = ctx
    _require_owner_or_manager(membership)

    customer = (await db.execute(
        select(Customer).where(Customer.id == body.customer_id, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if customer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    if risk_svc.hash_jshshir(customer.jshshir) is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "customer_has_no_jshshir")

    sig = await risk_svc.upsert_signal(
        db,
        tenant_id=tenant.id,
        customer=customer,
        severity=RiskSeverity(body.severity),
        source=RiskSignalSource.manual,
        status=RiskSignalStatus.published,
        evidence={"note": body.note} if body.note else {},
    )
    await audit.record(
        db, action="risk.manual_report", tenant_id=tenant.id,
        actor_user_id=membership.user_id, entity_type="customer_risk_signal",
        entity_id=str(sig.id) if sig else str(body.customer_id),
        after={"severity": body.severity, "customer_id": str(body.customer_id)},
    )
    await db.commit()
    return {
        "ok": True,
        "created": sig is not None,
        "signal_id": str(sig.id) if sig else None,
    }


# ── products ───────────────────────────────────────────────────────────────

class ProductIn(BaseModel):
    name_uz:        str = Field(min_length=1, max_length=120)
    name_ru:        str | None = Field(default=None, max_length=120)
    sku:            str | None = Field(default=None, max_length=64)
    category:       str | None = Field(default=None, max_length=64)
    brand:          str | None = Field(default=None, max_length=64)
    catalog_model_id: UUID | None = None
    base_price:     Decimal = Field(ge=0)
    cost_price:     Decimal | None = Field(default=None, ge=0)
    stock:          int | None = Field(default=None, ge=0)
    description_uz: str | None = Field(default=None, max_length=1500)
    description_ru: str | None = Field(default=None, max_length=1500)
    attributes:     dict | None = None
    photo_urls:     list[str] | None = None
    is_active:      bool = True


class ProductPatch(BaseModel):
    name_uz:        str | None = None
    name_ru:        str | None = None
    sku:            str | None = None
    category:       str | None = None
    brand:          str | None = None
    catalog_model_id: UUID | None = None
    base_price:     Decimal | None = Field(default=None, ge=0)
    cost_price:     Decimal | None = Field(default=None, ge=0)
    stock:          int | None = Field(default=None, ge=0)
    description_uz: str | None = None
    description_ru: str | None = None
    attributes:     dict | None = None
    photo_urls:     list[str] | None = None
    is_active:      bool | None = None


def _product_dict(p: Product) -> dict:
    return {
        "id":              str(p.id),
        "sku":             p.sku,
        "name_uz":         p.name_uz,
        "name_ru":         p.name_ru,
        "category":        p.category,
        "brand":           p.brand,
        "catalog_model_id": str(p.catalog_model_id) if p.catalog_model_id else None,
        "base_price":      int(p.base_price or 0),
        "cost_price":      int(p.cost_price or 0) if p.cost_price else None,
        "stock":           p.stock,
        "min_stock_level": p.min_stock_level,
        "attributes":      p.attributes or {},
        "photo_urls":      p.photo_urls or [],
        "is_active":       p.is_active,
        "created_at":      p.created_at.isoformat(),
    }


@router.get("/products")
async def list_products(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    q: str | None = None,
    limit: LimitQ = 50, offset: OffsetQ = 0,
) -> dict:
    tenant, _ = ctx
    base = select(Product).where(Product.tenant_id == tenant.id)
    if q:
        like = f"%{q.lower()}%"
        base = base.where(
            func.lower(Product.name_uz).like(like)
            | func.lower(Product.name_ru).like(like)
            | func.lower(Product.sku).like(like)
        )
    rows = (await db.execute(
        base.order_by(Product.created_at.desc()).offset(offset).limit(min(limit, 200))
    )).scalars().all()
    total = (await db.execute(
        select(func.count(Product.id)).where(Product.tenant_id == tenant.id)
    )).scalar_one()
    return {"items": [_product_dict(p) for p in rows], "total": total}


@router.get("/products/{pid}")
async def get_product(
    pid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    p = (await db.execute(
        select(Product).where(Product.id == pid, Product.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "product_not_found")
    return _product_dict(p)


@router.post("/products", status_code=status.HTTP_201_CREATED)
async def create_product(
    body: ProductIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    # If a catalog_model_id is provided, hydrate brand/category from it for free.
    data = body.model_dump(exclude_unset=True)
    if body.catalog_model_id:
        await _hydrate_from_catalog(db, body.catalog_model_id, data)
    product = Product(tenant_id=tenant.id, **data)
    db.add(product)
    await db.commit()
    await db.refresh(product)
    return _product_dict(product)


async def _hydrate_from_catalog(db: AsyncSession, model_id: UUID, data: dict) -> None:
    """Fill in category/brand/name from the catalog entry when picked."""
    m = (await db.execute(
        select(CatalogModel).where(CatalogModel.id == model_id)
    )).scalar_one_or_none()
    if not m:
        return
    brand = await m.awaitable_attrs.brand
    category = await brand.awaitable_attrs.category
    data.setdefault("brand", brand.name)
    data.setdefault("category", category.slug)
    data.setdefault("name_uz", m.name)
    data.setdefault("name_ru", m.name)


@router.patch("/products/{pid}")
async def update_product(
    pid: UUID,
    body: ProductPatch,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    p = (await db.execute(
        select(Product).where(Product.id == pid, Product.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "product_not_found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    await db.commit()
    await db.refresh(p)
    return _product_dict(p)


@router.post("/upload-image")
async def tenant_upload_image(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    file: Annotated[UploadFile, File()],
) -> dict:
    """Any tenant member — store a product photo on archive.org, return its URL."""
    from app.core.limits import MAX_UPLOAD_BYTES, read_capped
    from app.services.media import upload_image as _store_image
    data = await read_capped(file, MAX_UPLOAD_BYTES)  # (#88) cap before buffering
    url = await _store_image(data, file.content_type)
    return {"url": url}


@router.post("/upload-kyc")
async def tenant_upload_kyc(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    file: Annotated[UploadFile, File()],
) -> dict:
    """Any tenant member — store a KYC photo (passport / national-ID / employment
    / guarantor) PRIVATELY and return its opaque key (#113).

    Unlike /upload-image (public archive.org, fine for product photos), KYC bytes
    never become world-readable — they go to a private KycBlob (Postgres or a
    private bucket) served only via the tenant-bound /kyc-media proxy. The image
    is sanitized (EXIF/GPS stripped + sniffed) on the way in (#114). Persist the
    returned ``key`` in the customer/guarantor photo list."""
    tenant, _ = ctx
    from app.core.limits import MAX_UPLOAD_BYTES, read_capped
    from app.services.media import store_kyc_image
    data = await read_capped(file, MAX_UPLOAD_BYTES)  # (#88) cap before buffering
    key = await store_kyc_image(db, data, file.content_type, tenant_id=tenant.id)
    await db.commit()
    return {"key": key}


@router.delete("/products/{pid}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(
    pid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    p = (await db.execute(
        select(Product).where(Product.id == pid, Product.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "product_not_found")
    await db.delete(p)
    await db.commit()


# ── installments ───────────────────────────────────────────────────────────

class InstallmentItemIn(BaseModel):
    product_id:            UUID | None = None
    catalog_model_id:      UUID | None = None
    product_name_snapshot: str = Field(min_length=1, max_length=160)
    variant_label:         str | None = Field(default=None, max_length=120)
    serial_number:         str | None = None
    qty:                   int = Field(default=1, gt=0)        # DB CHECK qty > 0
    unit_price:            Decimal = Field(ge=0)                # DB CHECK unit_price >= 0


class InstallmentIn(BaseModel):
    customer_id:   UUID
    # Upper bound matches TenantSettings.default_max_months (le=120) and the
    # reschedule ceiling — a tenant configured for >60 months must not 422 here.
    months:        int = Field(ge=1, le=120)
    down_payment:  Decimal = Field(default=Decimal("0"), ge=0)  # zero valid; negative trips amounts_nonneg
    interest_rate: Decimal | None = None
    # Financing model. When omitted, the tenant's default_calc_formula /
    # default_markup_pct (TenantSettings) apply.
    calc_formula:  Literal["none", "markup", "annuity", "differentiated"] | None = None
    markup_pct:    Decimal | None = Field(default=None, ge=0, le=200)
    start_date:    date | None = None
    items:         list[InstallmentItemIn] = Field(min_length=1)
    # Round 22 — guarantors (kafil) attached to this installment, in order.
    guarantor_ids: list[UUID] = Field(default_factory=list)
    notes:         str | None = None


class InstallmentPatch(BaseModel):
    status:        InstallmentStatus | None = None
    next_due_date: date | None = None
    notes:         str | None = None


def _installment_dict(ins: Installment, customer_name: str | None = None,
                      customer_phone: str | None = None) -> dict:
    return {
        "id":              str(ins.id),
        "reference":       ins.reference,
        "contract_number": ins.contract_number,
        "customer_id":     str(ins.customer_id),
        "customer_name":   customer_name,
        "customer_phone":  customer_phone,
        "status":          ins.status.value,
        "total_amount":    int(ins.total_amount or 0),
        "down_payment":    int(ins.down_payment or 0),
        "principal":       int(ins.principal or 0),
        # Financing cost = total repayable minus the financed cash amount.
        "markup_amount":   int((ins.principal or 0) - ((ins.total_amount or 0) - (ins.down_payment or 0))),
        "calc_formula":    ins.calc_formula,
        "markup_pct":      float(ins.markup_pct) if ins.markup_pct is not None else None,
        "interest_rate":   float(ins.interest_rate) if ins.interest_rate is not None else None,
        "months":          ins.months,
        "monthly_amount":  int(ins.monthly_amount or 0),
        "paid_count":      ins.paid_count,
        "paid_amount":     int(ins.paid_amount or 0),
        "start_date":      ins.start_date.isoformat() if ins.start_date else None,
        "next_due_date":   ins.next_due_date.isoformat() if ins.next_due_date else None,
        "created_at":      ins.created_at.isoformat(),
    }


async def _next_contract_number(db: AsyncSession, tenant: Tenant) -> str:
    """Generate ``MDD-{year}-{6digits}`` — the next sequence for this tenant/year.

    Uses ``MAX(sequence) + 1`` parsed from existing numbers rather than a row
    COUNT: a COUNT reuses a number after any contract is deleted, which would
    collide with the historical contract. Combined with the unique index on
    ``(tenant_id, contract_number)`` and a retry at the insert site, this is
    safe under concurrency too (the loser re-reads MAX and gets the next value).
    """
    year = datetime.now(UTC).year
    prefix = f"MDD-{year}-"
    last = (await db.execute(
        select(func.coalesce(
            func.max(cast(func.split_part(Installment.contract_number, "-", 3), Integer)), 0,
        )).where(
            Installment.tenant_id == tenant.id,
            Installment.contract_number.like(f"{prefix}%"),
        )
    )).scalar_one()
    return f"{prefix}{int(last) + 1:06d}"


@router.get("/installments")
async def list_installments(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,
    q: str | None = None,
    limit: LimitQ = 50, offset: OffsetQ = 0,
) -> dict:
    tenant, _ = ctx
    stmt = select(Installment).where(Installment.tenant_id == tenant.id).order_by(Installment.created_at.desc())
    if status_filter:
        try:
            stmt = stmt.where(Installment.status == InstallmentStatus(status_filter))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_status") from None
    if q and q.strip():
        like = f"%{q.strip()}%"
        # Match by contract/reference, or by the customer's name/phone.
        cust_sub = select(Customer.id).where(
            Customer.tenant_id == tenant.id,
            or_(Customer.full_name.ilike(like), Customer.phone.ilike(like)),
        )
        stmt = stmt.where(or_(
            Installment.contract_number.ilike(like),
            Installment.reference.ilike(like),
            Installment.customer_id.in_(cust_sub),
        ))
    rows = (await db.execute(stmt.offset(offset).limit(min(limit, 200)))).scalars().all()
    # (#139) Count the FILTERED query so the total matches what's shown (was a
    # tenant-wide count that ignored status_filter/q).
    total = (await db.execute(
        select(func.count()).select_from(stmt.order_by(None).subquery())
    )).scalar_one()
    names: dict = {}
    phones: dict = {}
    cust_ids = {i.customer_id for i in rows if i.customer_id}
    if cust_ids:
        for c in (await db.execute(select(Customer).where(Customer.id.in_(cust_ids)))).scalars():
            names[c.id] = c.full_name
            phones[c.id] = c.phone
    return {
        "items": [_installment_dict(i, names.get(i.customer_id), phones.get(i.customer_id)) for i in rows],
        "total": total,
    }


@router.post("/installments/{iid}/remind")
async def remind_installment(
    iid: str,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Manually send the appropriate payment reminder to a single customer now.

    Reuses the same templates + placeholders as the automated reminder cron;
    only sends over Telegram if the customer is linked. Returns the phone so
    the UI can offer a `tel:` call fallback when no Telegram send happened.
    """
    from app.models import TenantSettings
    from app.services.notifications import notify_user, render
    from app.services.scheduler import default_reminder_templates

    tenant, _ = ctx
    try:
        iid_u = UUID(iid)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_id") from None
    ins = (await db.execute(
        select(Installment).where(Installment.id == iid_u, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    customer = (await db.execute(
        select(Customer).where(Customer.id == ins.customer_id)
    )).scalar_one_or_none()
    if customer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")

    today = date.today()
    offset = (ins.next_due_date - today).days if ins.next_due_date else 0
    tpl_key = "before_due" if offset > 0 else "due_today" if offset == 0 else "overdue"

    s = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == tenant.id)
    )).scalar_one_or_none()
    templates = (s.reminder_templates if s else {}) or {}
    remaining = (ins.principal or Decimal("0")) - (ins.paid_amount or Decimal("0"))
    ctxv = {
        "customer_name": customer.full_name or "",
        "amount": str(ins.monthly_amount or 0),
        "due_date": ins.next_due_date.isoformat() if ins.next_due_date else "",
        "contract_number": ins.contract_number or "",
        "remaining": str(remaining),
        "days_overdue": str(max(0, -offset)),
    }
    tpl = templates.get(tpl_key) or default_reminder_templates().get(tpl_key, "")
    body = render(tpl, **ctxv)

    sent = False
    if customer.telegram_id:
        recipient = (await db.execute(
            select(User).where(User.telegram_id == customer.telegram_id)
        )).scalar_one_or_none()
        if recipient is not None:
            sent = await notify_user(
                db,
                user_id=recipient.id,
                tenant_id=tenant.id,
                kind=f"reminder.manual.{tpl_key}",
                title="To'lov eslatmasi",
                installment_id=ins.id,
                body=body,
            )
    return {"sent": sent, "channel": "telegram" if sent else None, "phone": customer.phone}


@router.get("/installments/{iid}")
async def get_installment(
    iid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    ins = (await db.execute(
        select(Installment).where(Installment.id == iid, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    items = await ins.awaitable_attrs.items
    payments = await ins.awaitable_attrs.payments
    g_rows = (await db.execute(
        select(InstallmentGuarantor, Guarantor)
        .join(Guarantor, Guarantor.id == InstallmentGuarantor.guarantor_id)
        .where(InstallmentGuarantor.installment_id == ins.id)
        .order_by(InstallmentGuarantor.sequence)
    )).all()
    return {
        **_installment_dict(ins),
        "guarantors": [
            {
                "id": str(g.id),
                "sequence": link.sequence,
                "full_name": g.full_name,
                "phone": g.phone,
                "relationship": g.relationship_label,
            } for link, g in g_rows
        ],
        "items": [
            {
                "id": str(i.id),
                "product_id": str(i.product_id) if i.product_id else None,
                "catalog_model_id": str(i.catalog_model_id) if i.catalog_model_id else None,
                "product_name_snapshot": i.product_name_snapshot,
                "variant_label": i.variant_label,
                "serial_number": i.serial_number,
                "qty": i.qty,
                "unit_price": int(i.unit_price or 0),
                "line_total": int(i.line_total or 0),
            } for i in items
        ],
        "payments": [
            {
                "id": str(p.id),
                "amount": int(p.amount or 0),
                "method": p.method.value,
                "status": p.status.value,
                "paid_at": p.paid_at.isoformat() if p.paid_at else None,
            } for p in payments
        ],
    }


@router.post("/installments", status_code=status.HTTP_201_CREATED)
async def create_installment(
    body: InstallmentIn,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    # Sanity: customer belongs to this tenant and is approved.
    customer = (await db.execute(
        select(Customer).where(Customer.id == body.customer_id, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if customer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")
    if customer.status == CustomerStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "customer_pending_approval")
    if customer.status == CustomerStatus.blocked:
        raise HTTPException(status.HTTP_409_CONFLICT, "customer_blocked")
    # A new contract can't be issued until the customer has joined via Telegram
    # (no telegram_id ⇒ we can't deliver reminders). The UI offers a resend-link
    # action. NOTE: only NEW contracts are gated — editing/replacing an existing
    # contract is not, so pre-join contracts stay editable.
    if customer.telegram_id is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "customer_not_joined")

    # Plan limit: a new contract counts toward the active-contract quota. A hard
    # limit blocks; a soft limit with overage is allowed and flagged so the UI
    # can warn that it will be billed as overage.
    from app.services import billing, plan_limits
    # (#110) Serialize the count→check→insert against concurrent creates for the
    # SAME tenant with a transaction-scoped advisory lock. Without it, two
    # simultaneous requests both read active_now = N-1, both pass the check, and
    # both insert → the tenant blows past a hard plan cap. The lock is held until
    # this request's transaction commits (the row is inserted below in the same
    # unit of work), so a competing request blocks until it can see our insert.
    await db.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:k))"),
        {"k": f"contract_limit:{tenant.id}"},
    )
    active_now = await billing.active_installment_count(db, tenant.id)
    decision = await plan_limits.check_limit(db, tenant, "contract", active_now, 1)
    if not decision.allowed:
        raise HTTPException(
            status.HTTP_402_PAYMENT_REQUIRED,
            detail={"error": "plan_limit_reached", "limit_key": "contract", "message": decision.message},
        )
    overage_note = None
    if decision.over:
        overage_note = {
            "message": decision.message,
            "extra_message": (
                f"Bu shartnoma tarif limitidan tashqari hisoblanadi. "
                f"Qo'shimcha narx: {decision.overage_price} so'm / oy."
            ),
            "overage_price": decision.overage_price,
        }

    total = sum((it.unit_price * it.qty for it in body.items), Decimal("0"))

    # Apply the financing model (markup / interest). When the request doesn't
    # specify, fall back to the tenant's configured defaults. Without this the
    # shop's margin was silently dropped (every contract interest-free — C1).
    from app.models import TenantSettings as _TS
    from app.services import calc as _calc
    _ts = (await db.execute(
        select(_TS).where(_TS.tenant_id == tenant.id)
    )).scalar_one_or_none()
    calc_formula = body.calc_formula or (_ts.default_calc_formula if _ts else None) or "none"
    markup_pct = (
        body.markup_pct if body.markup_pct is not None
        else (_ts.default_markup_pct if _ts else None)
    )
    try:
        sched = _calc.compute_schedule(
            goods_total=total, down_payment=body.down_payment, months=body.months,
            formula=calc_formula, markup_pct=markup_pct, interest_rate=body.interest_rate,
        )
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e)) from e
    start = body.start_date or date.today()

    ins = Installment(
        tenant_id=tenant.id, customer_id=customer.id, sold_by_user_id=user.id,
        status=InstallmentStatus.active,
        total_amount=sched.total_amount, down_payment=body.down_payment,
        principal=sched.principal, monthly_amount=sched.monthly_amount,
        months=body.months, interest_rate=body.interest_rate,
        calc_formula=sched.formula, markup_pct=markup_pct,
        start_date=start,
        next_due_date=date(start.year + ((start.month) // 12), ((start.month) % 12) + 1, min(start.day, 28)),
        paid_count=0, paid_amount=Decimal("0"), notes=body.notes,
    )
    db.add(ins)
    # Allocate the contract number with a SAVEPOINT retry: if a concurrent sale
    # grabbed the same number, the unique index rejects the flush, the savepoint
    # rolls back (the outer tx survives), and we re-read MAX for the next value.
    for attempt in range(5):
        ins.contract_number = await _next_contract_number(db, tenant)
        try:
            async with db.begin_nested():
                await db.flush()
            break
        except IntegrityError:
            if attempt == 4:
                raise HTTPException(status.HTTP_409_CONFLICT, "contract_number_conflict") from None

    from app.services import inventory

    for it in body.items:
        db.add(InstallmentItem(
            installment_id=ins.id,
            product_id=it.product_id,
            catalog_model_id=it.catalog_model_id,
            product_name_snapshot=it.product_name_snapshot,
            variant_label=it.variant_label,
            serial_number=it.serial_number,
            qty=it.qty, unit_price=it.unit_price,
            line_total=it.unit_price * it.qty,
        ))
        # Auto stock-out for tracked products (negative qty = sale).
        if it.product_id is not None:
            await inventory.record_movement(
                db, tenant_id=tenant.id, product_id=it.product_id,
                qty=-it.qty, kind=StockMovementKind.sale,
                by_user_id=user.id, related_installment_id=ins.id,
            )

    # Attach guarantors (validated to belong to this tenant), preserving order.
    if body.guarantor_ids:
        valid_ids = set((await db.execute(
            select(Guarantor.id).where(
                Guarantor.tenant_id == tenant.id,
                Guarantor.id.in_(body.guarantor_ids),
            )
        )).scalars().all())
        for seq, gid in enumerate(body.guarantor_ids, start=1):
            if gid not in valid_ids:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "guarantor_not_found")
            db.add(InstallmentGuarantor(
                installment_id=ins.id, guarantor_id=gid, sequence=seq,
            ))
    await db.commit()
    await db.refresh(ins)
    result = _installment_dict(ins)
    if overage_note:
        result["overage"] = overage_note
    return result


@router.patch("/installments/{iid}")
async def update_installment(
    iid: UUID,
    body: InstallmentPatch,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    ins = (await db.execute(
        select(Installment).where(Installment.id == iid, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(ins, k, v)
    await db.commit()
    await db.refresh(ins)
    return _installment_dict(ins)


class CancelIn(BaseModel):
    reason: str = Field(default="", max_length=500)


@router.post("/installments/{iid}/cancel")
async def cancel_installment(
    iid: UUID,
    body: CancelIn,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Cancel an active/overdue contract with a reason (kept in notes + audit).
    Unlike delete, this preserves the record."""
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    ins = (await db.execute(
        select(Installment).where(Installment.id == iid, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    if ins.status == InstallmentStatus.completed:
        raise HTTPException(status.HTTP_409_CONFLICT, "already_completed")
    if ins.status == InstallmentStatus.cancelled:
        raise HTTPException(status.HTTP_409_CONFLICT, "already_cancelled")
    ins.status = InstallmentStatus.cancelled
    ins.closed_at = datetime.now(UTC)
    reason = (body.reason or "").strip()
    if reason:
        stamp = f"[bekor qilindi] {reason}"
        ins.notes = f"{ins.notes}\n{stamp}" if ins.notes else stamp
    from app.services import audit
    await audit.record(
        db, action="installment.cancel", tenant_id=tenant.id, actor_user_id=user.id,
        entity_type="installment", entity_id=str(ins.id), after={"reason": reason},
    )
    await db.commit()
    await db.refresh(ins)
    return _installment_dict(ins)


class RescheduleIn(BaseModel):
    add_months:    int = Field(default=0, ge=0, le=60)
    next_due_date: date | None = None


@router.post("/installments/{iid}/reschedule")
async def reschedule_installment(
    iid: UUID,
    body: RescheduleIn,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Restructure an open contract: extend the term and/or push the next due
    date. Monthly is re-derived from the remaining balance over remaining months."""
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    ins = (await db.execute(
        select(Installment).where(Installment.id == iid, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    if ins.status in (InstallmentStatus.completed, InstallmentStatus.cancelled):
        raise HTTPException(status.HTTP_409_CONFLICT, "not_open")
    # (#119) Delegate to the service so monthly/principal are re-derived AND the
    # paid progress is re-anchored — recomputing schedule state from paid_amount
    # without this corrupted paid_count on the next payment.
    from app.services.installments import reschedule
    reschedule(
        ins,
        add_months=body.add_months,
        next_due_date=body.next_due_date,
        now=datetime.now(UTC),
    )
    from app.services import audit
    await audit.record(
        db, action="installment.reschedule", tenant_id=tenant.id, actor_user_id=user.id,
        entity_type="installment", entity_id=str(ins.id),
        after={"add_months": body.add_months, "months": ins.months,
               "next_due_date": ins.next_due_date.isoformat() if ins.next_due_date else None},
    )
    await db.commit()
    await db.refresh(ins)
    return _installment_dict(ins)


@router.put("/installments/{iid}")
async def replace_installment(
    iid: UUID,
    body: InstallmentIn,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Full edit of a not-yet-paid installment (fix a wrong price/term without
    delete+recreate). Allowed only while no payment has been recorded."""
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    ins = (await db.execute(
        select(Installment).where(Installment.id == iid, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    if (ins.paid_count or 0) > 0 or (ins.paid_amount or 0) > 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "has_payments")
    if ins.status in (InstallmentStatus.completed, InstallmentStatus.cancelled):
        raise HTTPException(status.HTTP_409_CONFLICT, "not_editable")

    customer = (await db.execute(
        select(Customer).where(Customer.id == body.customer_id, Customer.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if customer is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "customer_not_found")

    total = sum((it.unit_price * it.qty for it in body.items), Decimal("0"))

    from app.models import TenantSettings as _TS
    from app.services import calc as _calc
    _ts = (await db.execute(
        select(_TS).where(_TS.tenant_id == tenant.id)
    )).scalar_one_or_none()
    calc_formula = body.calc_formula or (_ts.default_calc_formula if _ts else None) or "none"
    markup_pct = (
        body.markup_pct if body.markup_pct is not None
        else (_ts.default_markup_pct if _ts else None)
    )
    try:
        sched = _calc.compute_schedule(
            goods_total=total, down_payment=body.down_payment, months=body.months,
            formula=calc_formula, markup_pct=markup_pct, interest_rate=body.interest_rate,
        )
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e)) from e
    start = body.start_date or ins.start_date or date.today()

    ins.customer_id = customer.id
    ins.total_amount = sched.total_amount
    ins.down_payment = body.down_payment
    ins.principal = sched.principal
    ins.months = body.months
    ins.monthly_amount = sched.monthly_amount
    ins.interest_rate = body.interest_rate
    ins.calc_formula = sched.formula
    ins.markup_pct = markup_pct
    ins.start_date = start
    ins.next_due_date = date(start.year + ((start.month) // 12), ((start.month) % 12) + 1, min(start.day, 28))
    ins.notes = body.notes

    # Replace items + guarantors (products are catalog/free-text now → no stock).
    await db.execute(sa_delete(InstallmentItem).where(InstallmentItem.installment_id == ins.id))
    await db.execute(sa_delete(InstallmentGuarantor).where(InstallmentGuarantor.installment_id == ins.id))
    for it in body.items:
        db.add(InstallmentItem(
            installment_id=ins.id, product_id=it.product_id, catalog_model_id=it.catalog_model_id,
            product_name_snapshot=it.product_name_snapshot, variant_label=it.variant_label,
            serial_number=it.serial_number, qty=it.qty, unit_price=it.unit_price,
            line_total=it.unit_price * it.qty,
        ))
    if body.guarantor_ids:
        valid_ids = set((await db.execute(
            select(Guarantor.id).where(
                Guarantor.tenant_id == tenant.id, Guarantor.id.in_(body.guarantor_ids),
            )
        )).scalars().all())
        for seq, gid in enumerate(body.guarantor_ids, start=1):
            if gid in valid_ids:
                db.add(InstallmentGuarantor(installment_id=ins.id, guarantor_id=gid, sequence=seq))

    from app.services import audit
    await audit.record(
        db, action="installment.edit", tenant_id=tenant.id, actor_user_id=user.id,
        entity_type="installment", entity_id=str(ins.id), after={"principal": int(sched.principal)},
    )
    await db.commit()
    await db.refresh(ins)
    return _installment_dict(ins)


@router.delete("/installments/{iid}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_installment(
    iid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    tenant, membership = ctx
    _require_owner(membership)  # destructive — owners only
    ins = (await db.execute(
        select(Installment).where(Installment.id == iid, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")
    # Financial records are immutable history: only an unissued DRAFT may be
    # hard-deleted. Active/overdue contracts must be cancelled; completed and
    # cancelled contracts (with their payment ledger) are retained for audit.
    if ins.status != InstallmentStatus.draft:
        raise HTTPException(status.HTTP_409_CONFLICT, "only_draft_installment_can_be_deleted")
    await db.delete(ins)
    await db.commit()


# ── payments ───────────────────────────────────────────────────────────────

class PaymentIn(BaseModel):
    installment_id:    UUID
    amount:            Decimal = Field(gt=0, le=Decimal("1000000000000"))  # >0; sane UZS upper cap
    method:            PaymentMethod
    receipt_image_url: str | None = None
    notes:             str | None = None
    # When an owner/manager records a payment directly they can mark it approved
    # in one step (staff submissions stay pending for owner review).
    mark_approved:     bool = False


def _payment_dict(p: Payment, customer_name: str | None = None) -> dict:
    return {
        "id":                str(p.id),
        "installment_id":    str(p.installment_id),
        "customer_id":       str(p.customer_id),
        "customer_name":     customer_name,
        "amount":            int(p.amount or 0),
        "method":            p.method.value,
        "status":            p.status.value,
        "receipt_image_url": p.receipt_image_url,
        "paid_at":           p.paid_at.isoformat() if p.paid_at else None,
        "created_at":        p.created_at.isoformat(),
    }


@router.get("/payments")
async def list_payments(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    status_filter: str | None = None,
    limit: LimitQ = 50, offset: OffsetQ = 0,
) -> dict:
    tenant, _ = ctx
    q = select(Payment).where(Payment.tenant_id == tenant.id).order_by(Payment.created_at.desc())
    if status_filter:
        try:
            q = q.where(Payment.status == PaymentStatus(status_filter))
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_status") from None
    rows = (await db.execute(q.offset(offset).limit(min(limit, 200)))).scalars().all()
    # (#139) Count the FILTERED query so the total matches the status filter.
    total = (await db.execute(
        select(func.count()).select_from(q.order_by(None).subquery())
    )).scalar_one()
    # Resolve customer names so the UI shows who paid, not a UUID.
    names: dict = {}
    cust_ids = {p.customer_id for p in rows if p.customer_id}
    if cust_ids:
        for c in (await db.execute(select(Customer).where(Customer.id.in_(cust_ids)))).scalars():
            names[c.id] = c.full_name
    return {"items": [_payment_dict(p, names.get(p.customer_id)) for p in rows], "total": total}


@router.get("/staff-today")
async def staff_today(
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """A salesperson's shift snapshot: what *they* collected today, the shop's
    pending-approval queue, and customers added today."""
    tenant, _ = ctx
    day_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    received = (await db.execute(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.tenant_id == tenant.id,
            Payment.submitted_by_user_id == user.id,
            Payment.created_at >= day_start,
        )
    )).scalar_one()
    pending = (await db.execute(
        select(func.count(Payment.id)).where(
            Payment.tenant_id == tenant.id, Payment.status == PaymentStatus.pending,
        )
    )).scalar_one()
    new_customers = (await db.execute(
        select(func.count(Customer.id)).where(
            Customer.tenant_id == tenant.id, Customer.created_at >= day_start,
        )
    )).scalar_one()
    return {
        "received_today": int(received or 0),
        "pending_count": int(pending or 0),
        "new_customers_today": int(new_customers or 0),
    }


@router.post("/payments", status_code=status.HTTP_201_CREATED)
async def create_payment(
    body: PaymentIn,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    ins = (await db.execute(
        select(Installment).where(Installment.id == body.installment_id, Installment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if ins is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "installment_not_found")

    # Owners/managers can record-and-approve in one step; everyone else (sales)
    # submits a pending payment the owner reviews.
    approve = body.mark_approved and membership.role in (TenantRole.owner, TenantRole.manager)
    now = datetime.now(UTC)
    payment = Payment(
        tenant_id=tenant.id, installment_id=ins.id, customer_id=ins.customer_id,
        amount=body.amount, method=body.method,
        status=PaymentStatus.approved if approve else PaymentStatus.pending,
        receipt_image_url=body.receipt_image_url, notes=body.notes,
        submitted_by_user_id=user.id, paid_at=now,
        approved_by_user_id=user.id if approve else None,
        approved_at=now if approve else None,
    )
    db.add(payment)

    if approve:
        from app.services.installments import apply_payment
        # (#86) Lock the installment row before applying — exactly like
        # approve_payment — so two concurrent record-and-approve calls on the
        # same installment can't interleave on paid_amount and lose an update.
        ins = (await db.execute(
            select(Installment).where(Installment.id == ins.id).with_for_update()
        )).scalar_one()
        apply_payment(ins, payment.amount or Decimal("0"), now=now)
        from app.services import audit
        await audit.record(
            db, action="payment.record_approved", tenant_id=tenant.id,
            actor_user_id=user.id, entity_type="payment", entity_id=str(ins.id),
            after={"amount": int(payment.amount or 0), "installment_id": str(ins.id)},
        )

    await db.commit()
    await db.refresh(payment)
    return _payment_dict(payment)


@router.post("/payments/{payment_id}/approve")
async def approve_payment(
    payment_id: UUID,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    payment = (await db.execute(
        select(Payment).where(Payment.id == payment_id, Payment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if payment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "payment_not_found")
    if payment.status != PaymentStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "not_pending")
    now = datetime.now(UTC)
    payment.status = PaymentStatus.approved
    payment.approved_by_user_id = user.id
    payment.approved_at = now
    if payment.paid_at is None:
        payment.paid_at = now

    ins = (await db.execute(
        select(Installment).where(Installment.id == payment.installment_id).with_for_update()
    )).scalar_one()
    from app.services.installments import apply_payment
    apply_payment(ins, payment.amount or Decimal("0"), now=now)

    from app.services import audit
    await audit.record(
        db, action="payment.approve", tenant_id=tenant.id,
        actor_user_id=user.id, entity_type="payment", entity_id=str(payment.id),
        after={"amount": int(payment.amount or 0), "installment_id": str(ins.id)},
    )
    await db.commit()
    await db.refresh(payment)
    return _payment_dict(payment)


@router.post("/payments/{payment_id}/reject")
async def reject_payment(
    payment_id: UUID,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    payment = (await db.execute(
        select(Payment).where(Payment.id == payment_id, Payment.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if payment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "payment_not_found")
    if payment.status != PaymentStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "not_pending")
    payment.status = PaymentStatus.rejected
    payment.approved_by_user_id = user.id   # records the actor regardless of outcome
    payment.approved_at = datetime.now(UTC)
    from app.services import audit
    await audit.record(
        db, action="payment.reject", tenant_id=tenant.id,
        actor_user_id=user.id, entity_type="payment", entity_id=str(payment.id),
    )
    await db.commit()
    await db.refresh(payment)
    return _payment_dict(payment)


# ── billing (Round 27) ───────────────────────────────────────────────────────

class PlanChangeRequest(BaseModel):
    # Free-form (R36); the handler validates it against an active plan row.
    plan_code: str = Field(min_length=1, max_length=32)


def _invoice_dict(inv: Invoice) -> dict:
    return {
        "id": str(inv.id),
        "plan_code": inv.plan_code,
        "period_start": inv.period_start.isoformat(),
        "period_end": inv.period_end.isoformat(),
        "active_installments_count": inv.active_installments_count,
        "unit_price": str(inv.unit_price) if inv.unit_price is not None else None,
        "amount": str(inv.amount),
        "status": inv.status.value,
        "line_items": inv.line_items,
        "issued_at": inv.issued_at.isoformat() if inv.issued_at else None,
        "due_at": inv.due_at.isoformat() if inv.due_at else None,
        "paid_at": inv.paid_at.isoformat() if inv.paid_at else None,
        "payment_method": inv.payment_method,
    }


@router.get("/billing")
async def tenant_billing(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Current plan, live usage, projected charge, and any upsell nudge."""
    from app.models import Invoice
    from app.services import billing
    from app.services.plan_limits import effective_config

    tenant, _ = ctx
    active_count = await billing.active_installment_count(db, tenant.id)
    cfg = await effective_config(db, tenant)

    projected = await billing.projected_monthly(db, tenant)

    last_invoice = (await db.execute(
        select(Invoice).where(Invoice.tenant_id == tenant.id)
        .order_by(Invoice.issued_at.desc()).limit(1)
    )).scalar_one_or_none()

    return {
        "plan_code": tenant.plan_code,
        "status": tenant.status.value,
        "trial_ends_at": tenant.trial_ends_at.isoformat() if tenant.trial_ends_at else None,
        "active_installments": active_count,
        "limits": cfg.limits,
        "overage": cfg.overage,
        "base_price": cfg.price_monthly,
        "projected": projected,
        "suggestion": await billing.suggest_upgrade(db, tenant),
        "last_invoice": _invoice_dict(last_invoice) if last_invoice else None,
    }


@router.get("/invoices")
async def tenant_invoices(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: LimitQ = 50,
    offset: OffsetQ = 0,
) -> list[dict]:
    """Invoice history, newest first (#78: bounded)."""
    from app.models import Invoice

    tenant, _ = ctx
    rows = (await db.execute(
        select(Invoice).where(Invoice.tenant_id == tenant.id)
        .order_by(Invoice.issued_at.desc())
        .offset(offset).limit(limit)
    )).scalars().all()
    return [_invoice_dict(i) for i in rows]


@router.post("/plan-change")
async def tenant_plan_change(
    body: PlanChangeRequest,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Switch the tenant's plan (owner only). A trial tenant becomes active."""
    from app.models import Plan
    from app.services import audit

    tenant, membership = ctx
    _require_owner(membership)

    new_code = body.plan_code
    target = (await db.execute(
        select(Plan).where(Plan.code == new_code, Plan.is_active.is_(True))
    )).scalar_one_or_none()
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "plan_not_found")
    # Contact-sales plans (e.g. Enterprise) can never be self-selected.
    if target.is_contact_sales:
        raise HTTPException(status_code=403, detail={"error": "contact_sales"})

    # A paid plan is charged from the prepaid balance. If there isn't enough,
    # the owner must top up first (402 → the UI shows balance + shortfall).
    price = int(target.price_monthly or 0)
    if price > 0:
        balance = int(tenant.balance or 0)
        if balance < price:
            raise HTTPException(
                status.HTTP_402_PAYMENT_REQUIRED,
                detail={"error": "insufficient_balance", "required": price,
                        "balance": balance, "shortfall": price - balance},
            )

    prev = tenant.plan_code
    tenant.plan_code = new_code
    # Choosing a paid plan clears the trial/suspension lifecycle.
    if tenant.status in (TenantStatus.demo, TenantStatus.suspended):
        tenant.status = TenantStatus.active
        tenant.trial_ends_at = None
        tenant.suspended_at = None

    if price > 0:
        from app.models import TenantBalanceTxn
        tenant.balance = (tenant.balance or Decimal(0)) - price
        db.add(TenantBalanceTxn(
            tenant_id=tenant.id, amount=-price, kind="plan_charge",
            note=f"{new_code} · 1 oy", balance_after=tenant.balance,
            created_by_user_id=membership.user_id,
        ))

    await audit.record(
        db, action="tenant.plan_change", tenant_id=tenant.id,
        actor_user_id=membership.user_id, entity_type="tenant",
        entity_id=str(tenant.id), after={"from": prev, "to": new_code, "charged": price},
    )
    await db.commit()
    await db.refresh(tenant)
    return {"plan_code": tenant.plan_code, "status": tenant.status.value, "balance": int(tenant.balance)}


# ── balance top-up / online subscription checkout (Round 37) ─────────────────

@router.get("/billing/topup-info")
async def tenant_topup_info(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Everything the tenant needs to top up: balance, payment policy, the
    platform's receiving cards, and which online providers are live."""
    from app.services import subscription_checkout as sc

    tenant, _ = ctx
    return {
        "balance": int(tenant.balance or 0),
        "terms": await sc.get_payment_terms(db),
        "cards": await sc.get_billing_cards(db),
        "providers": await sc.providers_enabled(db),
    }


@router.get("/billing/topups")
async def tenant_topups(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[dict]:
    """This tenant's top-up requests, newest first."""
    from app.models import TenantTopup

    tenant, _ = ctx
    rows = (await db.execute(
        select(TenantTopup).where(TenantTopup.tenant_id == tenant.id)
        .order_by(TenantTopup.created_at.desc()).limit(50)
    )).scalars().all()
    return [{
        "id": str(r.id), "amount": int(r.amount), "method": r.method, "status": r.status,
        "dest_card_label": r.dest_card_label,
        "created_at": r.created_at.isoformat(),
    } for r in rows]


@router.post("/billing/topup", status_code=status.HTTP_201_CREATED)
async def tenant_create_topup(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    amount: Annotated[int, Form()],
    method: Annotated[Literal["card", "payme", "click"], Form()],
    card_id: Annotated[str | None, Form()] = None,
    receipt: Annotated[UploadFile | None, File()] = None,
) -> dict:
    """Create a pending balance top-up.

    * ``card``  — a manual transfer; a receipt photo is required and a platform
      admin approves it later (credits the balance).
    * ``payme`` / ``click`` — returns a hosted-checkout ``checkout_url`` (or 400
      ``provider_not_configured`` until the operator plugs in credentials). The
      balance is credited by the provider webhook on success.
    """
    from app.models import TenantTopup
    from app.services import subscription_checkout as sc
    from app.services.media import store_receipt

    tenant, membership = ctx
    _require_owner(membership)
    if amount <= 0 or amount > 100_000_000:   # (#200) sane single-top-up cap (~$8k)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_amount")

    receipt_url: str | None = None
    dest_card_id: str | None = None
    dest_card_label: str | None = None
    if method == "card":
        if receipt is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "receipt_required")
        # The owner picks WHICH receiving card they transferred to, so the
        # approving admin can match the transaction to a card.
        if not card_id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "card_required")
        cards = await sc.get_billing_cards(db)
        card = next((c for c in cards if str(c.get("id")) == str(card_id)), None)
        if card is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "card_not_found")
        dest_card_id = str(card_id)
        _num = str(card.get("number") or "")
        _last4 = _num[-4:] if len(_num) >= 4 else _num
        # Denormalised snapshot so the record survives later edits to the card list.
        dest_card_label = " · ".join(
            p for p in [card.get("bank"), (f"···{_last4}" if _last4 else None)] if p
        ) or dest_card_id
        from app.core.limits import MAX_UPLOAD_BYTES, read_capped
        content = await read_capped(receipt, MAX_UPLOAD_BYTES)  # (#88)
        # (#115) Bank-transfer receipts hold amounts/names — store privately, not
        # on public archive.org (mirrors the customer cash-receipt path).
        receipt_url = await store_receipt(db, content, receipt.content_type, tenant_id=tenant.id)

    topup = TenantTopup(
        tenant_id=tenant.id, amount=amount, method=method, status="pending",
        receipt_url=receipt_url, dest_card_id=dest_card_id, dest_card_label=dest_card_label,
        created_by_user_id=membership.user_id,
    )
    db.add(topup)
    await db.flush()   # need topup.id for the checkout account param

    checkout_url: str | None = None
    if method in ("payme", "click"):
        checkout_url = await sc.build_checkout_url(
            db, method=method, amount_soum=amount, topup_id=str(topup.id),
        )
        if checkout_url is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "provider_not_configured")

    await db.commit()
    await db.refresh(topup)
    return {"id": str(topup.id), "status": topup.status, "checkout_url": checkout_url}


# ── inventory / stock movements (Round 28) ──────────────────────────────────

class StockAdjustRequest(BaseModel):
    qty: int = Field(description="Signed quantity; sign is derived from kind if positive")
    kind: Literal["in", "out", "return", "writeoff", "inventory"]
    reason: str | None = Field(default=None, max_length=500)


def _movement_dict(mv: StockMovement) -> dict:
    return {
        "id": str(mv.id),
        "product_id": str(mv.product_id),
        "qty": mv.qty,
        "kind": mv.kind.value,
        "reason": mv.reason,
        "by_user_id": str(mv.by_user_id) if mv.by_user_id else None,
        "related_installment_id": (
            str(mv.related_installment_id) if mv.related_installment_id else None
        ),
        "created_at": mv.created_at.isoformat() if mv.created_at else None,
    }


@router.get("/products/{pid}/movements")
async def product_movements(
    pid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[dict]:
    """Stock movement timeline for a product, newest first."""
    tenant, _ = ctx
    product = (await db.execute(
        select(Product).where(Product.id == pid, Product.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "product_not_found")
    rows = (await db.execute(
        select(StockMovement).where(
            StockMovement.product_id == pid, StockMovement.tenant_id == tenant.id,
        ).order_by(StockMovement.created_at.desc()).limit(200)
    )).scalars().all()
    return [_movement_dict(m) for m in rows]


@router.post("/products/{pid}/stock-adjust", status_code=status.HTTP_201_CREATED)
async def adjust_stock(
    pid: UUID,
    body: StockAdjustRequest,
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Manual stock change (owner/manager). ``out``/``writeoff`` go negative."""
    from app.services import inventory

    tenant, membership = ctx
    _require_owner_or_manager(membership)
    product = (await db.execute(
        select(Product).where(Product.id == pid, Product.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "product_not_found")

    kind = StockMovementKind(body.kind)
    magnitude = abs(body.qty)
    if kind in (StockMovementKind.out, StockMovementKind.writeoff):
        signed = -magnitude
    elif kind == StockMovementKind.inventory:
        # Treat qty as the counted on-hand total → store the delta.
        signed = body.qty - (product.stock or 0)
    else:  # in, return
        signed = magnitude

    mv = await inventory.record_movement(
        db, tenant_id=tenant.id, product_id=pid, qty=signed, kind=kind,
        reason=body.reason, by_user_id=user.id,
    )
    await db.commit()
    await db.refresh(mv)
    await db.refresh(product)
    return {"movement": _movement_dict(mv), "stock": product.stock}


@router.get("/inventory/low-stock")
async def low_stock(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[dict]:
    """Products at/below their min_stock_level."""
    from app.services import inventory

    tenant, _ = ctx
    rows = await inventory.low_stock_products(db, tenant.id)
    return [{
        "id": str(p.id),
        "name_uz": p.name_uz,
        "sku": p.sku,
        "stock": p.stock,
        "min_stock_level": p.min_stock_level,
    } for p in rows]


# ── Excel / CSV import (Round 28) ───────────────────────────────────────────

def _parse_upload(filename: str, raw: bytes) -> tuple[list[str], list[dict]]:
    """Parse an uploaded xlsx/csv into ``(headers, rows-as-dicts)``.

    First row is treated as the header. Values are stringified; empty cells
    become ``""``. Raises HTTPException(400) on unsupported / malformed input.
    """
    import csv
    import io

    name = (filename or "").lower()
    if name.endswith(".csv"):
        text = raw.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text))
        table = [row for row in reader]
    elif name.endswith(".xlsx"):
        from openpyxl import load_workbook
        wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
        ws = wb.active
        table = [
            ["" if c is None else str(c) for c in row]
            for row in ws.iter_rows(values_only=True)
        ]
    else:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "unsupported_format")

    table = [r for r in table if any(str(c).strip() for c in r)]
    if not table:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "empty_file")

    headers = [str(h).strip() for h in table[0]]
    rows: list[dict] = []
    for raw_row in table[1:]:
        row = {headers[i]: (str(raw_row[i]).strip() if i < len(raw_row) else "")
               for i in range(len(headers))}
        rows.append(row)
    return headers, rows


def _import_row_error(row: int, e: Exception) -> dict:
    """Compress a row failure into a concise, field-level message the UI can
    render as a clean list (not a multi-line Pydantic dump)."""
    from pydantic import ValidationError
    if isinstance(e, ValidationError):
        fields = [str(err.get("loc", ("field",))[0]) for err in e.errors()]
        msgs = [f"{err.get('loc', ('field',))[0]!s}: {err.get('msg', 'invalid')}"
                for err in e.errors()]
        return {"row": row, "fields": fields, "error": "; ".join(msgs)}
    return {"row": row, "fields": [], "error": str(e)}


@router.post("/import/preview")
async def import_preview(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    file: UploadFile = File(...),
) -> dict:
    """Step 1 of the import wizard — detect columns + sample rows."""
    from app.core.limits import MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, read_capped
    raw = await read_capped(file, MAX_IMPORT_BYTES)  # (#88) cap before reading
    headers, rows = _parse_upload(file.filename or "", raw)
    if len(rows) > MAX_IMPORT_ROWS:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "too_many_rows")
    return {"columns": headers, "sample": rows[:5], "total_rows": len(rows)}


def _apply_mapping(rows: list[dict], mapping: dict[str, str]) -> list[dict]:
    """Re-key each row from source columns to target fields via ``mapping``.

    ``mapping`` is ``{target_field: source_column}``. Empty values are dropped
    so model defaults apply.
    """
    out: list[dict] = []
    for r in rows:
        mapped = {
            target: r.get(source, "").strip()
            for target, source in mapping.items()
            if source and r.get(source, "").strip()
        }
        if mapped:
            out.append(mapped)
    return out


@router.post("/products/import")
async def import_products(
    user: Annotated[User, Depends(current_user)],
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    file: UploadFile = File(...),
    mapping: str = Form(...),
) -> dict:
    """Step 2 — bulk-create products from the uploaded file + column mapping.

    ``mapping`` is a JSON object ``{name_uz, sku, base_price, stock, ...}`` →
    source column name. Each created product with stock > 0 gets an opening
    ``in`` stock movement.
    """
    import json

    from app.services import inventory

    tenant, membership = ctx
    _require_owner_or_manager(membership)
    try:
        mapping_dict = json.loads(mapping)
    except json.JSONDecodeError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_mapping") from None
    if "name_uz" not in mapping_dict:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "name_uz_required")

    from app.core.limits import MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, read_capped
    raw = await read_capped(file, MAX_IMPORT_BYTES)  # (#88)
    _, rows = _parse_upload(file.filename or "", raw)
    if len(rows) > MAX_IMPORT_ROWS:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "too_many_rows")
    mapped = _apply_mapping(rows, mapping_dict)

    # Pass 1 — validate + build every row. Nothing is written until we know the
    # whole file is clean, so a bad mapping never leaves a half-imported catalog.
    specs: list[tuple[dict, int | None]] = []
    errors: list[dict] = []
    for i, m in enumerate(mapped, start=1):
        try:
            stock_val = int(float(m["stock"])) if m.get("stock") else None
            kwargs = dict(
                tenant_id=tenant.id,
                name_uz=m["name_uz"],
                name_ru=m.get("name_ru"),
                sku=m.get("sku"),
                category=m.get("category"),
                brand=m.get("brand"),
                base_price=Decimal(m["base_price"]) if m.get("base_price") else Decimal("0"),
                cost_price=Decimal(m["cost_price"]) if m.get("cost_price") else None,
                stock=stock_val,
                min_stock_level=int(float(m["min_stock_level"])) if m.get("min_stock_level") else None,
            )
            specs.append((kwargs, stock_val))
        except (KeyError, ValueError, ArithmeticError) as e:
            errors.append(_import_row_error(i, e))

    if errors:
        return {"ok": False, "created": 0, "skipped": len(errors),
                "total": len(mapped), "errors": errors[:50]}

    # Pass 2 — all rows valid → create products + opening stock movements.
    for kwargs, stock_val in specs:
        product = Product(**kwargs)
        db.add(product)
        await db.flush()
        if stock_val and stock_val > 0:
            await inventory.record_movement(
                db, tenant_id=tenant.id, product_id=product.id,
                qty=stock_val, kind=StockMovementKind.in_,
                reason="import", by_user_id=user.id,
            )
    await db.commit()
    return {"ok": True, "created": len(specs), "skipped": 0, "total": len(mapped), "errors": []}


@router.post("/customers/import")
async def import_customers(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    file: UploadFile = File(...),
    mapping: str = Form(...),
) -> dict:
    """Bulk-create customers from an uploaded file + column mapping."""
    import json

    tenant, membership = ctx
    _require_owner_or_manager(membership)
    try:
        mapping_dict = json.loads(mapping)
    except json.JSONDecodeError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_mapping") from None
    if "full_name" not in mapping_dict or "phone" not in mapping_dict:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "name_phone_required")

    from app.core.limits import MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, read_capped
    raw = await read_capped(file, MAX_IMPORT_BYTES)  # (#88)
    _, rows = _parse_upload(file.filename or "", raw)
    if len(rows) > MAX_IMPORT_ROWS:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "too_many_rows")
    mapped = _apply_mapping(rows, mapping_dict)

    # Validate every row first; only commit if ALL rows are valid. A bad file
    # (e.g. wrong column mapping) imports nothing — the user fixes it and retries
    # rather than ending up with half a customer list of garbage.
    objs: list[Customer] = []
    errors: list[dict] = []
    for i, m in enumerate(mapped, start=1):
        try:
            payload = CustomerIn(
                full_name=m["full_name"],
                phone=m["phone"],
                secondary_phone=m.get("secondary_phone"),
                passport_series=m.get("passport_series"),
                passport_number=m.get("passport_number"),
                address=m.get("address"),
                employment_place=m.get("employment_place"),
            )
            data = payload.model_dump(exclude_unset=True)
            data["passport_id"] = _derive_passport_id(
                payload.passport_series, payload.passport_number, payload.passport_id,
            )
            objs.append(Customer(tenant_id=tenant.id, status=CustomerStatus.active, **data))
        except (KeyError, ValueError) as e:
            errors.append(_import_row_error(i, e))

    if errors:
        return {"ok": False, "created": 0, "skipped": len(errors),
                "total": len(mapped), "errors": errors[:50]}

    db.add_all(objs)
    await db.commit()
    return {"ok": True, "created": len(objs), "skipped": 0, "total": len(mapped), "errors": []}


# ── broadcasts ───────────────────────────────────────────────────────────────
# A tenant pushes a one-off message to its customers over the Telegram bot.
# Customers without a linked telegram_id are recorded as failed recipients so
# the owner can see reach. Sending is synchronous — fine at our per-tenant
# customer volumes; a queue can replace this later without changing the API.

def _broadcast_dict(b: Broadcast) -> dict:
    return {
        "id": str(b.id),
        "title": b.title,
        "body_uz": b.body_uz,
        "body_ru": b.body_ru,
        "media_url": b.media_url,
        "button_label": b.button_label,
        "button_url": b.button_url,
        "target": b.target.value if hasattr(b.target, "value") else str(b.target),
        "status": b.status.value if hasattr(b.status, "value") else str(b.status),
        "sent_count": b.sent_count,
        "failed_count": b.failed_count,
        "created_at": b.created_at.isoformat() if b.created_at else None,
        "finished_at": b.finished_at.isoformat() if b.finished_at else None,
    }


class BroadcastIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    body_uz: str = Field(min_length=1, max_length=4000)
    body_ru: str | None = Field(default=None, max_length=4000)
    media_url: str | None = Field(default=None, max_length=500)
    button_label: str | None = Field(default=None, max_length=64)
    button_url: str | None = Field(default=None, max_length=500)
    target: BroadcastTarget = BroadcastTarget.all


@router.get("/broadcasts")
async def list_broadcasts(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    tenant, _ = ctx
    rows = (await db.execute(
        select(Broadcast)
        .where(Broadcast.tenant_id == tenant.id)
        .order_by(Broadcast.created_at.desc())
        .limit(100)
    )).scalars().all()
    return {"items": [_broadcast_dict(b) for b in rows], "total": len(rows)}


@router.post("/broadcasts", status_code=status.HTTP_201_CREATED)
async def create_broadcast(
    payload: BroadcastIn,
    background: BackgroundTasks,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Compose a broadcast and deliver it off the request path (#75).

    Persists only the Broadcast shell (status=sending) and hands delivery to a
    background task. A broadcast can fan out to thousands of Telegram sends;
    doing them inline would pin a DB connection and block the request for
    minutes. The UI polls GET /broadcasts for the final sent/failed counts.
    """
    tenant, membership = ctx
    _require_owner_or_manager(membership)

    b = Broadcast(
        tenant_id=tenant.id,
        title=payload.title.strip(),
        body_uz=payload.body_uz.strip(),
        body_ru=(payload.body_ru or None),
        media_url=payload.media_url or None,
        button_label=payload.button_label or None,
        button_url=payload.button_url or None,
        target=payload.target,
        status=BroadcastStatus.sending,
        created_by_user_id=membership.user_id,
        started_at=datetime.now(UTC),
    )
    db.add(b)
    await db.flush()  # assign b.id before audit + background scheduling reference it

    from app.services import audit
    await audit.record(
        db, action="broadcast.send", tenant_id=tenant.id,
        actor_user_id=membership.user_id, entity_type="broadcast", entity_id=str(b.id),
        after={"target": b.target.value},
    )
    await db.commit()
    await db.refresh(b)

    # Deliver after the response returns (own session, recipients committed at end).
    from app.services.notifications import deliver_broadcast_bg
    background.add_task(deliver_broadcast_bg, broadcast_id=b.id, tenant_id=tenant.id)

    return _broadcast_dict(b)


@router.delete("/broadcasts/{bid}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_broadcast(
    bid: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    b = (await db.execute(
        select(Broadcast).where(Broadcast.id == bid, Broadcast.tenant_id == tenant.id)
    )).scalar_one_or_none()
    if b is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "broadcast_not_found")
    # Only terminal broadcasts are deletable — never one mid-send.
    if b.status not in (BroadcastStatus.failed, BroadcastStatus.draft, BroadcastStatus.sent):
        raise HTTPException(status.HTTP_409_CONFLICT, "broadcast_not_deletable")
    await db.delete(b)  # BroadcastRecipient rows cascade
    from app.services import audit
    await audit.record(
        db, action="broadcast.delete", tenant_id=tenant.id,
        actor_user_id=membership.user_id, entity_type="broadcast", entity_id=str(b.id),
    )
    await db.commit()
