"""Constructor (platform) bot — inline, callback-driven UX. Thin handlers."""
from __future__ import annotations

import uuid as _uuid
from decimal import Decimal, InvalidOperation

from aiogram import F, Router
from aiogram.filters import CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from sqlalchemy import select

from app.bot.common.receipts import extract_receipt
from app.bot.keyboards import (
    back_menu,
    cancel_kb,
    constructor_menu,
    platform_review_kb,
    success_panel_kb,
)
from app.bot.states import ConstructorPay, DemoCreate, PlatformApprove
from app.core.config import settings
from app.core.enums import FileKind, TenantStatus
from app.core.logging import get_logger
from app.db.session import session_scope
from app.models.platform import Plan, PlatformCard, PlatformPayment, Tenant
from app.services import file_service, platform_payment_service, settings_service, telegram_service, tenant_service
from app.services.errors import ConflictError, DomainError

log = get_logger("bot.constructor")
router = Router(name="constructor")

WELCOME = (
    "👋 <b>Nasiya Bot Konstruktori</b>\n\n"
    "O'z biznesingiz uchun Telegram nasiya botini bir necha qadamda yarating.\n"
    "Quyidagi menyudan tanlang 👇"
)


# ---------------------------------------------------------------- helpers
async def _show_home(message: Message, edit: bool = False):
    if edit:
        try:
            await message.edit_text(WELCOME, reply_markup=constructor_menu())
            return
        except Exception:
            pass
    await message.answer(WELCOME, reply_markup=constructor_menu())


# ---------------------------------------------------------------- start
@router.message(CommandStart())
async def start(message: Message, state: FSMContext):
    await state.clear()
    await _show_home(message)


@router.callback_query(F.data == "menu:home")
async def go_home(call: CallbackQuery, state: FSMContext):
    await state.clear()
    await _show_home(call.message, edit=True)
    await call.answer()


@router.callback_query(F.data == "cancel")
async def cancel(call: CallbackQuery, state: FSMContext):
    await state.clear()
    await _show_home(call.message, edit=True)
    await call.answer("Bekor qilindi")


# ---------------------------------------------------------------- plans
def _plan_card(plan: Plan, plans: list[Plan]) -> tuple[str, InlineKeyboardMarkup]:
    text = (
        f"💎 <b>{plan.name}</b>\n\n"
        f"💵 Narx: <b>{int(plan.price):,} {plan.currency}</b> / {plan.billing_period_days} kun\n"
        f"👥 Mijozlar: {plan.client_limit or '∞'}\n"
        f"📦 Mahsulotlar: {plan.product_limit or '∞'}\n"
        f"📨 E'lonlar (broadcast): {'✅' if plan.broadcast_enabled else '—'}\n"
        f"📣 Platforma reklamasi: {'✅' if plan.platform_ads_enabled else '—'}\n"
    )
    if plan.description:
        text += f"\n<i>{plan.description}</i>\n"
    text += "\nBoshqa tarifni ko'rish uchun tugmani bosing 👇"

    rows: list[list[InlineKeyboardButton]] = []
    row: list[InlineKeyboardButton] = []
    for p in plans:
        label = ("✅ " if p.id == plan.id else "") + p.name
        row.append(InlineKeyboardButton(text=label, callback_data=f"plan:{p.id}"))
        if len(row) == 2:
            rows.append(row)
            row = []
    if row:
        rows.append(row)
    rows.append([InlineKeyboardButton(text="⬅️ Ortga", callback_data="menu:home")])
    return text, InlineKeyboardMarkup(inline_keyboard=rows)


@router.callback_query(F.data == "menu:plans")
async def show_plans(call: CallbackQuery):
    async with session_scope() as session:
        plans = list((await session.execute(
            select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.sort_order, Plan.price)
        )).scalars())
    if not plans:
        await call.message.edit_text("Hozircha faol tariflar yo'q.", reply_markup=back_menu())
        return await call.answer()
    text, kb = _plan_card(plans[0], plans)
    await call.message.edit_text(text, reply_markup=kb)
    await call.answer()


@router.callback_query(F.data.startswith("plan:"))
async def view_plan(call: CallbackQuery):
    plan_id = call.data.split(":")[1]
    async with session_scope() as session:
        plans = list((await session.execute(
            select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.sort_order, Plan.price)
        )).scalars())
        chosen = next((p for p in plans if str(p.id) == plan_id), None)
    if not chosen:
        return await call.answer("Topilmadi", show_alert=True)
    text, kb = _plan_card(chosen, plans)
    try:
        await call.message.edit_text(text, reply_markup=kb)
    except Exception:
        pass
    await call.answer()


# ---------------------------------------------------------------- support
@router.callback_query(F.data == "menu:support")
async def support(call: CallbackQuery):
    async with session_scope() as session:
        username = await settings_service.get_setting(session, "platform_support_username", "")
    text = f"🆘 Yordam: @{username}" if username else "🆘 Yordam manzili sozlanmagan."
    await call.message.edit_text(text, reply_markup=back_menu())
    await call.answer()


# ---------------------------------------------------------------- demo FSM
@router.callback_query(F.data == "menu:demo")
async def demo_start(call: CallbackQuery, state: FSMContext):
    await state.set_state(DemoCreate.business_name)
    await call.message.edit_text(
        "🤖 <b>Demo bot yaratish</b>\n\n1️⃣ Biznesingiz nomini kiriting:", reply_markup=cancel_kb()
    )
    await call.answer()


@router.message(DemoCreate.business_name)
async def demo_name(message: Message, state: FSMContext):
    await state.update_data(business_name=(message.text or "").strip())
    await state.set_state(DemoCreate.bot_token)
    await message.answer(
        "2️⃣ Endi bot <b>tokenini</b> yuboring.\n\n"
        "🤖 <b>Token qanday olinadi:</b>\n"
        "1. Telegramda <a href=\"https://t.me/BotFather\">@BotFather</a> ni oching\n"
        "2. <code>/newbot</code> buyrug'ini yuboring\n"
        "3. Bot uchun nom kiriting (masalan: <i>Mening Do'konim</i>)\n"
        "4. Username kiriting — oxiri <b>bot</b> bilan tugashi shart "
        "(masalan: <i>mening_dokonim_bot</i>)\n"
        "5. BotFather sizga tokenni beradi: <code>123456789:AAE...</code>\n"
        "6. O'sha tokenni nusxalab shu yerga yuboring 👇",
        reply_markup=cancel_kb(),
        disable_web_page_preview=True,
    )


@router.message(DemoCreate.bot_token)
async def demo_token(message: Message, state: FSMContext):
    data = await state.get_data()
    token = (message.text or "").strip()
    wait = await message.answer("⏳ Token tekshirilmoqda...")
    async with session_scope() as session:
        plan = (await session.execute(
            select(Plan).where(Plan.is_active.is_(True), Plan.demo_available.is_(True)).order_by(Plan.price)
        )).scalars().first()
        try:
            tenant = await tenant_service.create_tenant_from_token(
                session,
                business_name=data.get("business_name", "Mening biznesim"),
                bot_token=token,
                owner_telegram_id=message.from_user.id,
                owner_full_name=message.from_user.full_name,
                plan=plan,
                as_demo=True,
            )
        except telegram_service.TelegramError:
            await wait.edit_text(
                "❌ Token noto'g'ri.\n\n@BotFather orqali to'g'ri token oling va qaytadan yuboring.",
                reply_markup=cancel_kb(),
            )
            return
        except ConflictError as exc:
            await wait.edit_text(f"⚠️ {exc.message}", reply_markup=cancel_kb())
            return
        except DomainError as exc:
            await wait.edit_text(f"❌ {exc.message}", reply_markup=cancel_kb())
            return
        days = (tenant.demo_expires_at - tenant.demo_started_at).days if tenant.demo_expires_at else 1
        username = tenant.bot_username
    await state.clear()
    await wait.edit_text(
        f"✅ <b>Demo bot tayyor!</b>\n\n"
        f"🤖 Bot: @{username}\n⏱ Demo muddati: {days} kun\n\n"
        f"Endi botingizni mijozlaringizga ulashing yoki boshqaruv panelini oching 👇",
        reply_markup=success_panel_kb(),
    )


# ---------------------------------------------------------------- my bots
@router.callback_query(F.data == "menu:mybots")
async def my_bots(call: CallbackQuery):
    async with session_scope() as session:
        tenants = list((await session.execute(
            select(Tenant).where(
                Tenant.owner_telegram_id == call.from_user.id, Tenant.status != TenantStatus.DELETED,
            ).order_by(Tenant.created_at.desc())
        )).scalars())
    if not tenants:
        await call.message.edit_text("Sizda hali bot yo'q.\n«🤖 Demo bot yaratish» tugmasini bosing.", reply_markup=back_menu())
        return await call.answer()
    lines = ["💼 <b>Mening botlarim</b>\n"]
    for t in tenants:
        emoji = {"active": "🟢", "demo_active": "🔵", "suspended": "🟠", "blocked": "🔴", "unlimited": "🟣"}.get(str(t.status), "⚪️")
        lines.append(f"{emoji} <b>{t.business_name}</b> — @{t.bot_username or '—'}\n   Balans: {int(t.balance):,} {t.billing_currency} · {t.status}")
    await call.message.edit_text("\n".join(lines), reply_markup=back_menu())
    await call.answer()


# ---------------------------------------------------------------- payment FSM
@router.callback_query(F.data == "menu:pay")
async def pay_pick_tenant(call: CallbackQuery, state: FSMContext):
    async with session_scope() as session:
        tenants = list((await session.execute(
            select(Tenant).where(
                Tenant.owner_telegram_id == call.from_user.id, Tenant.status != TenantStatus.DELETED,
            ).order_by(Tenant.created_at.desc())
        )).scalars())
    if not tenants:
        await call.message.edit_text("Avval demo bot yarating.", reply_markup=back_menu())
        return await call.answer()
    if len(tenants) == 1:
        return await _pay_show_cards(call, state, tenants[0].id)
    rows = [[InlineKeyboardButton(text=f"💼 {t.business_name}", callback_data=f"pay:{t.id}")] for t in tenants]
    rows.append([InlineKeyboardButton(text="⬅️ Ortga", callback_data="menu:home")])
    await call.message.edit_text("Qaysi bot uchun to'lov qilasiz?", reply_markup=InlineKeyboardMarkup(inline_keyboard=rows))
    await call.answer()


@router.callback_query(F.data.startswith("pay:"))
async def pay_chosen(call: CallbackQuery, state: FSMContext):
    tenant_id = _uuid.UUID(call.data.split(":")[1])
    await _pay_show_cards(call, state, tenant_id)


async def _pay_show_cards(call: CallbackQuery, state: FSMContext, tenant_id: _uuid.UUID):
    async with session_scope() as session:
        cards = list((await session.execute(
            select(PlatformCard).where(PlatformCard.is_active.is_(True)).order_by(PlatformCard.sort_order)
        )).scalars())
    if not cards:
        await call.message.edit_text("To'lov kartalari sozlanmagan. Admin bilan bog'laning.", reply_markup=back_menu())
        return await call.answer()
    card_lines = "\n".join(f"💳 <code>•••• {c.card_last4 or '****'}</code> {c.card_holder or ''} ({c.bank or c.currency})" for c in cards)
    await state.set_state(ConstructorPay.waiting_receipt)
    await state.update_data(tenant_id=str(tenant_id))
    await call.message.edit_text(
        f"💳 <b>To'lov</b>\n\nQuyidagi kartaga to'lov qiling:\n{card_lines}\n\n"
        f"So'ng <b>chek</b>ni (rasm yoki PDF) shu yerga yuboring 👇",
        reply_markup=cancel_kb(),
    )
    await call.answer()


@router.message(ConstructorPay.waiting_receipt, F.photo | F.document)
async def pay_receipt(message: Message, state: FSMContext):
    receipt = extract_receipt(message)
    if not receipt:
        await message.answer("❌ Faqat JPG, PNG yoki PDF qabul qilinadi.", reply_markup=cancel_kb())
        return
    data = await state.get_data()
    async with session_scope() as session:
        try:
            await file_service.validate_receipt(session, mime_type=receipt.mime_type, filename=receipt.filename,
                                                file_size=receipt.size, is_photo=receipt.is_photo)
        except Exception:
            await message.answer("❌ Faqat JPG, PNG yoki PDF qabul qilinadi.", reply_markup=cancel_kb())
            return
        tenant_id = _uuid.UUID(data["tenant_id"])
        f = await file_service.create_file_record(
            session, kind=FileKind.RECEIPT, tenant_id=tenant_id,
            telegram_file_id=receipt.telegram_file_id, telegram_file_unique_id=receipt.telegram_file_unique_id,
            mime_type=receipt.mime_type, original_filename=receipt.filename, file_size=receipt.size,
            uploaded_by_type="tenant_admin", uploaded_by_id=str(message.from_user.id))
        payment = await platform_payment_service.create_payment(
            session, tenant_id=tenant_id, submitted_by_telegram_id=message.from_user.id, receipt_file_id=f.id)
        tenant = await session.get(Tenant, tenant_id)
        payment_id, biz = str(payment.id), tenant.business_name
    await state.clear()
    await message.answer("✅ Chek qabul qilindi. Tasdiqlashni kuting.", reply_markup=constructor_menu())

    admin_chat = settings.admin_chat_id
    if admin_chat:
        caption = f"🧾 <b>Yangi to'lov</b>\nBiznes: <b>{biz}</b>\nKimdan: {message.from_user.full_name} (id {message.from_user.id})"
        try:
            if receipt.is_photo:
                await message.bot.send_photo(admin_chat, receipt.telegram_file_id, caption=caption, reply_markup=platform_review_kb(payment_id))
            else:
                await message.bot.send_document(admin_chat, receipt.telegram_file_id, caption=caption, reply_markup=platform_review_kb(payment_id))
        except Exception as exc:  # pragma: no cover
            log.warning("forward payment to admin failed: %s", exc)


# ---------------------------------------------------------------- platform approval
@router.callback_query(F.data.startswith("pp:approve:"))
async def pp_approve(call: CallbackQuery, state: FSMContext):
    await state.set_state(PlatformApprove.waiting_amount)
    await state.update_data(payment_id=call.data.split(":")[-1])
    await call.message.reply("💰 Qabul qilingan summani kiriting (faqat raqam):")
    await call.answer()


@router.message(PlatformApprove.waiting_amount)
async def pp_amount(message: Message, state: FSMContext):
    data = await state.get_data()
    try:
        amount = Decimal((message.text or "").replace(" ", "").replace(",", ""))
    except (InvalidOperation, AttributeError):
        return await message.answer("❌ Noto'g'ri summa. Raqam kiriting:")
    async with session_scope() as session:
        payment = await session.get(PlatformPayment, _uuid.UUID(data["payment_id"]))
        if not payment:
            await state.clear()
            return await message.answer("To'lov topilmadi.")
        try:
            payment = await platform_payment_service.approve_payment(session, payment, amount=amount, actor_id=str(message.from_user.id))
        except DomainError as exc:
            await state.clear()
            return await message.answer(f"❌ {exc.message}")
        tenant = await session.get(Tenant, payment.tenant_id)
        owner_tg, balance, currency = payment.submitted_by_telegram_id, tenant.balance, tenant.billing_currency
    await state.clear()
    await message.answer(f"✅ Tasdiqlandi: {int(amount):,}. Yangi balans: {int(balance):,} {currency}")
    if owner_tg:
        try:
            await message.bot.send_message(owner_tg, f"✅ To'lovingiz tasdiqlandi: {int(amount):,} {currency}.\nBalans: {int(balance):,} {currency}")
        except Exception:
            pass


@router.callback_query(F.data.startswith("pp:reject:"))
async def pp_reject(call: CallbackQuery, state: FSMContext):
    await state.set_state(PlatformApprove.waiting_reason)
    await state.update_data(payment_id=call.data.split(":")[-1])
    await call.message.reply("✍️ Rad etish sababini kiriting:")
    await call.answer()


@router.message(PlatformApprove.waiting_reason)
async def pp_reason(message: Message, state: FSMContext):
    data = await state.get_data()
    async with session_scope() as session:
        payment = await session.get(PlatformPayment, _uuid.UUID(data["payment_id"]))
        if not payment:
            await state.clear()
            return await message.answer("To'lov topilmadi.")
        try:
            payment = await platform_payment_service.reject_payment(session, payment, reason=message.text or "-", actor_id=str(message.from_user.id))
        except DomainError as exc:
            await state.clear()
            return await message.answer(f"❌ {exc.message}")
        owner_tg = payment.submitted_by_telegram_id
    await state.clear()
    await message.answer("❌ Rad etildi.")
    if owner_tg:
        try:
            await message.bot.send_message(owner_tg, f"❌ To'lovingiz rad etildi.\nSabab: {message.text or '-'}")
        except Exception:
            pass
