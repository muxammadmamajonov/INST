"""Round 19 — PDF render smoke tests.

Exercises the pure parts of `app.services.pdf`:
  * validator rejects forbidden Jinja constructs
  * validator accepts allowlisted use
  * template files exist and parse

Full render (which hits the DB) is verified manually after deploy by
hitting `/api/tenant/installments/{id}/contract.pdf`.
"""
from __future__ import annotations

import pytest

from app.services.pdf import (
    ALLOWED_VARIABLES,
    TemplateValidationError,
    _env,
    validate_custom_template,
)


def test_allowed_variables_set_is_sane() -> None:
    expected = {
        "tenant", "customer", "installment", "items",
        "schedule", "guarantors", "today", "totals", "settings_block",
    }
    assert expected == ALLOWED_VARIABLES


def test_validator_passes_minimal_safe_template() -> None:
    validate_custom_template(
        "<!doctype html><html><body><h1>{{ tenant.name }}</h1>"
        "{% for it in items %}<p>{{ it.name }}</p>{% endfor %}</body></html>"
    )


@pytest.mark.parametrize(
    "bad",
    [
        "{% include 'whatever.html' %}",
        "{% extends 'base.html' %}",
        "{% from 'mod' import x %}",
        "{% import 'mod' as m %}",
        "{% macro foo() %}{% endmacro %}",
        "{{ config.secret_key }}",
        "{{ request.headers }}",
        "{{ self.__class__ }}",
        "{{ ''.__class__.__mro__ }}",
    ],
)
def test_validator_rejects_dangerous_constructs(bad: str) -> None:
    with pytest.raises(TemplateValidationError):
        validate_custom_template(bad)


def test_validator_rejects_empty() -> None:
    with pytest.raises(TemplateValidationError, match="template_empty"):
        validate_custom_template("")
    with pytest.raises(TemplateValidationError, match="template_empty"):
        validate_custom_template("   \n\n  ")


def test_validator_rejects_oversize() -> None:
    huge = "<p>x</p>" * 30_000  # ~240 KB
    with pytest.raises(TemplateValidationError, match="template_too_large"):
        validate_custom_template(huge)


def test_default_templates_load() -> None:
    """Both bundled templates parse without Jinja syntax errors."""
    _env.get_template("contracts/default_uz.html")
    _env.get_template("receipts/default.html")
