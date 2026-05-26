"""Platform ad targeting (ad-supported tenants only) + tenant data isolation."""
from __future__ import annotations

import pytest
from sqlalchemy import select

from app.core.enums import AdTargetMode, Currency, TenantStatus
from app.models.platform import Tenant
from app.models.tenant import Client
from app.services import ad_service


async def _tenant(session, *, ads: bool, status=TenantStatus.ACTIVE):
    t = Tenant(business_name="Biz", billing_currency=Currency.UZS, ads_enabled=ads, status=status)
    session.add(t)
    await session.flush()
    c = Client(tenant_id=t.id, full_name="C", telegram_id=1000 + int(ads))
    session.add(c)
    await session.flush()
    return t, c


@pytest.mark.asyncio
async def test_ads_only_reach_ad_supported_tenants(session):
    t_ads, c_ads = await _tenant(session, ads=True)
    t_noads, c_noads = await _tenant(session, ads=False)
    # give them distinct telegram ids
    c_noads.telegram_id = 2002
    await session.flush()

    campaign = await ad_service.create_campaign(
        session, title="Promo", message_text="Hello", target_mode=AdTargetMode.ALL_AD_SUPPORTED,
    )
    audience = await ad_service.resolve_audience(session, campaign)
    ids = {c.id for c in audience}
    assert c_ads.id in ids
    assert c_noads.id not in ids


@pytest.mark.asyncio
async def test_service_notice_bypasses_ad_gate(session):
    t_ads, c_ads = await _tenant(session, ads=True)
    t_noads, c_noads = await _tenant(session, ads=False)
    c_noads.telegram_id = 3003
    await session.flush()

    notice = await ad_service.create_campaign(
        session, title="Maintenance", message_text="Service notice",
        target_mode=AdTargetMode.ALL_AD_SUPPORTED, is_service_notice=True,
    )
    audience = await ad_service.resolve_audience(session, notice)
    ids = {c.id for c in audience}
    assert c_ads.id in ids and c_noads.id in ids


@pytest.mark.asyncio
async def test_enqueue_only_targets_ad_tenants(session):
    await _tenant(session, ads=True)
    await _tenant(session, ads=False)
    campaign = await ad_service.create_campaign(
        session, title="P", message_text="m", target_mode=AdTargetMode.ALL_AD_SUPPORTED,
    )
    n = await ad_service.enqueue_campaign(session, campaign)
    assert n == 1
    assert campaign.total_targets == 1


@pytest.mark.asyncio
async def test_client_query_is_tenant_scoped(session):
    t1, c1 = await _tenant(session, ads=True)
    t2, c2 = await _tenant(session, ads=False)
    rows = list((await session.execute(select(Client).where(Client.tenant_id == t1.id))).scalars())
    assert [c.id for c in rows] == [c1.id]
