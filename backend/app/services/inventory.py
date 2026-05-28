"""Inventory ledger helpers (Round 28).

``record_movement`` is the single write path for stock changes: it appends a
``StockMovement`` row *and* updates the ``Product.stock`` running cache in the
same unit of work. Never mutate ``Product.stock`` directly — go through here so
the ledger and the cache never diverge.
"""
from __future__ import annotations

from uuid import UUID

from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Product, StockMovement
from app.models.enums import StockMovementKind


async def record_movement(
    db: AsyncSession,
    *,
    tenant_id: UUID,
    product_id: UUID,
    qty: int,
    kind: StockMovementKind,
    reason: str | None = None,
    by_user_id: UUID | None = None,
    related_installment_id: UUID | None = None,
) -> StockMovement:
    """Append a signed movement and adjust ``Product.stock``.

    Does NOT commit — the caller owns the transaction so a sale + its stock
    movement land atomically.
    """
    mv = StockMovement(
        tenant_id=tenant_id,
        product_id=product_id,
        qty=qty,
        kind=kind,
        reason=reason,
        by_user_id=by_user_id,
        related_installment_id=related_installment_id,
    )
    db.add(mv)

    product = (await db.execute(
        select(Product).where(Product.id == product_id, Product.tenant_id == tenant_id)
    )).scalar_one_or_none()
    if product is not None:
        product.stock = (product.stock or 0) + qty

    return mv


async def low_stock_products(db: AsyncSession, tenant_id: UUID) -> list[Product]:
    """Active products whose stock is at/below their ``min_stock_level``."""
    return list((await db.execute(
        select(Product).where(
            Product.tenant_id == tenant_id,
            Product.is_active.is_(True),
            Product.min_stock_level.is_not(None),
            and_(
                Product.stock.is_not(None),
                Product.stock <= Product.min_stock_level,
            ),
        ).order_by(Product.stock.asc())
    )).scalars().all())
