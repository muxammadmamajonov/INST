"""Shared model mixins and column helpers."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID, uuid4

from sqlalchemy import BigInteger, DateTime, Numeric, String, func
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

# ---- column type aliases ----------------------------------------------------

uuid_pk = Annotated[
    UUID,
    mapped_column(PgUUID(as_uuid=True), primary_key=True, default=uuid4),
]
uuid_fk = Annotated[UUID, mapped_column(PgUUID(as_uuid=True))]

money = Annotated[Decimal, mapped_column(Numeric(14, 2), default=Decimal("0"))]
# Nullable, timezone-aware event timestamp. The app always writes UTC-aware
# datetimes; a naive column makes asyncpg reject the bind. Use this for every
# *_at event column so the whole schema is consistently tz-aware.
dt_aware = Annotated[datetime | None, mapped_column(DateTime(timezone=True))]
text_short = Annotated[str, mapped_column(String(120))]
slug_t = Annotated[str, mapped_column(String(64))]
phone_t = Annotated[str | None, mapped_column(String(32))]


# ---- mixins -----------------------------------------------------------------

class TimestampMixin:
    """`created_at` / `updated_at` columns kept in UTC."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


# (#100) No SoftDeleteMixin: Muddato deliberately does NOT soft-delete. Financial
# history is preserved by FK ondelete=RESTRICT on payments/installments + status
# flags (Customer.status, *.is_active), not a deleted_at column. The mixin was
# unused dead code implying a `WHERE deleted_at IS NULL` filter no table supports.


# ---- common types used by several models -----------------------------------

telegram_id_t = Annotated[int | None, mapped_column(BigInteger, index=True, unique=False)]

__all__ = (
    "TimestampMixin",
    "dt_aware",
    "money",
    "phone_t",
    "slug_t",
    "telegram_id_t",
    "text_short",
    "uuid_fk",
    "uuid_pk",
)
