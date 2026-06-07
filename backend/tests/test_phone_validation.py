"""(#136) The shared UZ-phone validator: reject garbage on the auth/claim/demo
paths while accepting all common formats and preserving the caller's value."""
from __future__ import annotations

import pytest
from pydantic import BaseModel, ValidationError

from app.core.validators import UzPhone, UzPhoneOpt


class _Required(BaseModel):
    phone: UzPhone


class _Optional(BaseModel):
    phone: UzPhoneOpt = None


def test_valid_uz_phones_pass_and_keep_their_format() -> None:
    for p in ("+998901234567", "998901234567", "+998 90 123 45 67", "901234567"):
        assert _Required(phone=p).phone == p  # validate-only: value preserved


def test_garbage_phones_are_rejected() -> None:
    for bad in ("abc", "12345", "+1 555 0100", "99890"):
        with pytest.raises(ValidationError):
            _Required(phone=bad)


def test_optional_allows_empty_or_missing() -> None:
    assert _Optional().phone is None
    assert _Optional(phone=None).phone is None
    assert _Optional(phone="").phone == ""
