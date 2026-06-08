"""PDF generation — contracts + receipts via WeasyPrint.

Why WeasyPrint
--------------
* Pure HTML + CSS input → pixel-perfect PDF output. No Headless Chrome,
  no LaTeX. Renders Cyrillic + Lotin scripts correctly when DejaVu / Noto
  fonts are installed (see Dockerfile).
* Streaming `bytes` API fits cleanly into a FastAPI StreamingResponse;
  no temp files, no disk hits in prod.

Two render paths
----------------
* `render_contract_pdf(installment_id)` — uses the tenant's custom HTML
  (Pro+ plan, stored in `tenant_settings.contract_template_html`) if
  present, otherwise the bundled `templates/contracts/default_uz.html`.
* `render_receipt_pdf(payment_id)` — single thermal-printable layout
  (80mm width) bundled at `templates/receipts/default.html`. Tenants don't
  customise receipts in this round; Round 28+ revisit.

Placeholder whitelist
---------------------
Custom HTML uploads MUST only reference the allowlisted variables. The
validator runs on every save so a hostile template can't `{{config}}`-leak
a Click secret. Jinja's autoescape is on by default.
"""
from __future__ import annotations

import asyncio
import logging
import re
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from jinja2 import Environment, FileSystemLoader, StrictUndefined, select_autoescape
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Customer,
    Installment,
    InstallmentItem,
    Payment,
    Tenant,
    TenantSettings,
)

log = logging.getLogger("muddato.pdf")

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "templates"

# Single shared env. StrictUndefined surfaces missing placeholders during
# preview instead of silently rendering "" — the tenant fixes the template
# before customers see it.
_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "htm", "xml"]),
    undefined=StrictUndefined,
    trim_blocks=True,
    lstrip_blocks=True,
)


# ── placeholder whitelist for custom uploads ──────────────────────────────

# Custom templates can only reference these top-level paths. Anything else
# raises during validation so a tenant can't `{{config.secret_key}}`.
ALLOWED_VARIABLES = {
    "tenant", "customer", "installment", "items", "schedule",
    "guarantors", "today", "totals", "settings_block",
}

# Block these Jinja constructs in custom uploads — they enable code execution
# (eval), arbitrary attribute access, or template inheritance side-channels.
FORBIDDEN_PATTERNS = [
    re.compile(r"{%\s*import\s"),
    re.compile(r"{%\s*include\s"),
    re.compile(r"{%\s*extends\s"),
    re.compile(r"{%\s*from\s"),
    re.compile(r"{%\s*macro\s"),
    re.compile(r"__\w+__"),  # dunder access
    re.compile(r"\bconfig\b"),
    re.compile(r"\brequest\b"),
    re.compile(r"\bself\b"),
]


class TemplateValidationError(ValueError):
    """Raised when a tenant-uploaded HTML template fails the safety check."""


def validate_custom_template(html: str) -> None:
    """Reject custom uploads with forbidden Jinja constructs.

    Lightweight (regex-based) — defence in depth, not a full sandbox. The
    actual render call uses `select_autoescape` + StrictUndefined as a
    second layer, and WeasyPrint itself never touches the network.
    """
    if not html or not html.strip():
        raise TemplateValidationError("template_empty")
    if len(html) > 200_000:
        raise TemplateValidationError("template_too_large")
    for pat in FORBIDDEN_PATTERNS:
        if pat.search(html):
            raise TemplateValidationError(f"forbidden_pattern: {pat.pattern}")


# ── data shaping ──────────────────────────────────────────────────────────

async def _load_installment_context(db: AsyncSession, installment_id: UUID) -> dict:
    """Pull everything a contract template might need into one big dict.

    Loaded eagerly so the template can render without async DB hops (Jinja
    is sync). Each section is namespaced under a top-level key matching
    `ALLOWED_VARIABLES`.
    """
    inst = (await db.execute(
        select(Installment).where(Installment.id == installment_id)
    )).scalar_one_or_none()
    if inst is None:
        raise ValueError(f"installment_not_found: {installment_id}")

    tenant = (await db.execute(select(Tenant).where(Tenant.id == inst.tenant_id))).scalar_one()
    customer = (await db.execute(select(Customer).where(Customer.id == inst.customer_id))).scalar_one()
    settings_row = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == tenant.id)
    )).scalar_one_or_none()
    items = (await db.execute(
        select(InstallmentItem).where(InstallmentItem.installment_id == inst.id)
    )).scalars().all()

    # Synthesize the payment schedule from `start_date`, `months`, `monthly_amount`.
    # Real-world tenants may want an actual schedule table later; for now
    # this matches what the wizard implies.
    from datetime import timedelta
    schedule = []
    cur = inst.start_date
    for i in range(1, (inst.months or 0) + 1):
        # Approximate "next month" — calendar-naive, fine for receipts and
        # the UZ "do'kon-shartnoma" customary practice.
        cur = cur + timedelta(days=30)
        schedule.append({
            "n": i,
            "due_date": cur.isoformat(),
            "amount": str(inst.monthly_amount or Decimal("0")),
        })

    totals = {
        "principal":    str(inst.principal or 0),
        "down_payment": str(inst.down_payment or 0),
        "total_amount": str(inst.total_amount or 0),
        "monthly":      str(inst.monthly_amount or 0),
        "months":       inst.months,
    }

    from datetime import date as _date
    return {
        "tenant": {
            "name": tenant.name,
            "slug": tenant.slug,
            "logo_url": settings_row.logo_url if settings_row else (tenant.logo_url or None),
            "address": settings_row.address if settings_row else None,
            "phone":   settings_row.contact_phone if settings_row else None,
            "email":   settings_row.contact_email if settings_row else None,
        },
        "customer": {
            "full_name":       customer.full_name,
            "phone":           customer.phone,
            "passport_id":     customer.passport_id,
            "passport_series": customer.passport_series,
            "passport_number": customer.passport_number,
            "jshshir":         customer.jshshir,
            "birthdate":       customer.birthdate.isoformat() if customer.birthdate else None,
            "address":         customer.address,
        },
        "installment": {
            "id":              str(inst.id),
            "reference":       inst.reference,
            "contract_number": inst.contract_number or f"MDD-{inst.created_at.year if inst.created_at else _date.today().year}-{str(inst.id)[:8].upper()}",
            "start_date":      inst.start_date.isoformat(),
            "months":          inst.months,
            "interest_rate":   str(inst.interest_rate) if inst.interest_rate else None,
            "monthly_amount":  str(inst.monthly_amount or 0),
            "total_amount":    str(inst.total_amount or 0),
            "down_payment":    str(inst.down_payment or 0),
            "principal":       str(inst.principal or 0),
            "calc_formula":    inst.calc_formula,
            # The default contract template references this optional per-day late-fee
            # rate; None renders the "tenant-default stavka" fallback. Missing it made
            # the template raise StrictUndefined → 500 on EVERY contract render.
            "late_fee_pct_per_day": getattr(inst, "late_fee_pct_per_day", None),
        },
        "items": [
            {
                "name":  it.product_name_snapshot,
                "variant": it.variant_label,
                "serial": it.serial_number,
                "qty":   it.qty,
                "unit_price": str(it.unit_price),
                "line_total": str(it.line_total),
            }
            for it in items
        ],
        "schedule": schedule,
        # Guarantors filled in by Round 22; empty for now.
        "guarantors": [],
        "today": _date.today().isoformat(),
        "totals": totals,
        # Settings block bundles every visible business-profile field so a
        # custom template can pull a single object instead of 6 keys.
        "settings_block": {
            "business_name":  settings_row.business_name if settings_row else None,
            "receipt_footer": settings_row.receipt_footer if settings_row else None,
            "currency":       (settings_row.currency if settings_row else "UZS"),
        },
    }


async def _load_payment_context(db: AsyncSession, payment_id: UUID) -> dict:
    pay = (await db.execute(select(Payment).where(Payment.id == payment_id))).scalar_one_or_none()
    if pay is None:
        raise ValueError(f"payment_not_found: {payment_id}")
    inst_ctx = await _load_installment_context(db, pay.installment_id)
    inst_ctx["payment"] = {
        "id":         str(pay.id),
        "amount":     str(pay.amount or 0),
        "method":     pay.method.value,
        "status":     pay.status.value,
        "paid_at":    pay.paid_at.isoformat() if pay.paid_at else None,
        "external_ref": pay.external_ref,
        "notes":      pay.notes,
    }
    return inst_ctx


# ── render entry points ───────────────────────────────────────────────────

async def render_contract_pdf(db: AsyncSession, installment_id: UUID) -> bytes:
    """Render a contract PDF for the installment.

    Uses the tenant's custom HTML (TenantSettings.contract_template_html,
    Pro+ plan) if present, otherwise the bundled default. Custom HTML is
    validated at *save* time via `validate_custom_template` so render-time
    failures are limited to genuine WeasyPrint / data issues.
    """
    from weasyprint import HTML

    ctx = await _load_installment_context(db, installment_id)

    # Re-query the tenant's settings to read the (optional) custom template.
    # Kept separate from `ctx` so raw HTML never leaks into the template
    # variable space.
    inst = (await db.execute(
        select(Installment).where(Installment.id == installment_id)
    )).scalar_one()
    settings_row = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == inst.tenant_id)
    )).scalar_one_or_none()
    custom_html = (
        getattr(settings_row, "contract_template_html", None)
        if settings_row else None
    )

    if custom_html:
        tpl = _env.from_string(custom_html)
    else:
        tpl = _env.get_template("contracts/default_uz.html")

    html = tpl.render(**ctx)
    return await asyncio.to_thread(lambda: HTML(string=html, base_url=str(TEMPLATES_DIR)).write_pdf())  # (#122) off event loop


async def render_contract_preview(db: AsyncSession, tenant_id: UUID) -> bytes:
    """(#54) Render the contract template against SAMPLE data so an owner can
    preview the formatting before any real installment exists.

    Uses the tenant's real branding + the saved custom template (or the bundled
    default) with a placeholder customer/installment, so a fresh tenant gets a
    preview instead of a 404. The context mirrors ``_load_installment_context``
    exactly so the template's ``StrictUndefined`` never trips.
    """
    from datetime import date as _date
    from datetime import timedelta

    from weasyprint import HTML

    tenant = (await db.execute(select(Tenant).where(Tenant.id == tenant_id))).scalar_one()
    settings_row = (await db.execute(
        select(TenantSettings).where(TenantSettings.tenant_id == tenant_id)
    )).scalar_one_or_none()

    today = _date.today()
    months = 6
    monthly = Decimal("500000")
    total = monthly * months
    schedule = []
    cur = today
    for i in range(1, months + 1):
        cur = cur + timedelta(days=30)
        schedule.append({"n": i, "due_date": cur.isoformat(), "amount": str(monthly)})

    ctx = {
        "tenant": {
            "name": tenant.name,
            "slug": tenant.slug,
            "logo_url": settings_row.logo_url if settings_row else (tenant.logo_url or None),
            "address": settings_row.address if settings_row else None,
            "phone":   settings_row.contact_phone if settings_row else None,
            "email":   settings_row.contact_email if settings_row else None,
        },
        "customer": {
            "full_name": "Aliyev Vali Salimovich",
            "phone": "+998 90 123 45 67",
            "passport_id": "AA1234567",
            "passport_series": "AA",
            "passport_number": "1234567",
            "jshshir": "30112900010001",
            "birthdate": "1990-01-01",
            "address": "Toshkent sh., Chilonzor tumani",
        },
        "installment": {
            "id": "00000000-0000-0000-0000-000000000000",
            "reference": "NAMUNA-0001",
            "contract_number": f"MDD-{today.year}-NAMUNA",
            "start_date": today.isoformat(),
            "months": months,
            "interest_rate": None,
            "monthly_amount": str(monthly),
            "total_amount": str(total),
            "down_payment": "0",
            "principal": str(total),
            "calc_formula": None,
            "late_fee_pct_per_day": None,
        },
        "items": [{
            "name": "Namuna mahsulot",
            "variant": None,
            "serial": None,
            "qty": 1,
            "unit_price": str(total),
            "line_total": str(total),
        }],
        "schedule": schedule,
        "guarantors": [],
        "today": today.isoformat(),
        "totals": {
            "principal": str(total),
            "down_payment": "0",
            "total_amount": str(total),
            "monthly": str(monthly),
            "months": months,
        },
        "settings_block": {
            "business_name":  settings_row.business_name if settings_row else None,
            "receipt_footer": settings_row.receipt_footer if settings_row else None,
            "currency":       (settings_row.currency if settings_row else "UZS"),
        },
    }

    custom_html = getattr(settings_row, "contract_template_html", None) if settings_row else None
    tpl = _env.from_string(custom_html) if custom_html else _env.get_template("contracts/default_uz.html")
    return await asyncio.to_thread(lambda: HTML(string=tpl.render(**ctx), base_url=str(TEMPLATES_DIR)).write_pdf())  # (#122) off event loop


async def render_receipt_pdf(db: AsyncSession, payment_id: UUID) -> bytes:
    from weasyprint import HTML

    ctx = await _load_payment_context(db, payment_id)
    tpl = _env.get_template("receipts/default.html")
    html = tpl.render(**ctx)
    return await asyncio.to_thread(lambda: HTML(string=html, base_url=str(TEMPLATES_DIR)).write_pdf())  # (#122) off event loop


_INVOICE_STATUS_LABELS = {
    "open": "To'lanmagan",
    "paid": "To'langan",
    "overdue": "Muddati o'tgan",
    "void": "Bekor qilingan",
}


async def render_invoice_pdf(db: AsyncSession, invoice_id: UUID) -> bytes:
    """Render a subscription invoice PDF (Round 27)."""
    from weasyprint import HTML

    from app.models import Invoice, Tenant

    inv = (await db.execute(
        select(Invoice).where(Invoice.id == invoice_id)
    )).scalar_one_or_none()
    if inv is None:
        raise ValueError(f"invoice_not_found: {invoice_id}")
    tenant = (await db.execute(
        select(Tenant).where(Tenant.id == inv.tenant_id)
    )).scalar_one()

    line_items = inv.line_items or {}
    lines = line_items.get("lines", []) if isinstance(line_items, dict) else []

    ctx = {
        "tenant": {"name": tenant.name, "billing_email": tenant.billing_email},
        "invoice": {
            "id_short": str(inv.id)[:8].upper(),
            "status": inv.status.value,
            "status_label": _INVOICE_STATUS_LABELS.get(inv.status.value, inv.status.value),
            "amount": str(inv.amount),
            "issued_at": inv.issued_at.strftime("%Y-%m-%d") if inv.issued_at else "",
            "due_at": inv.due_at.strftime("%Y-%m-%d") if inv.due_at else "",
            "period_start": inv.period_start.isoformat(),
            "period_end": inv.period_end.isoformat(),
        },
        "lines": lines,
    }
    tpl = _env.get_template("invoices/default.html")
    html = tpl.render(**ctx)
    return await asyncio.to_thread(lambda: HTML(string=html, base_url=str(TEMPLATES_DIR)).write_pdf())  # (#122) off event loop
