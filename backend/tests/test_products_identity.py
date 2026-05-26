"""Dynamic product schema validation + identity uniqueness + tenant isolation."""
from __future__ import annotations

from decimal import Decimal

import pytest

from app.core.enums import Currency, SchemaFieldType, UniquenessScope
from app.models.catalog import GlobalCategory, ProductTypeSchema, ProductTypeSchemaField
from app.models.platform import Tenant
from app.services import product_service
from app.services.errors import ConflictError, ValidationError


async def _phone_category(session):
    schema = ProductTypeSchema(code="phone", name="Phone")
    session.add(schema)
    await session.flush()
    session.add_all([
        ProductTypeSchemaField(schema_id=schema.id, field_key="imei1", field_label="IMEI 1",
                               field_type=SchemaFieldType.TEXT, required=True, is_identity=True,
                               uniqueness_scope=UniquenessScope.TENANT, display_order=1),
        ProductTypeSchemaField(schema_id=schema.id, field_key="color", field_label="Color",
                               field_type=SchemaFieldType.TEXT, display_order=2),
    ])
    cat = GlobalCategory(name="Phones", slug="phones", schema_id=schema.id)
    session.add(cat)
    await session.flush()
    return cat


async def _tenant(session):
    t = Tenant(business_name="Biz", billing_currency=Currency.UZS)
    session.add(t)
    await session.flush()
    return t


@pytest.mark.asyncio
async def test_required_dynamic_field_enforced(session):
    cat = await _phone_category(session)
    t = await _tenant(session)
    with pytest.raises(ValidationError):
        await product_service.create_product(session, t.id, name="iPhone", category_id=cat.id, dynamic_attrs={"color": "black"})


@pytest.mark.asyncio
async def test_identity_unique_within_tenant(session):
    cat = await _phone_category(session)
    t = await _tenant(session)
    await product_service.create_product(session, t.id, name="iPhone 1", category_id=cat.id, dynamic_attrs={"imei1": "356789101112131"})
    with pytest.raises(ConflictError):
        await product_service.create_product(session, t.id, name="iPhone 2", category_id=cat.id, dynamic_attrs={"imei1": "35678910 1112131"})  # same after normalize


@pytest.mark.asyncio
async def test_identity_isolated_across_tenants(session):
    cat = await _phone_category(session)
    t1 = await _tenant(session)
    t2 = await _tenant(session)
    await product_service.create_product(session, t1.id, name="A", category_id=cat.id, dynamic_attrs={"imei1": "111111111111111"})
    # Same IMEI in a DIFFERENT tenant is allowed.
    p = await product_service.create_product(session, t2.id, name="B", category_id=cat.id, dynamic_attrs={"imei1": "111111111111111"})
    assert p.id is not None


@pytest.mark.asyncio
async def test_search_by_identity(session):
    cat = await _phone_category(session)
    t = await _tenant(session)
    await product_service.create_product(session, t.id, name="A", category_id=cat.id, dynamic_attrs={"imei1": "222222222222222"})
    found = await product_service.find_by_identity(session, t.id, "222222222222222")
    assert len(found) == 1
