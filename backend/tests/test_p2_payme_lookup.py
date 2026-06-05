"""#84 — the Payme webhook tenant lookup is an O(1) blind-index probe, not a scan.

DB-free: blind_index is deterministic / keyed / domain-separated; the model has
the indexed column; and the webhook queries by the blind index with no per-row
decrypt loop.
"""
from __future__ import annotations

import inspect


def test_blind_index_is_deterministic_keyed_and_domain_separated() -> None:
    from app.core.crypto import blind_index

    a = blind_index("super-secret", context="payme_secret")
    assert a == blind_index("super-secret", context="payme_secret")   # deterministic
    assert a != blind_index("super-secret", context="other")          # domain-separated
    assert a != blind_index("different-secret", context="payme_secret")  # value-bound
    assert len(a) == 64 and all(c in "0123456789abcdef" for c in a)   # sha256 hex


def test_payme_settings_has_indexed_blind_index_column() -> None:
    from app.models import TenantSettings

    assert TenantSettings.__table__.c.payme_secret_bidx.index is True


def test_payme_lookup_uses_index_not_full_scan() -> None:
    from app.api.webhooks.payme import _tenant_settings_by_payme_secret

    src = inspect.getsource(_tenant_settings_by_payme_secret)
    assert "payme_secret_bidx ==" in src   # indexed equality lookup
    assert "blind_index(" in src
    assert "for s in rows" not in src       # no per-row decrypt loop
