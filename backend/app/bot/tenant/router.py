"""Tenant bot — end-client + tenant-admin. Inline UX. Thin handlers.

`tenant_id` / `tenant` / `lang` injected by TenantContextMiddleware.
"""
from __future__ import annotations

import uuid
from decimal import Decimal, InvalidOperation

from aiogram import F, Router
from aiogram.filters import CommandObject, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message
from sqlalchemy import select

from app.bot.common.receipts import extract_receipt
from app.bot.keyboards import (
    admin_panel_kb,
    client_back,
    client_menu,
    client_payment_review_kb,
    payment_method_kb,
)
from app.bot.states import AdminReject, ClientPay
from app.core.enums import FileKind, InstallmentStatus, PaymentMethod, ScheduleStatus
from app.core.i18n import t
from app.core.logging import get_logger
from app.db.session import session_scope
from app.models.installments import Installment, InstallmentSchedule
from app.models.payments import ClientPayment
from app.models.tenant import Client, TenantAdmin, TenantSettings
from app.services import file_service, installment_service, invite_service, payment_service
from app.services.errors import DomainError

log = get_logger("bot.tenant")
router = Router(name="tenant")


async def _client(session, tenant_id: uuid.UUID, tg_id: int) -> Client | None:
    return await session.scalar(select(Client).where(Client.tenant_id == tenant_id, Client.telegram_id == tg_id))


async def _admin(session, tenant_id: uuid.UUID, tg_id: int) -> TenantAdmin | None:
    return await session.scalar(select(TenantAdmin).where(
        TenantAdmin.tenant_id == tenant_id, TenantAdmin.telegram_id == tg_id, TenantAdmin.is_active.is_(True)))


async def _notify_admins(bot, session, tenant_id: uuid.UUID, text: str, kb=None) -> None:
    admins = list((await session.execute(select(TenantAdmin).where(
        TenantAdmin.tenant_id == tenant_id, TenantAdmin.telegram_id.is_not(None), TenantAdmin.is_active.is_(True))
    )).scalars())
    for a in admins:
        try:
            await bot.send_message(a.telegram_id, text, reply_markup=kb)
        except Exception:
            pass


async def _show_client_home(target: Message, tenant_id: uuid.UUID, name: str, lang: str = "uz", edit: bool = False):
    text = f"👋 Xush kelibsiz, <b>{name}</b>!\nQuyidagilardan birini tanlang 👇"
    kb = client_menu(str(tenant_id), lang)
    if edit:
        try:
            return await target.edit_text(text, reply_markup=kb)
        except Exception:
            pass
    await target.answer(text, reply_markup=kb)


# ---------------------------------------------------------------- start
@router.message(CommandStart(deep_link=True))
async def start_with_token(message: Message, command: CommandObject, state: FSMContext, tenant_id: uuid.UUID, lang: str = "uz"):
    await state.clear()
    token = (command.args or "").strip()
    async with session_scope() as session:
        # Admin opening their own bot -> show admin entry.
        admin = await _admin(session, tenant_id, message.from_user.id)
        if admin:
            kb = admin_panel_kb(str(tenant_id))
            await message.answer("👨‍💼 <b>Admin rejimi</b>\nBoshqaruv panelini oching:", reply_markup=kb)
            return
        try:
            client = await invite_service.consume_token(
                session, tenant_id=tenant_id, token=token,
                telegram_id=message.from_user.id, telegram_username=message.from_user.username)
            name = client.full_name
        except DomainError:
            await message.answer("❌ Profilingiz topilmadi. Sotuvchi yuborgan havoladan foydalaning yoki admin bilan bog'laning.")
            return
    await _show_client_home(message, tenant_id, name, lang)


@router.message(CommandStart())
async def start_plain(message: Message, state: FSMContext, tenant_id: uuid.UUID, lang: str = "uz"):
    await state.clear()
    async with session_scope() as session:
        admin = await _admin(session, tenant_id, message.from_user.id)
        if admin:
            await message.answer("👨‍💼 <b>Admin rejimi</b>\nBoshqaruv panelini oching:", reply_markup=admin_panel_kb(str(tenant_id)))
            return
        client = await _client(session, tenant_id, message.from_user.id)
        name = client.full_name if client else None
    if not client:
        await message.answer("❌ Profilingiz topilmadi. Sotuvchi yuborgan havoladan foydalaning yoki admin bilan bog'laning.")
        return
    await _show_client_home(message, tenant_id, name, lang)


@router.callback_query(F.data == "cli:home")
async def cli_home(call: CallbackQuery, state: FSMContext, tenant_id: uuid.UUID, lang: str = "uz"):
    await state.clear()
    async with session_scope() as session:
        client = await _client(session, tenant_id, call.from_user.id)
    name = client.full_name if client else call.from_user.full_name
    await _show_client_home(call.message, tenant_id, name, edit=True)
    await call.answer()


# ---------------------------------------------------------------- views
@router.callback_query(F.data == "cli:installments")
async def my_installments(call: CallbackQuery, tenant_id: uuid.UUID, lang: str = "uz"):
    async with session_scope() as session:
        client = await _client(session, tenant_id, call.from_user.id)
        rows = list((await session.execute(select(Installment).where(
            Installment.tenant_id == tenant_id, Installment.client_id == client.id,
            Installment.status.in_([InstallmentStatus.ACTIVE, InstallmentStatus.OVERDUE]))
        )).scalars()) if client else []
    if not rows:
        await call.message.edit_text("Faol nasiyangiz yo'q.", reply_markup=client_back(lang))
        return await call.answer()
    lines = ["📦 <b>Nasiyalarim</b>\n"]
    for i in rows:
        lines.append(f"• <b>{i.product_label or 'Nasiya'}</b>\n   Qolgan: {int(i.remaining_amount):,} / {int(i.total_payable):,} {i.currency}")
    await call.message.edit_text("\n".join(lines), reply_markup=client_back(lang))
    await call.answer()


@router.callback_query(F.data == "cli:next")
async def next_payment(call: CallbackQuery, tenant_id: uuid.UUID, lang: str = "uz"):
    async with session_scope() as session:
        client = await _client(session, tenant_id, call.from_user.id)
        row = await session.scalar(
            select(InstallmentSchedule).join(Installment, Installment.id == InstallmentSchedule.installment_id)
            .where(Installment.tenant_id == tenant_id, Installment.client_id == client.id,
                   InstallmentSchedule.status.in_([ScheduleStatus.PENDING, ScheduleStatus.PARTIAL, ScheduleStatus.OVERDUE]))
            .order_by(InstallmentSchedule.due_date).limit(1)
        ) if client else None
        currency = (await session.get(Installment, row.installment_id)).currency if row else None
    if not row:
        await call.message.edit_text("Faol to'lovingiz yo'q.", reply_markup=client_back(lang))
        return await call.answer()
    due = Decimal(str(row.amount)) - Decimal(str(row.paid_amount))
    await call.message.edit_text(f"⏭ <b>Keyingi to'lov</b>\n\n💰 {int(due):,} {currency}\n📅 {row.due_date.isoformat()}", reply_markup=client_back(lang))
    await call.answer()


@router.callback_query(F.data == "cli:history")
async def history(call: CallbackQuery, tenant_id: uuid.UUID, lang: str = "uz"):
    async with session_scope() as session:
        client = await _client(session, tenant_id, call.from_user.id)
        rows = list((await session.execute(select(ClientPayment).where(
            ClientPayment.tenant_id == tenant_id, ClientPayment.client_id == client.id)
            .order_by(ClientPayment.created_at.desc()).limit(15))).scalars()) if client else []
    if not rows:
        await call.message.edit_text("Tarix bo'sh.", reply_markup=client_back(lang))
        return await call.answer()
    emoji = {"approved": "✅", "pending": "⏳", "rejected": "❌", "cancelled": "🚫"}
    lines = ["🧾 <b>To'lovlar tarixi</b>\n"] + [
        f"{emoji.get(str(p.status), '•')} {p.created_at:%d.%m.%Y} — {int(p.amount):,} {p.currency}" for p in rows]
    await call.message.edit_text("\n".join(lines), reply_markup=client_back(lang))
    await call.answer()


@router.callback_query(F.data == "cli:contact")
async def contact_admin(call: CallbackQuery, tenant_id: uuid.UUID, lang: str = "uz"):
    async with session_scope() as session:
        st = await session.scalar(select(TenantSettings).where(TenantSettings.tenant_id == tenant_id))
    contact = st.support_contact if st else None
    await call.message.edit_text(f"🆘 Admin: {contact}" if contact else "🆘 Admin manzili sozlanmagan.", reply_markup=client_back(lang))
    await call.answer()


# ---------------------------------------------------------------- pay flow
@router.callback_query(F.data == "cli:pay")
async def pay_start(call: CallbackQuery, state: FSMContext, tenant_id: uuid.UUID, lang: str = "uz"):
    async with session_scope() as session:
        client = await _client(session, tenant_id, call.from_user.id)
        rows = list((await session.execute(select(Installment).where(
            Installment.tenant_id == tenant_id, Installment.client_id == client.id,
            Installment.status.in_([InstallmentStatus.ACTIVE, InstallmentStatus.OVERDUE]))
        )).scalars()) if client else []
    if not rows:
        await call.message.edit_text("Faol nasiyangiz yo'q.", reply_markup=client_back(lang))
        return await call.answer()
    chosen = rows[0]
    await state.set_state(ClientPay.enter_amount)
    await state.update_data(installment_id=str(chosen.id), currency=str(chosen.currency), client_id=str(chosen.client_id))
    await call.message.edit_text("💳 <b>To'lov</b>\n\nTo'lov summasini kiriting:", reply_markup=client_back(lang))
    await call.answer()


@router.message(ClientPay.enter_amount)
async def pay_amount(message: Message, state: FSMContext):
    try:
        amount = Decimal((message.text or "").replace(" ", "").replace(",", ""))
        if amount <= 0:
            raise InvalidOperation
    except InvalidOperation:
        return await message.answer("❌ Noto'g'ri summa. Raqam kiriting:")
    await state.update_data(amount=str(amount))
    await state.set_state(ClientPay.choose_method)
    await message.answer(t("cli.pay.choose_method", lang), reply_markup=payment_method_kb(lang))


@router.callback_query(ClientPay.choose_method, F.data.startswith("paym:"))
async def pay_method(call: CallbackQuery, state: FSMContext, tenant_id: uuid.UUID, lang: str = "uz"):
    method = call.data.split(":")[1]
    await state.update_data(method=method)
    if method == "card":
        await state.set_state(ClientPay.waiting_receipt)
        await call.message.edit_text("Chekni (rasm yoki PDF) yuboring 👇")
        return await call.answer()
    await _finalize(call.message, state, tenant_id, receipt=None, payer_tg=call.from_user.id)
    await call.answer()


@router.message(ClientPay.waiting_receipt, F.photo | F.document)
async def pay_receipt(message: Message, state: FSMContext, tenant_id: uuid.UUID, lang: str = "uz"):
    receipt = extract_receipt(message)
    if not receipt:
        return await message.answer("❌ Faqat JPG, PNG yoki PDF qabul qilinadi.")
    await _finalize(message, state, tenant_id, receipt=receipt, payer_tg=message.from_user.id)


async def _finalize(target: Message, state: FSMContext, tenant_id: uuid.UUID, *, receipt, payer_tg: int):
    data = await state.get_data()
    async with session_scope() as session:
        receipt_file_id = None
        if receipt:
            try:
                await file_service.validate_receipt(session, mime_type=receipt.mime_type, filename=receipt.filename,
                                                    file_size=receipt.size, is_photo=receipt.is_photo)
            except Exception:
                return await target.answer("❌ Faqat JPG, PNG yoki PDF qabul qilinadi.")
            f = await file_service.create_file_record(
                session, kind=FileKind.RECEIPT, tenant_id=tenant_id, telegram_file_id=receipt.telegram_file_id,
                telegram_file_unique_id=receipt.telegram_file_unique_id, mime_type=receipt.mime_type,
                original_filename=receipt.filename, file_size=receipt.size, uploaded_by_type="client", uploaded_by_id=str(payer_tg))
            receipt_file_id = f.id
        try:
            payment = await payment_service.create_payment(
                session, tenant_id, client_id=uuid.UUID(data["client_id"]), installment_id=uuid.UUID(data["installment_id"]),
                amount=Decimal(data["amount"]), method=PaymentMethod(data.get("method", "cash")),
                receipt_file_id=receipt_file_id, submitted_via="bot", submitted_by_telegram_id=payer_tg)
        except DomainError as exc:
            return await target.answer(f"❌ {exc.message}")
        await _notify_admins(target.bot, session, tenant_id,
                             f"🧾 Yangi to'lov: {int(payment.amount):,} {payment.currency} ({payment.method})\nMijoz tg: {payer_tg}",
                             kb=client_payment_review_kb(str(payment.id)))
    await state.clear()
    await target.answer("✅ To'lov yuborildi. Admin tasdiqlashini kuting.", reply_markup=client_menu(str(tenant_id), lang))


# ---------------------------------------------------------------- admin review
@router.callback_query(F.data.startswith("cp:approve:"))
async def cp_approve(call: CallbackQuery, tenant_id: uuid.UUID, lang: str = "uz"):
    async with session_scope() as session:
        admin = await _admin(session, tenant_id, call.from_user.id)
        if not admin:
            return await call.answer(t("common.no_permission", lang), show_alert=True)
        payment = await session.get(ClientPayment, uuid.UUID(call.data.split(":")[-1]))
        if not payment or payment.tenant_id != tenant_id:
            return await call.answer(t("common.not_found", lang), show_alert=True)
        try:
            payment, inst = await payment_service.approve_payment(session, payment, admin_id=str(admin.id))
        except DomainError as exc:
            return await call.answer(exc.message, show_alert=True)
        remaining = int(inst.remaining_amount) if inst else "-"
        nxt = await installment_service.next_due_row(session, inst) if inst else None
        due = nxt.due_date.isoformat() if nxt else "-"
        payer, amount, currency = payment.submitted_by_telegram_id, int(payment.amount), payment.currency
    await call.message.edit_text(f"✅ Tasdiqlandi: {amount:,} {currency}")
    if payer:
        try:
            await call.bot.send_message(payer, f"✅ To'lov tasdiqlandi: {amount:,} {currency}\nQolgan: {remaining:,} {currency}\nKeyingi muddat: {due}")
        except Exception:
            pass
    await call.answer()


@router.callback_query(F.data.startswith("cp:reject:"))
async def cp_reject(call: CallbackQuery, state: FSMContext, tenant_id: uuid.UUID, lang: str = "uz"):
    async with session_scope() as session:
        admin = await _admin(session, tenant_id, call.from_user.id)
    if not admin:
        return await call.answer(t("common.no_permission", lang), show_alert=True)
    await state.set_state(AdminReject.waiting_reason)
    await state.update_data(payment_id=call.data.split(":")[-1])
    await call.message.reply("✍️ Rad etish sababini kiriting:")
    await call.answer()


@router.message(AdminReject.waiting_reason)
async def cp_reason(message: Message, state: FSMContext, tenant_id: uuid.UUID, lang: str = "uz"):
    data = await state.get_data()
    async with session_scope() as session:
        admin = await _admin(session, tenant_id, message.from_user.id)
        if not admin:
            await state.clear()
            return
        payment = await session.get(ClientPayment, uuid.UUID(data["payment_id"]))
        if not payment or payment.tenant_id != tenant_id:
            await state.clear()
            return await message.answer(t("common.not_found", lang))
        try:
            payment = await payment_service.reject_payment(session, payment, reason=message.text or "-", admin_id=str(admin.id))
        except DomainError as exc:
            await state.clear()
            return await message.answer(f"❌ {exc.message}")
        payer = payment.submitted_by_telegram_id
    await state.clear()
    await message.answer("❌ Rad etildi")
    if payer:
        try:
            await message.bot.send_message(payer, f"❌ To'lov rad etildi.\nSabab: {message.text or '-'}")
        except Exception:
            pass
