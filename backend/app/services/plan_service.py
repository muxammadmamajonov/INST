"""Plan feature & limit enforcement.

Single source of truth for "what can this tenant do?" Server-side gates are
the authoritative ones — the frontend hides UI as UX, but a malicious tenant
can't bypass by editing the DOM, the API still says no.

Two kinds of checks:

* `feature_gate(plan, key)` — boolean / level lookup. Returns False or the
  string level ("basic" / "full"). Truthy means available.

* `enforce_limit(session, tenant, kind)` — raises LimitError when the
  current count for `kind ∈ {"client","product","installment","admin"}`
  is at or above the plan's hard cap. Pass for None (unlimited).

The Plan model carries both classic columns (broadcast_enabled etc.) and a
JSONB `features` dict for newer, finer-grained flags. Both are checked here
so legacy code paths keep working.
"""
from __future__ import annotations

from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.platform import Plan, Tenant
from app.models.installments import Installment
from app.models.products import Product
from app.models.tenant import Client, TenantAdmin

LimitKind = Literal["client", "product", "installment", "admin"]


class LimitError(Exception):
    """Raised by enforce_limit when the tenant has hit a plan-imposed cap."""

    def __init__(self, kind: LimitKind, limit: int):
        self.kind = kind
        self.limit = limit
        super().__init__(f"plan limit reached for {kind}: {limit}")


def feature_gate(plan: Plan | None, key: str) -> bool | str:
    """Return False (gate is closed) or a truthy value (open / level string).

    Legacy column lookups are special-cased so the gate keeps reading the
    right field whichever the plan was seeded with.
    """
    if plan is None:
        return False
    # Special-case the classic columns first.
    if key == "broadcasts":
        return bool(plan.broadcast_enabled)
    if key == "platform_ads_shown_to_clients":
        return bool(plan.platform_ads_enabled)
    if key == "analytics":
        # Returns "basic" or "advanced" — caller decides what counts as "open".
        return str(plan.analytics_level.value if hasattr(plan.analytics_level, "value") else plan.analytics_level)
    # Anything else lives in the JSONB features dict.
    feats = plan.features or {}
    return feats.get(key, False)


def _limit_field(plan: Plan, kind: LimitKind) -> int | None:
    return {
        "client":      plan.client_limit,
        "product":     plan.product_limit,
        "installment": plan.active_installment_limit,
        "admin":       plan.admin_limit,
    }[kind]


async def enforce_limit(session: AsyncSession, tenant: Tenant, kind: LimitKind) -> None:
    """Raise LimitError if the tenant has already hit the cap for `kind`."""
    if not tenant.plan:
        return  # no plan attached → no limits (e.g. unlimited via status)
    cap = _limit_field(tenant.plan, kind)
    if cap is None:
        return  # ∞
    model = {
        "client":      (Client, Client.tenant_id),
        "product":     (Product, Product.tenant_id),
        "installment": (Installment, Installment.tenant_id),
        "admin":       (TenantAdmin, TenantAdmin.tenant_id),
    }[kind]
    cls, tenant_col = model
    cur = await session.scalar(select(func.count(cls.id)).where(tenant_col == tenant.id))
    if int(cur or 0) >= int(cap):
        raise LimitError(kind, int(cap))


def features_for_response(plan: Plan | None) -> dict:
    """Flatten plan attrs + JSONB features into one dict for the API.

    The frontend reads this dict to hide buttons / show "Upgrade" prompts.
    """
    if not plan:
        return {}
    base = {
        "client_limit":      plan.client_limit,
        "product_limit":     plan.product_limit,
        "installment_limit": plan.active_installment_limit,
        "admin_limit":       plan.admin_limit,
        "storage_limit_mb":  plan.storage_limit_mb,
        "broadcasts":        bool(plan.broadcast_enabled),
        "platform_ads":      bool(plan.platform_ads_enabled),
        "analytics":         str(plan.analytics_level.value if hasattr(plan.analytics_level, "value") else plan.analytics_level),
    }
    base.update(plan.features or {})
    return base
