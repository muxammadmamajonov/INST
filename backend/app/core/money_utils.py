"""Centralized money rounding logic to ensure consistency across all calculations.

All division and multiplication of money amounts must use ROUND_HALF_UP
to avoid financial loss from accumulated rounding errors.

Example:
    ✓ Correct: 10 / 3 * 3 = 10.00 (using round_amount)
    ✗ Wrong: 10 / 3 * 3 = 9.99 (without proper rounding)
"""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

__all__ = [
    "round_amount",
    "split_amount",
    "verify_split_sum",
]


def round_amount(value: Decimal | int | float | str) -> Decimal:
    """Round a money amount using ROUND_HALF_UP (banker's preferred method).

    Args:
        value: The amount to round (typically a division result).

    Returns:
        Decimal rounded to 2 decimal places using ROUND_HALF_UP.

    Example:
        >>> round_amount("12.345")
        Decimal('12.35')
        >>> round_amount(Decimal("10") / Decimal("3"))
        Decimal('3.33')
    """
    try:
        d = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as e:
        raise ValueError(f"Cannot convert {value!r} to Decimal") from e

    return d.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def split_amount(
    total: Decimal | int | float | str,
    parts: int,
) -> list[Decimal]:
    """Split an amount into equal parts using consistent rounding.

    Ensures that sum(split_amount(...)) == total, accounting for rounding
    by placing any remainder in the last part.

    Args:
        total: The total amount to split.
        parts: Number of equal parts.

    Returns:
        List of Decimal amounts that sum to total.

    Example:
        >>> split_amount("10.00", 3)
        [Decimal('3.33'), Decimal('3.33'), Decimal('3.34')]
        >>> sum(split_amount("10.00", 3)) == Decimal("10.00")
        True

    Raises:
        ValueError: If parts <= 0 or total cannot be converted to Decimal.
    """
    if parts <= 0:
        raise ValueError(f"parts must be > 0, got {parts}")

    total_d = round_amount(total)

    if parts == 1:
        return [total_d]

    # Calculate base amount per part
    per_part = round_amount(total_d / Decimal(parts))

    # Build list with all parts equal to per_part, except possibly the last
    result = [per_part] * parts

    # Calculate what we've allocated
    allocated = per_part * Decimal(parts)

    # Adjust last part to ensure exact sum
    remainder = total_d - allocated
    result[-1] = round_amount(result[-1] + remainder)

    return result


def verify_split_sum(amounts: list[Decimal] | list[int], expected_total: Decimal | int | float | str) -> bool:
    """Verify that a list of amounts sums to the expected total.

    Useful for sanity-checking split calculations before committing to database.

    Args:
        amounts: List of Decimal amounts.
        expected_total: The expected sum.

    Returns:
        True if sum(amounts) == expected_total, False otherwise.

    Example:
        >>> amounts = split_amount("100.00", 3)
        >>> verify_split_sum(amounts, "100.00")
        True
    """
    total = sum(round_amount(a) for a in amounts)
    expected = round_amount(expected_total)
    return total == expected
