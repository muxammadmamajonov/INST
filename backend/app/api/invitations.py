"""Invitation tokens for customer / staff onboarding.

The tenant calls ``POST /tenant/invitations`` to mint a one-shot token,
then shares the resulting URL (web or Telegram deep-link). The recipient
opens it, fills the Mini-App form, and ``POST /m/<slug>/i/<token>/claim``
materialises the Customer / TenantUser.

URL shapes
==========

* `bot_mode == "shared"` (Trial/Lite plans):
    ``https://t.me/MuddatoBot?start=inv_<token>``

* `bot_mode == "tenant"` (Pro/Custom):
    ``https://t.me/<tenant_bot_username>?start=inv_<token>``

* Web fallback (also opens the Mini-App when clicked from a non-Telegram
  browser):
    ``https://muddato.uz/m/<tenant-slug>/i/<token>``
"""
from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, ValidationError, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.tenant import _require_owner_or_manager, resolve_tenant
from app.config import settings
from app.core.ratelimit import public_form_limit
from app.core.validators import UzPhone
from app.db import get_db
from app.models import (
    Customer,
    Guarantor,
    Installment,
    InstallmentGuarantor,
    Invitation,
    Plan,
    Tenant,
    TenantSettings,
    TenantUser,
    User,
)
from app.models.enums import CustomerStatus, TenantRole

router = APIRouter(tags=["invitations"])

INV_TTL_HOURS = 24 * 7      # invitation lives for a week by default
TOKEN_LEN = 10              # short, shareable, single-use + expiring

# Unambiguous alphabet (no 0/O/1/l/I) — easy to read/forward in a chat.
_TOKEN_ALPHABET = "abcdefghijkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789"


def _token() -> str:
    return "".join(secrets.choice(_TOKEN_ALPHABET) for _ in range(TOKEN_LEN))


async def _tenant_bot_username(db: AsyncSession, tenant: Tenant) -> str:
    """Resolve which bot username to use for the deep-link.

    Returns the tenant's own bot if their plan permits it AND they've
    activated their bot; otherwise the platform's @MuddatoBot.
    """
    s = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == tenant.id)
    )).scalar_one_or_none()
    plan = (await db.execute(
        select(Plan).where(Plan.code == tenant.plan_code)
    )).scalar_one_or_none()
    effective_mode = (s.bot_mode if s else "shared") or "shared"
    plan_allows = (plan.bot_mode if plan else "shared") == "tenant"
    if effective_mode == "tenant" and plan_allows and s and s.bot_username and s.bot_activated_at:
        return s.bot_username
    return settings.telegram_bot_username


# ── tenant-side: mint / list / revoke ──────────────────────────────────

class CreateInvitationIn(BaseModel):
    kind:    Literal["customer", "staff", "guarantor"]
    role:    Literal["owner", "manager", "sales", "accountant", "custom"] | None = None
    preset:  dict = Field(default_factory=dict)   # e.g. {"product_id": "...", "model_id": "..."}
    expires_hours: int = Field(default=INV_TTL_HOURS, ge=1, le=720)


class InvitationOut(BaseModel):
    id:           str
    token:        str
    kind:         str
    role:         str | None
    web_url:      str
    telegram_url: str
    expires_at:   str
    used_at:      str | None
    created_at:   str


def _serialize(inv: Invitation, tenant_slug: str, bot_username: str) -> InvitationOut:
    base = settings.frontend_url.rstrip("/")
    # tenant_slug is left in the comment for future analytics / branding;
    # the URL itself is slug-less because the token uniquely identifies the
    # tenant via the Invitation row. Less to break, simpler links.
    _ = tenant_slug
    return InvitationOut(
        id=str(inv.id),
        token=inv.token,
        kind=inv.kind,
        role=inv.role,
        # Web fallback — opens the JoinPage directly.
        web_url=f"{base}/i/{inv.token}",
        # `startapp` (NOT `start`) opens the Mini-App immediately without
        # the user having to interact with the bot first. Telegram passes
        # the value through to `Telegram.WebApp.initDataUnsafe.start_param`.
        telegram_url=f"https://t.me/{bot_username}?startapp=inv_{inv.token}",
        expires_at=inv.expires_at.isoformat(),
        used_at=inv.used_at.isoformat() if inv.used_at else None,
        created_at=inv.created_at.isoformat() if inv.created_at else None,
    )


@router.post("/tenant/invitations", status_code=status.HTTP_201_CREATED, response_model=InvitationOut)
async def create_invitation(
    body: CreateInvitationIn,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> InvitationOut:
    tenant, membership = ctx
    _require_owner_or_manager(membership)

    inv = Invitation(
        token=_token(),
        tenant_id=tenant.id,
        kind=body.kind,
        role=body.role,
        preset=body.preset,
        created_by_user_id=membership.user_id,
        expires_at=datetime.now(UTC) + timedelta(hours=body.expires_hours),
    )
    db.add(inv)
    await db.flush()
    from app.services import audit
    await audit.record(
        db, action="invitation.create", tenant_id=tenant.id,
        actor_user_id=membership.user_id, entity_type="invitation",
        entity_id=str(inv.id),
        after={"kind": body.kind, "role": body.role},
    )
    await db.commit()
    await db.refresh(inv)

    bot_user = await _tenant_bot_username(db, tenant)
    return _serialize(inv, tenant.slug, bot_user)


@router.get("/tenant/invitations")
async def list_invitations(
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
    kind: Literal["customer", "staff", "guarantor"] | None = None,
    only_open: bool = True,
) -> list[InvitationOut]:
    tenant, _ = ctx
    q = select(Invitation).where(Invitation.tenant_id == tenant.id)
    if kind:
        q = q.where(Invitation.kind == kind)
    if only_open:
        q = q.where(Invitation.used_at.is_(None), Invitation.expires_at > datetime.now(UTC))
    rows = (await db.execute(q.order_by(Invitation.created_at.desc()).limit(200))).scalars().all()
    bot_user = await _tenant_bot_username(db, tenant)
    return [_serialize(i, tenant.slug, bot_user) for i in rows]


@router.delete("/tenant/invitations/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_invitation(
    invite_id: UUID,
    ctx: Annotated[tuple[Tenant, TenantUser], Depends(resolve_tenant)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    tenant, membership = ctx
    _require_owner_or_manager(membership)
    inv = (await db.execute(
        select(Invitation).where(
            Invitation.id == invite_id, Invitation.tenant_id == tenant.id,
        )
    )).scalar_one_or_none()
    if inv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "invitation_not_found")
    await db.delete(inv)
    await db.commit()


# ── public claim API (Mini-App or web) ────────────────────────────────

class InvitationContext(BaseModel):
    kind:           str
    tenant_name:    str
    tenant_slug:    str
    tenant_logo:    str | None
    role:           str | None
    preset:         dict
    custom_fields:  list[dict]
    locales:        list[str] = ["uz", "ru"]


@router.get(
    "/inv/{token}",
    response_model=InvitationContext,
    dependencies=[public_form_limit()],
)
async def get_invitation_context(
    token: str,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> InvitationContext:
    """Public — Mini-App calls this to render the right form.

    Rate-limited per IP: the route reveals whether a token is live, so an
    unthrottled GET is a token-enumeration oracle."""
    inv = (await db.execute(
        select(Invitation).where(Invitation.token == token)
    )).scalar_one_or_none()
    if inv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "invitation_not_found")
    if inv.used_at:
        raise HTTPException(status.HTTP_410_GONE, "invitation_already_used")
    if inv.expires_at < datetime.now(UTC):
        raise HTTPException(status.HTTP_410_GONE, "invitation_expired")

    # Platform-admin invites have no tenant — render a platform-branded form.
    if inv.kind == "platform_admin" or inv.tenant_id is None:
        return InvitationContext(
            kind="platform_admin",
            tenant_name="Muddato",
            tenant_slug="platform",
            tenant_logo=None,
            role=inv.role,
            preset=inv.preset or {},
            custom_fields=[],
        )

    tenant = (await db.execute(select(Tenant).where(Tenant.id == inv.tenant_id))).scalar_one()
    s = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == tenant.id)
    )).scalar_one_or_none()
    return InvitationContext(
        kind=inv.kind,
        tenant_name=tenant.name,
        tenant_slug=tenant.slug,
        tenant_logo=s.logo_url if s else tenant.logo_url,
        role=inv.role,
        preset=inv.preset or {},
        custom_fields=(s.customer_form_fields if (s and inv.kind == "customer") else []) or [],
    )


# Cap the free-form metadata bag: a public, unauthenticated endpoint must not
# let a caller persist an unbounded blob into the Customer's JSONB. Narrowly
# typed (str→str) and size-bounded so it can hold a handful of custom-field
# answers without becoming an arbitrary-payload sink.
_MAX_EXTRA_FIELDS = 32
_MAX_EXTRA_VALUE_LEN = 500


class ClaimCustomerIn(BaseModel):
    """Customer **and** guarantor (kafil) self-onboarding payload — they share
    the same passport/contact shape; guarantors additionally carry a
    ``relationship`` label."""
    init_data: str                      # Telegram Mini-App initData
    full_name: str = Field(min_length=2, max_length=120)
    phone:     UzPhone = Field(min_length=4, max_length=32)
    passport_series: str | None = Field(default=None, max_length=8)
    passport_number: str | None = Field(default=None, max_length=16)
    jshshir:   str | None = Field(default=None, min_length=14, max_length=14, pattern=r"^\d{14}$")
    birthdate: str | None = Field(default=None, max_length=32)
    address:   str | None = Field(default=None, max_length=512)
    relationship: str | None = Field(default=None, max_length=64)   # guarantor only
    locale:    Literal["uz", "ru"] = "uz"
    extra:     dict[str, str] = Field(default_factory=dict)

    @field_validator("extra")
    @classmethod
    def _bound_extra(cls, value: dict[str, str]) -> dict[str, str]:
        if len(value) > _MAX_EXTRA_FIELDS:
            raise ValueError(f"at most {_MAX_EXTRA_FIELDS} extra fields allowed")
        for v in value.values():
            if len(v) > _MAX_EXTRA_VALUE_LEN:
                raise ValueError(f"extra value exceeds {_MAX_EXTRA_VALUE_LEN} chars")
        return value


class ClaimStaffIn(BaseModel):
    """Staff and platform-admin claim payload (both keyed off the Telegram
    account; no passport/customer fields)."""
    init_data:  str
    first_name: str = Field(min_length=1, max_length=64)
    last_name:  str | None = Field(default=None, max_length=64)
    phone:      UzPhone = Field(min_length=4, max_length=32)
    locale:     Literal["uz", "ru"] = "uz"


def _parse_claim_body(kind: str, body: dict) -> ClaimCustomerIn | ClaimStaffIn:
    """Validate the raw claim body against the model the invitation ``kind``
    dictates (a kind-discriminated union). Returns 422 on any schema violation,
    so the public endpoint never reads unvalidated ``body.get(...)`` fields."""
    model: type[ClaimCustomerIn] | type[ClaimStaffIn] = (
        ClaimStaffIn if kind in {"staff", "platform_admin"} else ClaimCustomerIn
    )
    try:
        return model.model_validate(body)
    except ValidationError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, exc.errors()) from exc


@router.post("/inv/{token}/claim", response_model=dict, dependencies=[public_form_limit()])
async def claim_invitation(
    token: str,
    body: dict,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict:
    """Public — Mini-App posts the form here. Verifies initData → catches
    Telegram ID → upserts the user → creates Customer or TenantUser.

    The raw body is validated against ``ClaimCustomerIn`` / ``ClaimStaffIn``
    (selected by ``inv.kind``) before any field is read — the endpoint is
    public, unauthenticated and side-effectful, so an unvalidated dict here is
    an injection surface."""
    from app.core.telegram_auth import verify_init_data

    # (#180) Lock the token row so two concurrent claims serialize: the second
    # blocks until the first commits used_at, then sees it and is rejected. Without
    # the lock both read used_at=None and both materialize a Customer/TenantUser.
    inv = (await db.execute(
        select(Invitation).where(Invitation.token == token).with_for_update()
    )).scalar_one_or_none()
    if inv is None or inv.used_at:
        raise HTTPException(status.HTTP_410_GONE, "invitation_invalid_or_used")
    if inv.expires_at < datetime.now(UTC):
        raise HTTPException(status.HTTP_410_GONE, "invitation_expired")

    # Bind the body to the right schema now that we know the invitation kind.
    claim = _parse_claim_body(inv.kind, body)

    parsed = verify_init_data(claim.init_data, bot_token=settings.telegram_bot_token)
    if parsed is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "init_data_invalid")
    u = parsed.user

    # Upsert User row
    user = (await db.execute(select(User).where(User.telegram_id == u.id))).scalar_one_or_none()
    if user is None:
        user = User(
            telegram_id=u.id, telegram_username=u.username,
            first_name=u.first_name, last_name=u.last_name, photo_url=u.photo_url,
            locale=claim.locale,
        )
        db.add(user); await db.flush()

    if inv.kind == "customer":
        assert isinstance(claim, ClaimCustomerIn)
        # If the invite was minted for a pre-created customer (operator filled all
        # data, then handed over a one-time link), attach the joiner's Telegram id
        # to THAT customer instead of creating a new one — that flips them to
        # "joined" so contracts can be issued and reminders delivered.
        c = None
        if inv.customer_id:
            c = (await db.execute(
                select(Customer).where(
                    Customer.id == inv.customer_id, Customer.tenant_id == inv.tenant_id,
                )
            )).scalar_one_or_none()
        if c is not None:
            c.telegram_id = u.id
            if c.status == CustomerStatus.pending:
                c.status = CustomerStatus.active
            if not c.phone and claim.phone:
                c.phone = claim.phone
        else:
            # Legacy / unbound self-onboarding: create a new Customer from the form.
            # Resolve auto-approve flag for this tenant — if the owner has
            # turned off auto-approve in Settings → Customer Form, the new
            # Customer lands in ``pending`` and needs an explicit approve from
            # the dashboard before any installment can be issued against them.
            ts = (await db.execute(
                select(TenantSettings).where(TenantSettings.tenant_id == inv.tenant_id)
            )).scalar_one_or_none()
            auto_approve = ts.auto_approve_customers if ts else False
            initial_status = CustomerStatus.active if auto_approve else CustomerStatus.pending

            # Build Customer; use phone from body (Telegram doesn't share it freely).
            c = Customer(
                tenant_id=inv.tenant_id,
                full_name=claim.full_name or f"{u.first_name or ''} {u.last_name or ''}".strip(),
                phone=claim.phone,
                telegram_id=u.id,
                passport_series=claim.passport_series,
                passport_number=claim.passport_number,
                jshshir=claim.jshshir,
                address=claim.address,
                status=initial_status,
                metadata_json={"extra": claim.extra, "via_invitation": str(inv.id)},
            )
            if claim.passport_series and claim.passport_number:
                c.passport_id = f"{claim.passport_series.upper()}{claim.passport_number}"
            if claim.birthdate:
                from contextlib import suppress
                from datetime import date as _date
                with suppress(ValueError, TypeError):
                    c.birthdate = _date.fromisoformat(claim.birthdate)
            db.add(c)
    elif inv.kind == "guarantor":
        assert isinstance(claim, ClaimCustomerIn)
        # Self-onboarding guarantor (kafil). Upsert by (tenant, phone); if
        # the invite preset names an installment, link them to it.
        phone = claim.phone
        existing_g = None
        if phone:
            existing_g = (await db.execute(
                select(Guarantor).where(
                    Guarantor.tenant_id == inv.tenant_id, Guarantor.phone == phone,
                )
            )).scalar_one_or_none()
        g = existing_g or Guarantor(tenant_id=inv.tenant_id, phone=phone or "")
        g.full_name = claim.full_name or g.full_name or (
            f"{u.first_name or ''} {u.last_name or ''}".strip()
        )
        g.telegram_id = u.id
        if claim.passport_series:
            g.passport_series = claim.passport_series
        if claim.passport_number:
            g.passport_number = claim.passport_number
        if claim.jshshir:
            g.jshshir = claim.jshshir
        if claim.relationship:
            g.relationship_label = claim.relationship
        if claim.address:
            g.address = claim.address
        if existing_g is None:
            db.add(g)
        await db.flush()
        ins_id = (inv.preset or {}).get("installment_id")
        if ins_id:
            try:
                ins_uuid = UUID(str(ins_id))
            except (ValueError, TypeError):
                ins_uuid = None
            if ins_uuid is not None:
                ins = (await db.execute(
                    select(Installment).where(
                        Installment.id == ins_uuid, Installment.tenant_id == inv.tenant_id,
                    )
                )).scalar_one_or_none()
                if ins is not None:
                    already = (await db.execute(
                        select(InstallmentGuarantor).where(
                            InstallmentGuarantor.installment_id == ins.id,
                            InstallmentGuarantor.guarantor_id == g.id,
                        )
                    )).scalar_one_or_none()
                    if already is None:
                        seq = (await db.execute(
                            select(func.count(InstallmentGuarantor.id)).where(
                                InstallmentGuarantor.installment_id == ins.id,
                            )
                        )).scalar_one() + 1
                        db.add(InstallmentGuarantor(
                            installment_id=ins.id, guarantor_id=g.id, sequence=seq,
                        ))
    elif inv.kind == "staff":
        assert isinstance(claim, ClaimStaffIn)
        assert inv.tenant_id is not None  # staff invites are always tenant-scoped
        role = TenantRole(inv.role or "sales")
        existing = (await db.execute(
            select(TenantUser).where(
                TenantUser.tenant_id == inv.tenant_id, TenantUser.user_id == user.id,
            )
        )).scalar_one_or_none()
        if existing and existing.is_active:
            existing.role = role               # already counts toward the cap — just sync
            existing.invitation_status = "active"
        else:
            # (#135) New or reactivated staff is a net +1 active member — enforce the
            # plan's max_staff atomically. locked_staff_decision locks the tenant row
            # so two concurrent claims can't both pass the check and exceed the cap.
            from app.services import plan_limits
            decision = await plan_limits.locked_staff_decision(db, inv.tenant_id)
            if not decision.allowed:
                raise HTTPException(
                    status.HTTP_402_PAYMENT_REQUIRED,
                    f"plan_staff_limit_reached:{decision.limit}",
                )
            if existing:
                existing.is_active = True
                existing.role = role
                existing.invitation_status = "active"
            else:
                db.add(TenantUser(
                    tenant_id=inv.tenant_id, user_id=user.id, role=role, is_active=True,
                    invited_by_id=inv.created_by_user_id,
                    invitation_status="active",   # they just claimed it
                ))
        if claim.phone:
            user.phone = claim.phone
        if claim.first_name:
            user.first_name = claim.first_name
        if claim.last_name:
            user.last_name = claim.last_name
    elif inv.kind == "platform_admin":
        assert isinstance(claim, ClaimStaffIn)
        from app.models.enums import PlatformRole
        role_value = inv.role if inv.role in {"super_admin", "support"} else "support"
        user.platform_role = PlatformRole(role_value)
        user.is_active = True
        if claim.first_name:
            user.first_name = claim.first_name
        if claim.phone:
            user.phone = claim.phone
    else:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "unknown_invitation_kind")

    inv.used_at = datetime.now(UTC)
    inv.used_by_user_id = user.id
    from app.services import audit
    await audit.record(
        db, action="invitation.claim", tenant_id=inv.tenant_id,
        actor_user_id=user.id, entity_type="invitation",
        entity_id=str(inv.id),
        after={"kind": inv.kind, "telegram_id": u.id},
    )
    if inv.kind == "platform_admin":
        # (#130) The privilege grant itself — a distinct, filterable security event
        # (a platform super_admin/support role was just granted), recorded with the
        # role so it isn't buried among generic customer/staff claims.
        await audit.record(
            db, action="admin_invitation.claim", tenant_id=None,
            actor_user_id=user.id, entity_type="user", entity_id=str(user.id),
            after={
                "platform_role": user.platform_role.value if user.platform_role else None,
                "invitation_id": str(inv.id),
            },
        )
    await db.commit()

    # TODO Round 18: notify_tenant_target so the tenant's bot pings the owner
    # ("Yangi mijoz qo'shildi: Ali Valiyev (+998…)").

    # Issue a session token so the Mini-App can log the joiner straight into
    # their dashboard — no second login, no "link expired" on reload.
    from app.core.security import issue_token
    return {
        "ok": True,
        "kind": inv.kind,
        "role": inv.role,
        "telegram_id": u.id,
        "user_id": str(user.id),
        "token": issue_token(user_id=str(user.id)),
    }
