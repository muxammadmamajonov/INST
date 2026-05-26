"""Declarative base + shared column mixins."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class UUIDPkMixin:
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)


class IntPkMixin:
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)


def tenant_fk(nullable: bool = False, index: bool = True) -> Mapped[uuid.UUID]:
    """Standard tenant_id foreign key used by every tenant-scoped table.

    Core multi-tenancy rule: every tenant-scoped table carries this column and
    every tenant-scoped query MUST filter on it (enforced in the service/repo
    layer + API tenant-context dependency).
    """
    return mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"),
        nullable=nullable,
        index=index,
    )
