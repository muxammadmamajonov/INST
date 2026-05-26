"""DB package.

Intentionally lightweight: importing `app.db` (and therefore `app.models`)
must NOT construct the async engine or require a DB driver. Import the engine /
session factory explicitly from `app.db.session` where you actually need them.
"""
from app.db.base import Base

__all__ = ["Base"]
