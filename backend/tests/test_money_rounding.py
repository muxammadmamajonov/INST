"""Test suite for centralized money rounding logic (#747 fix).

Verifies that Decimal.ROUND_HALF_UP is used consistently across all
money calculations, preventing financial loss from rounding errors.
"""
import pytest
from decimal import Decimal

from app.core.money_utils import (
    round_amount,
    split_amount,
    verify_split_sum,
)


class TestRoundAmount:
    """Test basic rounding with ROUND_HALF_UP."""

    def test_round_amount_basic(self) -> None:
        """Basic rounding of money amounts."""
        assert round_amount("12.345") == Decimal("12.35")
        assert round_amount("12.344") == Decimal("12.34")

    def test_round_amount_from_division(self) -> None:
        """Rounding after division (common operation)."""
        # 10 / 3 = 3.333... → 3.33
        result = round_amount(Decimal("10") / Decimal("3"))
        assert result == Decimal("3.33")

    def test_round_amount_half_up(self) -> None:
        """Verify ROUND_HALF_UP behavior (0.5 rounds up)."""
        # 12.345 rounds to 12.35 (5 rounds up)
        assert round_amount("12.345") == Decimal("12.35")
        # 12.335 rounds to 12.34 (5 rounds up)
        assert round_amount("12.335") == Decimal("12.34")

    def test_round_amount_zero(self) -> None:
        """Rounding zero."""
        assert round_amount("0") == Decimal("0.00")
        assert round_amount(0) == Decimal("0.00")

    def test_round_amount_large_numbers(self) -> None:
        """Rounding larger amounts."""
        assert round_amount("999999.999") == Decimal("1000000.00")
        assert round_amount("1234567.895") == Decimal("1234567.90")

    def test_round_amount_accepts_multiple_types(self) -> None:
        """Rounding accepts str, int, float, Decimal."""
        assert round_amount("10.5") == Decimal("10.50")
        assert round_amount(10.5) == Decimal("10.50")
        assert round_amount(Decimal("10.5")) == Decimal("10.50")
        assert round_amount(10) == Decimal("10.00")

    def test_round_amount_invalid_input(self) -> None:
        """Invalid inputs raise ValueError."""
        with pytest.raises(ValueError):
            round_amount("not_a_number")
        with pytest.raises(ValueError):
            round_amount(None)


class TestSplitAmount:
    """Test splitting amounts into equal parts with rounding preservation."""

    def test_split_exact_division(self) -> None:
        """Split evenly when possible."""
        result = split_amount("12.00", 3)
        assert result == [Decimal("4.00"), Decimal("4.00"), Decimal("4.00")]
        assert sum(result) == Decimal("12.00")

    def test_split_with_remainder(self) -> None:
        """Remainder placed in last part."""
        result = split_amount("10.00", 3)
        assert result == [Decimal("3.33"), Decimal("3.33"), Decimal("3.34")]
        assert sum(result) == Decimal("10.00")

    def test_split_sum_equals_total(self) -> None:
        """Critical: sum of split amounts always equals total."""
        total = Decimal("100.00")
        for parts in range(1, 20):
            result = split_amount(total, parts)
            assert sum(result) == total, f"split_amount({total}, {parts}) sum mismatch"
            assert len(result) == parts

    def test_split_single_part(self) -> None:
        """Splitting into 1 part returns the amount unchanged."""
        assert split_amount("99.99", 1) == [Decimal("99.99")]

    def test_split_many_parts(self) -> None:
        """Split into many parts preserves sum."""
        result = split_amount("1.00", 100)
        assert len(result) == 100
        assert sum(result) == Decimal("1.00")

    def test_split_invalid_parts(self) -> None:
        """Invalid part counts raise ValueError."""
        with pytest.raises(ValueError):
            split_amount("10.00", 0)
        with pytest.raises(ValueError):
            split_amount("10.00", -1)

    def test_split_large_amount(self) -> None:
        """Splitting large amounts."""
        result = split_amount("999999.99", 7)
        assert sum(result) == Decimal("999999.99")


class TestVerifySplitSum:
    """Test split sum verification."""

    def test_verify_split_sum_correct(self) -> None:
        """Correct sums verify as True."""
        amounts = split_amount("10.00", 3)
        assert verify_split_sum(amounts, "10.00") is True

    def test_verify_split_sum_incorrect(self) -> None:
        """Incorrect sums verify as False."""
        amounts = [Decimal("3.00"), Decimal("3.00"), Decimal("3.00")]
        assert verify_split_sum(amounts, "10.00") is False

    def test_verify_split_sum_rounding_tolerant(self) -> None:
        """Verification uses same rounding as split_amount."""
        amounts = split_amount("10.00", 3)
        # Verify with string input (should be rounded same way)
        assert verify_split_sum(amounts, "10.000") is True


class TestMoneyPathConsistency:
    """Integration tests verifying the critical constraint:
    sum of parts * count of parts == total (within rounding)"""

    def test_financial_loss_prevented(self) -> None:
        """Verify 10 / 3 * 3 = 10.00 (no loss)."""
        # Split 10 into 3 parts
        parts = split_amount("10.00", 3)
        # Verify sum
        total = sum(parts)
        assert total == Decimal("10.00")
        # This is the key guarantee: no financial loss accumulates

    def test_invoice_total_consistency(self) -> None:
        """Simulate an invoice with line-item rounding."""
        line_items = [
            Decimal("123.456"),  # Should round to 123.46
            Decimal("234.567"),  # Should round to 234.57
            Decimal("345.678"),  # Should round to 345.68
        ]
        rounded_items = [round_amount(item) for item in line_items]
        total = sum(rounded_items)
        assert total == Decimal("703.71")

    def test_installment_split_consistency(self) -> None:
        """Simulate splitting a subscription amount across installments."""
        subscription_amount = Decimal("1000.00")
        num_installments = 12

        installment_amounts = split_amount(subscription_amount, num_installments)

        # All amounts are valid 2-decimal Decimals
        for amount in installment_amounts:
            assert amount == round_amount(amount)

        # Sum is exact
        assert sum(installment_amounts) == subscription_amount
