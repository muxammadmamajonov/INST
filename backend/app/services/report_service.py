"""Tabular report generation as CSV or XLSX, scoped to a single tenant.

Security: every query in this module takes a `tenant_id` and uses it as the
sole filter. There is no "all tenants" mode — callers must pass an explicit
tenant_id, which comes from the JWT principal at the endpoint layer.
"""
from __future__ import annotations

import csv
import io
import uuid
from datetime import datetime
from typing import Iterable, Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.installments import Installment, InstallmentSchedule
from app.models.payments import ClientPayment
from app.models.tenant import Client


# ── public collectors ────────────────────────────────────────────────────
async def installments_rows(session: AsyncSession, tenant_id: uuid.UUID) -> list[dict]:
    insts = (await session.execute(
        select(Installment).where(Installment.tenant_id == tenant_id).order_by(Installment.created_at)
    )).scalars().all()
    out: list[dict] = []
    for i in insts:
        client = await session.get(Client, i.client_id)
        out.append({
            "contract_number":   i.contract_number or "",
            "client":            client.full_name if client else "",
            "phone":             client.phone if client else "",
            "product":           i.product_label or "",
            "total_payable":     float(i.total_payable),
            "paid_amount":       float(i.paid_amount),
            "remaining_amount":  float(i.remaining_amount),
            "currency":          str(i.currency.value if hasattr(i.currency, "value") else i.currency),
            "status":            str(i.status.value if hasattr(i.status, "value") else i.status),
            "created_at":        i.created_at.isoformat() if i.created_at else "",
        })
    return out


async def payments_rows(session: AsyncSession, tenant_id: uuid.UUID) -> list[dict]:
    rows = (await session.execute(
        select(ClientPayment).where(ClientPayment.tenant_id == tenant_id).order_by(ClientPayment.created_at)
    )).scalars().all()
    out: list[dict] = []
    for p in rows:
        out.append({
            "id":            str(p.id),
            "client_id":     str(p.client_id),
            "installment":   str(p.installment_id) if p.installment_id else "",
            "amount":        float(p.amount),
            "currency":      str(p.currency.value if hasattr(p.currency, "value") else p.currency),
            "method":        str(p.method.value if hasattr(p.method, "value") else p.method),
            "status":        str(p.status.value if hasattr(p.status, "value") else p.status),
            "review_reason": p.review_reason or "",
            "created_at":    p.created_at.isoformat() if p.created_at else "",
            "approved_at":   (p.reviewed_at.isoformat() if p.reviewed_at else ""),
        })
    return out


async def clients_rows(session: AsyncSession, tenant_id: uuid.UUID) -> list[dict]:
    rows = (await session.execute(
        select(Client).where(Client.tenant_id == tenant_id).order_by(Client.created_at)
    )).scalars().all()
    return [{
        "id":          str(c.id),
        "full_name":   c.full_name or "",
        "first_name":  c.first_name or "",
        "last_name":   c.last_name or "",
        "phone":       c.phone or "",
        "status":      str(c.status.value if hasattr(c.status, "value") else c.status),
        "created_at":  c.created_at.isoformat() if c.created_at else "",
    } for c in rows]


async def overdue_rows(session: AsyncSession, tenant_id: uuid.UUID) -> list[dict]:
    rows = (await session.execute(
        select(InstallmentSchedule, Installment, Client)
        .join(Installment, Installment.id == InstallmentSchedule.installment_id)
        .join(Client, Client.id == Installment.client_id)
        .where(Installment.tenant_id == tenant_id,
               InstallmentSchedule.status == "overdue")
        .order_by(InstallmentSchedule.due_date)
    )).all()
    out: list[dict] = []
    for sched, inst, client in rows:
        out.append({
            "contract_number":   inst.contract_number or "",
            "client":            client.full_name or "",
            "phone":             client.phone or "",
            "due_date":          sched.due_date.isoformat(),
            "amount":            float(sched.amount) - float(sched.paid_amount),
            "currency":          str(inst.currency.value if hasattr(inst.currency, "value") else inst.currency),
            "days_late":         (datetime.utcnow().date() - sched.due_date).days,
        })
    return out


# ── serialization ────────────────────────────────────────────────────────
def to_csv(rows: Sequence[dict], headers: Sequence[tuple[str, str]]) -> bytes:
    """`headers` is list of (column_key, header_label) pairs."""
    buf = io.StringIO()
    writer = csv.writer(buf, dialect="excel")
    writer.writerow([h for _, h in headers])
    for r in rows:
        writer.writerow([r.get(k, "") for k, _ in headers])
    return buf.getvalue().encode("utf-8-sig")  # BOM helps Excel detect UTF-8


def to_xlsx(rows: Sequence[dict], headers: Sequence[tuple[str, str]], sheet_name: str = "Report") -> bytes:
    """Lazy-import openpyxl so the module loads even if it's missing in tests."""
    from openpyxl import Workbook
    from openpyxl.styles import Font

    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name[:31]  # Excel sheet name limit
    bold = Font(bold=True)
    for col, (_, label) in enumerate(headers, start=1):
        c = ws.cell(row=1, column=col, value=label)
        c.font = bold
    for ridx, r in enumerate(rows, start=2):
        for col, (key, _) in enumerate(headers, start=1):
            ws.cell(row=ridx, column=col, value=r.get(key, ""))
    # autosize-ish: cap at 50 chars
    for col_idx, (key, _) in enumerate(headers, start=1):
        width = min(50, max(12, max((len(str(r.get(key, ""))) for r in rows), default=12) + 2))
        ws.column_dimensions[ws.cell(row=1, column=col_idx).column_letter].width = width

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# ── header packs (i18n via lang) ─────────────────────────────────────────
def headers_installments(lang: str = "uz") -> list[tuple[str, str]]:
    L = {
        "uz": dict(contract_number="Shartnoma", client="Mijoz", phone="Telefon", product="Mahsulot",
                   total_payable="Jami to'lanadigan", paid_amount="To'langan", remaining_amount="Qoldiq",
                   currency="Valyuta", status="Holat", created_at="Yaratilgan"),
        "ru": dict(contract_number="Договор", client="Клиент", phone="Телефон", product="Товар",
                   total_payable="К оплате", paid_amount="Оплачено", remaining_amount="Остаток",
                   currency="Валюта", status="Статус", created_at="Создан"),
    }[lang if lang in ("uz", "ru") else "uz"]
    return list(L.items())


def headers_payments(lang: str = "uz") -> list[tuple[str, str]]:
    L = {
        "uz": dict(id="ID", client_id="Mijoz", installment="Nasiya", amount="Summa", currency="Valyuta",
                   method="Usul", status="Holat", review_reason="Sabab", created_at="Yaratilgan", approved_at="Tasdiqlangan"),
        "ru": dict(id="ID", client_id="Клиент", installment="Рассрочка", amount="Сумма", currency="Валюта",
                   method="Способ", status="Статус", review_reason="Причина", created_at="Создан", approved_at="Подтверждён"),
    }[lang if lang in ("uz", "ru") else "uz"]
    return list(L.items())


def headers_clients(lang: str = "uz") -> list[tuple[str, str]]:
    L = {
        "uz": dict(id="ID", full_name="To'liq ism", first_name="Ism", last_name="Familiya", phone="Telefon", status="Holat", created_at="Yaratilgan"),
        "ru": dict(id="ID", full_name="ФИО", first_name="Имя", last_name="Фамилия", phone="Телефон", status="Статус", created_at="Создан"),
    }[lang if lang in ("uz", "ru") else "uz"]
    return list(L.items())


def headers_overdue(lang: str = "uz") -> list[tuple[str, str]]:
    L = {
        "uz": dict(contract_number="Shartnoma", client="Mijoz", phone="Telefon", due_date="Muddat",
                   amount="Summa", currency="Valyuta", days_late="Kechikkan kun"),
        "ru": dict(contract_number="Договор", client="Клиент", phone="Телефон", due_date="Срок",
                   amount="Сумма", currency="Валюта", days_late="Дней просрочки"),
    }[lang if lang in ("uz", "ru") else "uz"]
    return list(L.items())
