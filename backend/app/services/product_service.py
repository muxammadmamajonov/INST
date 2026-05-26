"""Products with schema-driven dynamic attributes + searchable identity values.

The dynamic-field definitions come from the global ProductTypeSchema resolved
from the selected model/category. Identity fields (IMEI/VIN/serial) are mirrored
into product_identity_values with uniqueness enforcement + fast search."""
from __future__ import annotations

import uuid
from decimal import Decimal, InvalidOperation
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ActorType, Currency, ProductStatus, SchemaFieldType, UniquenessScope
from app.models.catalog import GlobalCategory, GlobalModel, ProductTypeSchema
from app.models.products import Product, ProductIdentityValue
from app.services import audit_service
from app.services.errors import ConflictError, NotFoundError, ValidationError


def normalize_identity(value: str) -> str:
    return "".join(str(value).split()).upper()


async def resolve_schema(
    session: AsyncSession,
    *,
    category_id: uuid.UUID | None,
    model_id: uuid.UUID | None,
) -> ProductTypeSchema | None:
    """Model schema takes precedence over category schema."""
    if model_id:
        model = await session.get(GlobalModel, model_id)
        if model and model.schema_id:
            return await session.get(ProductTypeSchema, model.schema_id)
        if model and model.default_category_id and not category_id:
            category_id = model.default_category_id
    if category_id:
        category = await session.get(GlobalCategory, category_id)
        if category and category.schema_id:
            return await session.get(ProductTypeSchema, category.schema_id)
    return None


def validate_dynamic_attrs(schema: ProductTypeSchema | None, attrs: dict[str, Any]) -> dict[str, Any]:
    """Validate provided attrs against the schema; returns cleaned values."""
    attrs = dict(attrs or {})
    if not schema:
        return attrs

    cleaned: dict[str, Any] = {}
    allowed_keys = {f.field_key for f in schema.fields}

    for field in schema.fields:
        raw = attrs.get(field.field_key)
        present = raw not in (None, "")
        if field.required and not present:
            raise ValidationError(f"missing required field '{field.field_label}'")
        if not present:
            continue

        if field.field_type == SchemaFieldType.NUMBER:
            try:
                cleaned[field.field_key] = float(Decimal(str(raw)))
            except (InvalidOperation, ValueError):
                raise ValidationError(f"field '{field.field_label}' must be a number")
        elif field.field_type == SchemaFieldType.BOOLEAN:
            cleaned[field.field_key] = bool(raw) if not isinstance(raw, str) else raw.lower() in ("1", "true", "yes", "ha", "да")
        elif field.field_type == SchemaFieldType.SELECT:
            options = [o.get("value", o) if isinstance(o, dict) else o for o in (field.options or [])]
            if options and raw not in options:
                raise ValidationError(f"field '{field.field_label}' must be one of {options}")
            cleaned[field.field_key] = raw
        else:  # text, date, file
            value = str(raw).strip()
            rules = field.validation or {}
            if "min_length" in rules and len(value) < int(rules["min_length"]):
                raise ValidationError(f"field '{field.field_label}' too short")
            if "max_length" in rules and len(value) > int(rules["max_length"]):
                raise ValidationError(f"field '{field.field_label}' too long")
            cleaned[field.field_key] = value

    # Keep any extra keys not in schema (forward-compatible), ignore Nones.
    for key, value in attrs.items():
        if key not in allowed_keys and value not in (None, ""):
            cleaned[key] = value
    return cleaned


async def _check_identity_unique(
    session: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    field_key: str,
    value_norm: str,
    scope: UniquenessScope,
    category_id: uuid.UUID | None,
    exclude_product_id: uuid.UUID | None = None,
) -> None:
    stmt = select(ProductIdentityValue.id).where(
        ProductIdentityValue.tenant_id == tenant_id,
        ProductIdentityValue.field_key == field_key,
        ProductIdentityValue.value_norm == value_norm,
    )
    if scope == UniquenessScope.TENANT_CATEGORY and category_id:
        stmt = stmt.where(ProductIdentityValue.category_id == str(category_id))
    if exclude_product_id:
        stmt = stmt.where(ProductIdentityValue.product_id != exclude_product_id)
    if await session.scalar(stmt):
        raise ConflictError(f"duplicate value for unique field '{field_key}': {value_norm}")


async def create_product(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    *,
    name: str,
    category_id: uuid.UUID | None = None,
    brand_id: uuid.UUID | None = None,
    model_id: uuid.UUID | None = None,
    sku: str | None = None,
    description: str | None = None,
    base_price: Decimal | float | str = 0,
    currency: Currency = Currency.UZS,
    image_file_id: uuid.UUID | None = None,
    quantity: int = 1,
    dynamic_attrs: dict[str, Any] | None = None,
    actor_id: str | None = None,
) -> Product:
    if not name or not name.strip():
        raise ValidationError("product name is required")

    schema = await resolve_schema(session, category_id=category_id, model_id=model_id)
    cleaned = validate_dynamic_attrs(schema, dynamic_attrs or {})

    product = Product(
        tenant_id=tenant_id,
        name=name.strip(),
        category_id=category_id,
        brand_id=brand_id,
        model_id=model_id,
        sku=sku,
        description=description,
        base_price=Decimal(str(base_price)),
        currency=currency,
        image_file_id=image_file_id,
        quantity=quantity,
        status=ProductStatus.AVAILABLE,
        dynamic_attrs=cleaned,
    )
    session.add(product)
    await session.flush()

    # Mirror identity fields for search + uniqueness.
    if schema:
        for field in schema.fields:
            if not field.is_identity:
                continue
            raw = cleaned.get(field.field_key)
            if raw in (None, ""):
                continue
            norm = normalize_identity(raw)
            scope = field.uniqueness_scope if field.uniqueness_scope != UniquenessScope.NONE else UniquenessScope.TENANT
            await _check_identity_unique(
                session, tenant_id=tenant_id, field_key=field.field_key,
                value_norm=norm, scope=scope, category_id=category_id,
            )
            session.add(
                ProductIdentityValue(
                    tenant_id=tenant_id,
                    product_id=product.id,
                    field_key=field.field_key,
                    value=str(raw),
                    value_norm=norm,
                    category_id=str(category_id) if category_id else None,
                    uniqueness_scope=scope,
                )
            )
        await session.flush()

    await audit_service.log_action(
        session, action="product.created", actor_type=ActorType.TENANT_ADMIN, actor_id=actor_id,
        tenant_id=tenant_id, entity_type="product", entity_id=product.id,
        new_values={"name": product.name, "sku": sku},
    )
    return product


async def find_by_identity(session: AsyncSession, tenant_id: uuid.UUID, value: str) -> list[ProductIdentityValue]:
    norm = normalize_identity(value)
    rows = await session.execute(
        select(ProductIdentityValue).where(
            ProductIdentityValue.tenant_id == tenant_id,
            ProductIdentityValue.value_norm == norm,
        )
    )
    return list(rows.scalars())


async def get_product(session: AsyncSession, tenant_id: uuid.UUID, product_id: uuid.UUID) -> Product:
    product = await session.get(Product, product_id)
    if not product or product.tenant_id != tenant_id:
        raise NotFoundError("product not found")
    return product
