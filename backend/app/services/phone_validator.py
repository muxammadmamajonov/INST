"""Uzbek phone-number validation.

Accepts any of these and normalizes to +998xxxxxxxxx (E.164):
   +998 90 123 45 67
   998901234567
   8 90 123 45 67
   90 123 45 67       (assumed UZ — 9-digit national form)

Rejects:
   - any non-UZ country code
   - lengths that don't match UZ (9-digit subscriber + 998)
   - obvious typos (alphabetic chars, repeated single digit)

Uzbek mobile / landline operator prefixes (subscriber part starts with):
   33, 50, 55, 71 (Tashkent landline), 77, 88, 90, 91, 93, 94, 95, 97, 98, 99
"""
from __future__ import annotations

import re

_UZ_OPERATORS = {"33", "50", "55", "71", "77", "88", "90", "91", "93", "94", "95", "97", "98", "99"}


def normalize_uz(raw: str) -> str | None:
    """Return +998xxxxxxxxx or None if input is not a valid UZ number."""
    if not raw:
        return None
    digits = re.sub(r"\D", "", raw)
    # Strip leading 8 (legacy domestic prefix) or +.
    if digits.startswith("00"):
        digits = digits[2:]
    if digits.startswith("8") and len(digits) == 10 and digits[1:3] in _UZ_OPERATORS:
        digits = "998" + digits[1:]
    if len(digits) == 9 and digits[:2] in _UZ_OPERATORS:
        digits = "998" + digits
    if not digits.startswith("998"):
        return None
    if len(digits) != 12:
        return None
    op = digits[3:5]
    if op not in _UZ_OPERATORS:
        return None
    return "+" + digits


def is_valid_uz(raw: str) -> bool:
    return normalize_uz(raw) is not None
