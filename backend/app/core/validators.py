"""Shared Pydantic field validators (#136)."""
from __future__ import annotations

from typing import Annotated

from pydantic import AfterValidator


def _uz_phone(v: str | None) -> str | None:
    """Reject a phone that isn't a valid Uzbek number, while keeping the caller's
    formatting (we validate, not rewrite). None/empty pass through — the field's
    own required-ness is enforced separately. Reuses the SMS normalizer, which
    accepts +998…, 998…, and bare 9-digit local forms, so only genuine garbage
    is rejected (low signup/claim-funnel risk)."""
    if v is None or not str(v).strip():
        return v
    from app.services.sms_eskiz import normalize_uz_phone
    if normalize_uz_phone(v) is None:
        raise ValueError("phone must be a valid Uzbek number, e.g. +998901234567")
    return v


#: Required UZ phone (still combine with Field(min_length=…) as needed).
UzPhone = Annotated[str, AfterValidator(_uz_phone)]
#: Optional UZ phone.
UzPhoneOpt = Annotated[str | None, AfterValidator(_uz_phone)]
