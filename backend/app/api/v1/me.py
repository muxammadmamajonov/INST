"""Per-user endpoints — referral page is the first user."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import Principal, bearer, get_principal
from app.core.security import decode_token
from app.services import referral_service

router = APIRouter(prefix="/me", tags=["me"])


@router.get("/plan")
async def my_plan(
    principal: Principal = Depends(get_principal),
):
    """Return the effective plan + flattened features for the current tenant.

    Frontend reads this once on app boot and uses it to hide gated UI
    (server gates remain authoritative). For platform principals impersonating
    a tenant we return that tenant's plan; for tenant_admin/client we return
    their own tenant's plan. For a platform principal not impersonating, returns
    `null`.
    """
    if principal.type == "platform" and not principal.tenant_id:
        return {"plan": None, "features": {}}
    if not principal.tenant_id:
        return {"plan": None, "features": {}}
    from app.db.session import session_scope
    from app.models.platform import Tenant
    from app.services import plan_service
    async with session_scope() as session:
        tenant = await session.get(Tenant, principal.tenant_id)
        if not tenant:
            return {"plan": None, "features": {}}
        plan = tenant.plan
        return {
            "plan": (
                {"id": str(plan.id), "name": plan.name, "slug": plan.slug,
                 "price": float(plan.price), "currency": str(plan.currency.value if hasattr(plan.currency, 'value') else plan.currency)}
                if plan else None
            ),
            "features": plan_service.features_for_response(plan),
        }


@router.get("/referral")
async def my_referral(principal: Principal = Depends(get_principal), creds=Depends(bearer)) -> dict:
    """Personal referral dashboard: link, counts, rewards."""
    try:
        data = decode_token(creds.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="invalid token")
    tg = data.get("tg")
    if not tg:
        raise HTTPException(status_code=400, detail="referral requires a Telegram-linked account")
    summary = await referral_service.user_summary(int(tg))
    if not summary["code"]:
        # Lazy-create on first request.
        code = await referral_service.get_or_create_code(int(tg))
        summary["code"] = code
        # Link generation needs the bot username; the platform setting holds it.
        from app.services import settings_service
        from app.db.session import session_scope
        async with session_scope() as session:
            uname = await settings_service.get_setting(session, "constructor_bot_username", "")
        if uname:
            summary["link"] = referral_service.referral_link(uname, code)
    return summary
