"""Contract numbering + agreement text rendering.

Quest 1 — Sequential MUD-YYYY-NNNNNN per (tenant, year).
Quest 2 — Render a human-readable agreement text snapshot stored on the
          installment row at creation time. Snapshot semantics: the text
          never changes even if tenant settings later change.

The number is generated atomically via Postgres UPSERT with `RETURNING`:
    INSERT INTO installment_counters (tenant_id, year, last_seq)
    VALUES (..., 1)
    ON CONFLICT (tenant_id, year)
    DO UPDATE SET last_seq = installment_counters.last_seq + 1
    RETURNING last_seq;

This is race-safe: each transaction sees its own newly assigned `last_seq`
without a SELECT-then-UPDATE window. A unique partial index on
`installments(contract_number) WHERE NOT NULL` guards against accidental
duplicates from manual SQL.
"""
from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.installments import Installment
from app.models.ops import InstallmentCounter

PREFIX = "MUD"


async def assign_contract_number(session: AsyncSession, installment: Installment) -> str:
    """Atomically allocate the next sequence number for (tenant, year)
    and write it to `installment.contract_number`. Idempotent — if the
    installment already has a number, returns it unchanged."""
    if installment.contract_number:
        return installment.contract_number
    year = (installment.created_at or datetime.now(tz=timezone.utc)).year
    stmt = (
        pg_insert(InstallmentCounter)
        .values(tenant_id=installment.tenant_id, year=year, last_seq=1)
        .on_conflict_do_update(
            index_elements=[InstallmentCounter.tenant_id, InstallmentCounter.year],
            set_={"last_seq": InstallmentCounter.__table__.c.last_seq + 1},
        )
        .returning(InstallmentCounter.last_seq)
    )
    seq = (await session.execute(stmt)).scalar_one()
    installment.contract_number = f"{PREFIX}-{year}-{int(seq):06d}"
    return installment.contract_number


# ── agreement text ───────────────────────────────────────────────────────
_AGREEMENT_TEMPLATE_UZ = (
    "📄 NASIYA SHARTNOMASI\n\n"
    "Raqam: {contract_number}\n"
    "Sana: {date}\n\n"
    "Mahsulot: {product}\n"
    "Umumiy summa: {total} {cur}\n"
    "Boshlang'ich to'lov: {down} {cur}\n"
    "Qoldiq: {principal} {cur}\n"
    "Ustama: {markup} {cur}\n"
    "Jami to'lanadigan: {payable} {cur}\n"
    "Muddat: {periods} ta to'lov ({freq})\n"
    "Birinchi to'lov: {first}\n\n"
    "To'lov jadvali:\n{schedule}\n\n"
    "Mijoz ushbu shartlar bilan tanishib chiqdi va roziligini bildiradi.\n"
    "«✅ Roziman» tugmasini bosib, mijoz shartnomani tasdiqlaydi."
)
_AGREEMENT_TEMPLATE_RU = (
    "📄 ДОГОВОР РАССРОЧКИ\n\n"
    "Номер: {contract_number}\n"
    "Дата: {date}\n\n"
    "Товар: {product}\n"
    "Общая сумма: {total} {cur}\n"
    "Первый взнос: {down} {cur}\n"
    "Остаток: {principal} {cur}\n"
    "Наценка: {markup} {cur}\n"
    "К оплате всего: {payable} {cur}\n"
    "Срок: {periods} платежей ({freq})\n"
    "Первый платёж: {first}\n\n"
    "График платежей:\n{schedule}\n\n"
    "Клиент ознакомился с условиями и согласен на них.\n"
    "Нажимая «✅ Согласен», клиент подтверждает договор."
)


def render_agreement_text(installment: Installment, comp=None, lang: str = "uz") -> str:
    """Snapshot rendering. `comp` may be the live calc result (preferred)
    or None — if None we read schedule from the installment relationship."""
    schedule_rows = []
    if comp is not None:
        for r in comp.schedule:
            schedule_rows.append(f"  #{r.seq}  {r.due_date.isoformat()}  {_money(r.amount)}")
    else:
        for r in (installment.schedule or []):
            schedule_rows.append(f"  #{r.seq}  {r.due_date.isoformat()}  {_money(r.amount)}")
    schedule_text = "\n".join(schedule_rows) or "—"

    tmpl = _AGREEMENT_TEMPLATE_RU if lang == "ru" else _AGREEMENT_TEMPLATE_UZ
    cur = str(installment.currency.value if hasattr(installment.currency, "value") else installment.currency)
    return tmpl.format(
        contract_number=installment.contract_number or "—",
        date=(installment.created_at or datetime.now(tz=timezone.utc)).date().isoformat(),
        product=installment.product_label or "—",
        total=_money(installment.product_price),
        down=_money(installment.down_payment),
        principal=_money(installment.principal),
        markup=_money(installment.markup),
        payable=_money(installment.total_payable),
        periods=installment.periods,
        freq=str(installment.frequency.value if hasattr(installment.frequency, "value") else installment.frequency),
        first=installment.first_payment_date.isoformat() if installment.first_payment_date else "—",
        schedule=schedule_text,
        cur=cur,
    )


def _money(d: Decimal | int | float | str | None) -> str:
    if d is None:
        return "0"
    try:
        return f"{int(round(float(d))):,}".replace(",", " ")
    except Exception:
        return str(d)


async def mark_agreement_accepted(session: AsyncSession, installment: Installment) -> None:
    """Set agreement_accepted_at on the installment. Idempotent."""
    if installment.agreement_accepted_at is None:
        installment.agreement_accepted_at = datetime.now(tz=timezone.utc)
        await session.flush()
