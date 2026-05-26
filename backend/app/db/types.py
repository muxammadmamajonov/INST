"""Portable column types (Postgres-native, with fallbacks for SQLite tests)."""
from __future__ import annotations

from decimal import Decimal

from sqlalchemy import JSON, Numeric
from sqlalchemy.dialects.postgresql import JSONB as PG_JSONB

# JSONB on Postgres, plain JSON elsewhere (e.g. sqlite in unit tests).
JSONB = JSON().with_variant(PG_JSONB(), "postgresql")

# Money: fixed-precision decimal. We store an explicit `currency` next to it.
Money = Numeric(18, 2)

ZERO = Decimal("0")
