"""Constructor (platform) bot — inline, callback-driven UX. Thin handlers."""
from __future__ import annotations

import uuid as _uuid
from decimal import Decimal, InvalidOperation

from aiogram import F, Router
from aiogram.filters import CommandObject, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from sqlalchemy import select

from app.bot.common.receipts import extract_receipt
from app.bot.keyboards import (
    back_menu,
    bots_submenu,
    cancel_kb,
    constructor_menu,
    language_picker_kb,
    platform_review_kb,
    prefs_submenu,
    success_panel_kb,
)
from app.bot.states import ConstructorPay, DemoCreate, PlatformApprove
from app.core.config import settings
from app.core.enums import FileKind, TenantStatus
from app.core.i18n import t
from app.core.logging import get_logger
from app.db.session import session_scope
from app.models.platform import Plan, PlatformCard, PlatformPayment, Tenant
from app.services import (
    bot_prefs_service,
    file_service,
    phone_validator,
    platform_payment_service,
    referral_service,
    settings_service,
    telegram_service,
    tenant_service,
)
from app.services.errors import ConflictError, DomainError

log = get_logger("bot.constructor")
router = Router(name="constructor")


# ---------------------------------------------------------------- helpers
async def _show_home(message: Message, lang: str = "uz", edit: bool = False):
    welcome = t("ctor.welcome", lang)
    if edit:
        try:
            await message.edit_text(welcome, reply_markup=constructor_menu(lang))
            return
        except Exception:
            pass
    await message.answer(welcome, reply_markup=constructor_menu(lang))


async def _show_language_picker(message: Message, edit: bool = False):
    # Always bilingual — user hasn't picked yet.
    text = t("lang.pick.title", "uz") + "\n\n" + t("lang.pick.prompt", "uz") + "\n" + t("lang.pick.prompt", "ru")
    kb = language_picker_kb()
    if edit:
        try:
            await message.edit_text(text, reply_markup=kb)
            return
        except Exception:
            pass
    await message.answer(text, reply_markup=kb)


# ---------------------------------------------------------------- start
@router.message(CommandStart(deep_link=True))
async def start_with_payload(
    message: Message, command: CommandObject, state: FSMContext,
    lang: str = "uz", lang_picked: bool = False,
):
    """`/start ref_<code>` — attribute referral, then continue normal flow."""
    payload = (command.args or "").strip()
    if payload.startswith("ref_"):
        code = payload[4:]
        _, err = await referral_service.attribute(
            invitee_telegram_id=message.from_user.id,
            ref_code=code,
            source="bot_start",
        )
        # err is informational; we never fail the /start because of it.
        if err is None:
            await message.answer({"uz": "🎁 Taklif havolasi tan olindi.",
                                  "ru": "🎁 Реферальная ссылка принята."}.get(lang, ""))
    await state.clear()
    if not lang_picked:
        await _show_language_picker(message)
        return
    await _show_home(message, lang)


@router.message(CommandStart())
async def start(message: Message, state: FSMContext, lang: str = "uz", lang_picked: bool = False):
    await state.clear()
    if not lang_picked:
        await _show_language_picker(message)
        return
    await _show_home(message, lang)


# ---------------------------------------------------------------- language picker
@router.callback_query(F.data.startswith("lang:"))
async def lang_pick(call: CallbackQuery, state: FSMContext):
    choice = call.data.split(":", 1)[1]
    if choice == "change":
        await _show_language_picker(call.message, edit=True)
        return await call.answer()
    new_lang = await bot_prefs_service.set_language(call.from_user.id, choice)
    try:
        await call.answer(t("lang.saved", new_lang))
    except Exception:
        pass
    await _show_home(call.message, new_lang, edit=True)


@router.callback_query(F.data == "menu:home")
async def go_home(call: CallbackQuery, state: FSMContext, lang: str = "uz"):
    await state.clear()
    await _show_home(call.message, lang, edit=True)
    await call.answer()


@router.callback_query(F.data == "menu:bots")
async def show_bots_submenu(call: CallbackQuery, lang: str = "uz"):
    await call.message.edit_text(t("ctor.bots.title", lang), reply_markup=bots_submenu(lang))
    await call.answer()


@router.callback_query(F.data == "menu:prefs")
async def show_prefs_submenu(call: CallbackQuery, lang: str = "uz"):
    await call.message.edit_text(t("ctor.prefs.title", lang), reply_markup=prefs_submenu(lang))
    await call.answer()


@router.callback_query(F.data == "cancel")
async def cancel(call: CallbackQuery, state: FSMContext, lang: str = "uz"):
    await state.clear()
    await _show_home(call.message, lang, edit=True)
    await call.answer(t("ctor.cancelled", lang))


# ---------------------------------------------------------------- plans
_PLAN_LABELS = {
    "uz": {
        "price": "Narx", "clients": "Mijozlar", "products": "Mahsulotlar",
        "broadcast": "E'lonlar (broadcast)", "ads": "Platforma reklamasi",
        "switch": "Boshqa tarifni ko'rish uchun tugmani bosing 👇",
        "per_days": "kun",
    },
    "ru": {
        "price": "Цена", "clients": "Клиенты", "products": "Товары",
        "broadcast": "Рассылки (broadcast)", "ads": "Реклама платформы",
        "switch": "Нажмите на кнопку, чтобы увидеть другой тариф 👇",
        "per_days": "дн.",
    },
}


def _plan_card(plan: Plan, plans: list[Plan], lang: str = "uz") -> tuple[str, InlineKeyboardMarkup]:
    L = _PLAN_LABELS.get(lang, _PLAN_LABELS["uz"])
    text = (
        f"💎 <b>{plan.name}</b>\n\n"
        f"💵 {L['price']}: <b>{int(plan.price):,} {plan.currency}</b> / {plan.billing_period_days} {L['per_days']}\n"
        f"👥 {L['clients']}: {plan.client_limit or '∞'}\n"
        f"📦 {L['products']}: {plan.product_limit or '∞'}\n"
        f"📨 {L['broadcast']}: {'✅' if plan.broadcast_enabled else '—'}\n"
        f"📣 {L['ads']}: {'✅' if plan.platform_ads_enabled else '—'}\n"
    )
    if plan.description:
        text += f"\n<i>{plan.description}</i>\n"
    text += f"\n{L['switch']}"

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
    rows.append([InlineKeyboardButton(text="⬅️ " + t("kb.back", lang), callback_data="menu:home")])
    return text, InlineKeyboardMarkup(inline_keyboard=rows)


@router.callback_query(F.data == "menu:plans")
async def show_plans(call: CallbackQuery, lang: str = "uz"):
    async with session_scope() as session:
        plans = list((await session.execute(
            select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.sort_order, Plan.price)
        )).scalars())
    if not plans:
        await call.message.edit_text(t("ctor.no_plans", lang), reply_markup=back_menu(lang))
        return await call.answer()
    text, kb = _plan_card(plans[0], plans, lang)
    await call.message.edit_text(text, reply_markup=kb)
    await call.answer()


@router.callback_query(F.data.startswith("plan:"))
async def view_plan(call: CallbackQuery, lang: str = "uz"):
    plan_id = call.data.split(":")[1]
    async with session_scope() as session:
        plans = list((await session.execute(
            select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.sort_order, Plan.price)
        )).scalars())
        chosen = next((p for p in plans if str(p.id) == plan_id), None)
    if not chosen:
        return await call.answer(t("ctor.notfound", lang), show_alert=True)
    text, kb = _plan_card(chosen, plans, lang)
    try:
        await call.message.edit_text(text, reply_markup=kb)
    except Exception:
        pass
    await call.answer()


# ---------------------------------------------------------------- support
@router.callback_query(F.data == "menu:support")
async def support(call: CallbackQuery, lang: str = "uz"):
    async with session_scope() as session:
        username = await settings_service.get_setting(session, "platform_support_username", "")
    text = t("ctor.support.text", lang, username=username) if username else t("ctor.support.none", lang)
    await call.message.edit_text(text, reply_markup=back_menu(lang))
    await call.answer()


# ---------------------------------------------------------------- referral page
@router.callback_query(F.data == "menu:refer")
async def show_referral(call: CallbackQuery, lang: str = "uz"):
    tg_id = call.from_user.id
    summary = await referral_service.user_summary(tg_id)
    link = summary["link"]
    if not link:
        # Best-effort lazy generation — code is created at first request.
        try:
            from app.bot.dispatch import get_constructor_bot
            me = await get_constructor_bot().get_me()
            code = await referral_service.get_or_create_code(tg_id)
            link = referral_service.referral_link(me.username, code)
        except Exception as exc:
            log.warning("referral link generation failed: %s", exc)
            await call.message.edit_text(t("refer.no_link", lang), reply_markup=back_menu(lang))
            return await call.answer()
    body = t("refer.title", lang) + "\n\n" + t("refer.body", lang, link=link) + "\n\n" + \
           t("refer.stats", lang,
             pending=summary["counts"].get("pending", 0),
             approved=summary["counts"].get("approved", 0),
             rewarded=summary["counts"].get("rewarded", 0))
    await call.message.edit_text(body, reply_markup=back_menu(lang), disable_web_page_preview=True)
    await call.answer()


# ---------------------------------------------------------------- Add Bot (demo or paid)
@router.callback_query(F.data == "menu:add_bot")
async def add_bot_start(call: CallbackQuery, state: FSMContext, lang: str = "uz"):
    """Replaces the old "Demo bot" entry. Lets the user pick demo vs paid."""
    from app.bot.keyboards import bot_kind_picker_kb
    await state.update_data(lang=lang)
    await call.message.edit_text(t("ctor.kind.prompt", lang), reply_markup=bot_kind_picker_kb(lang))
    await call.answer()


@router.callback_query(F.data.startswith("addbot:"))
async def add_bot_kind(call: CallbackQuery, state: FSMContext, lang: str = "uz"):
    kind = call.data.split(":", 1)[1]
    await state.update_data(bot_kind=kind, lang=lang)
    if kind == "paid":
        # Show plans first, then user picks one to start the create flow.
        # For now we route to show_plans — the existing flow continues with
        # a paid tenant once a plan is chosen via the buttons in show_plans.
        return await show_plans(call, lang=lang)
    # demo
    await state.set_state(DemoCreate.business_name)
    text = t("ctor.demo.title", lang) + "\n\n" + t("ctor.demo.step1", lang)
    await call.message.edit_text(text, reply_markup=cancel_kb(lang))
    await call.answer()


# ---------------------------------------------------------------- demo FSM (kept name for FSM key)
@router.callback_query(F.data == "menu:demo")
async def demo_start(call: CallbackQuery, state: FSMContext, lang: str = "uz"):
    # Legacy entry point — same behavior as picking "demo" from Add Bot.
    await state.set_state(DemoCreate.business_name)
    await state.update_data(lang=lang, bot_kind="demo")
    text = t("ctor.demo.title", lang) + "\n\n" + t("ctor.demo.step1", lang)
    await call.message.edit_text(text, reply_markup=cancel_kb(lang))
    await call.answer()


_DEMO_TOKEN_HELP = {
    "uz": (
        "2️⃣ Endi bot <b>tokenini</b> yuboring.\n\n"
        "🤖 <b>Token qanday olinadi:</b>\n"
        "1. Telegramda <a href=\"https://t.me/BotFather\">@BotFather</a> ni oching\n"
        "2. <code>/newbot</code> buyrug'ini yuboring\n"
        "3. Bot uchun nom kiriting (masalan: <i>Mening Do'konim</i>)\n"
        "4. Username kiriting — oxiri <b>bot</b> bilan tugashi shart "
        "(masalan: <i>mening_dokonim_bot</i>)\n"
        "5. BotFather sizga tokenni beradi: <code>123456789:AAE...</code>\n"
        "6. O'sha tokenni nusxalab shu yerga yuboring 👇"
    ),
    "ru": (
        "2️⃣ Теперь отправьте <b>токен</b> бота.\n\n"
        "🤖 <b>Как получить токен:</b>\n"
        "1. Откройте <a href=\"https://t.me/BotFather\">@BotFather</a> в Telegram\n"
        "2. Отправьте команду <code>/newbot</code>\n"
        "3. Введите имя бота (например: <i>Мой Магазин</i>)\n"
        "4. Введите username — должен заканчиваться на <b>bot</b> "
        "(например: <i>moy_magazin_bot</i>)\n"
        "5. BotFather пришлёт токен: <code>123456789:AAE...</code>\n"
        "6. Скопируйте этот токен и пришлите сюда 👇"
    ),
}


@router.message(DemoCreate.business_name)
async def demo_name(message: Message, state: FSMContext, lang: str = "uz"):
    await state.update_data(business_name=(message.text or "").strip(), lang=lang)
    await state.set_state(DemoCreate.phone)
    await message.answer(t("ctor.demo.ask_phone", lang), reply_markup=cancel_kb(lang))


@router.message(DemoCreate.phone)
async def demo_phone(message: Message, state: FSMContext, lang: str = "uz"):
    normalized = phone_validator.normalize_uz(message.text or "")
    if not normalized:
        await message.answer(t("ctor.demo.phone_invalid", lang), reply_markup=cancel_kb(lang))
        return
    await state.update_data(phone=normalized)
    # Persist on bot_user_prefs so we can surface it in the non-tenant
    # users management screen even before they finish creating a bot.
    try:
        from app.services import bot_prefs_service
        async with session_scope() as session:
            from app.models.bot_prefs import BotUserPrefs
            row = await session.get(BotUserPrefs, message.from_user.id)
            if not row:
                row = BotUserPrefs(telegram_id=message.from_user.id, language=lang, phone=normalized,
                                   first_name=message.from_user.first_name,
                                   last_name=message.from_user.last_name,
                                   username=message.from_user.username)
                session.add(row)
            else:
                row.phone = normalized
                row.first_name = row.first_name or message.from_user.first_name
                row.last_name = row.last_name or message.from_user.last_name
                row.username = message.from_user.username
    except Exception as exc:  # noqa: BLE001
        log.warning("persist phone failed for %s: %s", message.from_user.id, exc)
    await state.set_state(DemoCreate.bot_token)
    await message.answer(
        _DEMO_TOKEN_HELP.get(lang, _DEMO_TOKEN_HELP["uz"]),
        reply_markup=cancel_kb(lang),
        disable_web_page_preview=True,
    )


@router.message(DemoCreate.bot_token)
async def demo_token(message: Message, state: FSMContext, lang: str = "uz"):
    data = await state.get_data()
    token = (message.text or "").strip()
    wait = await message.answer(t("ctor.demo.checking", lang))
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
                owner_phone=data.get("phone"),
                plan=plan,
                as_demo=(data.get("bot_kind", "demo") == "demo"),
            )
        except telegram_service.TelegramError:
            await wait.edit_text(
                t("ctor.demo.token_invalid_long", lang),
                reply_markup=cancel_kb(lang),
            )
            return
        except ConflictError as exc:
            await wait.edit_text(f"⚠️ {exc.message}", reply_markup=cancel_kb(lang))
            return
        except DomainError as exc:
            await wait.edit_text(f"❌ {exc.message}", reply_markup=cancel_kb(lang))
            return
        days = (tenant.demo_expires_at - tenant.demo_started_at).days if tenant.demo_expires_at else 1
        username = tenant.bot_username
    await state.clear()
    await wait.edit_text(
        t("ctor.demo.ready", lang, username=username, days=days),
        reply_markup=success_panel_kb(lang=lang),
    )


# ---------------------------------------------------------------- my bots
_BALANCE_LABEL = {"uz": "Balans", "ru": "Баланс"}


@router.callback_query(F.data == "menu:mybots")
async def my_bots(call: CallbackQuery, lang: str = "uz"):
    async with session_scope() as session:
        tenants = list((await session.execute(
            select(Tenant).where(
                Tenant.owner_telegram_id == call.from_user.id, Tenant.status != TenantStatus.DELETED,
            ).order_by(Tenant.created_at.desc())
        )).scalars())
    if not tenants:
        await call.message.edit_text(t("ctor.mybots.empty", lang), reply_markup=back_menu(lang))
        return await call.answer()
    bal = _BALANCE_LABEL.get(lang, "Balans")
    lines = [t("ctor.mybots.title", lang) + "\n"]
    for tn in tenants:
        emoji = {"active": "🟢", "demo_active": "🔵", "suspended": "🟠", "blocked": "🔴", "unlimited": "🟣"}.get(str(tn.status), "⚪️")
        lines.append(f"{emoji} <b>{tn.business_name}</b> — @{tn.bot_username or '—'}\n   {bal}: {int(tn.balance):,} {tn.billing_currency} · {tn.status}")
    await call.message.edit_text("\n".join(lines), reply_markup=back_menu(lang))
    await call.answer()


# ---------------------------------------------------------------- payment FSM
@router.callback_query(F.data == "menu:pay")
async def pay_pick_tenant(call: CallbackQuery, state: FSMContext, lang: str = "uz"):
    async with session_scope() as session:
        tenants = list((await session.execute(
            select(Tenant).where(
                Tenant.owner_telegram_id == call.from_user.id, Tenant.status != TenantStatus.DELETED,
            ).order_by(Tenant.created_at.desc())
        )).scalars())
    if not tenants:
        await call.message.edit_text(t("ctor.mybots.empty", lang), reply_markup=back_menu(lang))
        return await call.answer()
    if len(tenants) == 1:
        return await _pay_show_cards(call, state, tenants[0].id, lang)
    prompt = {"uz": "Qaysi bot uchun to'lov qilasiz?", "ru": "Для какого бота вы оплачиваете?"}.get(lang, "Qaysi bot uchun to'lov qilasiz?")
    rows = [[InlineKeyboardButton(text=f"💼 {tn.business_name}", callback_data=f"pay:{tn.id}")] for tn in tenants]
    rows.append([InlineKeyboardButton(text="⬅️ " + t("kb.back", lang), callback_data="menu:home")])
    await call.message.edit_text(prompt, reply_markup=InlineKeyboardMarkup(inline_keyboard=rows))
    await call.answer()


@router.callback_query(F.data.startswith("pay:"))
async def pay_chosen(call: CallbackQuery, state: FSMContext, lang: str = "uz"):
    tenant_id = _uuid.UUID(call.data.split(":")[1])
    await _pay_show_cards(call, state, tenant_id, lang)


async def _pay_show_cards(call: CallbackQuery, state: FSMContext, tenant_id: _uuid.UUID, lang: str = "uz"):
    async with session_scope() as session:
        cards = list((await session.execute(
            select(PlatformCard).where(PlatformCard.is_active.is_(True)).order_by(PlatformCard.sort_order)
        )).scalars())
    no_cards = {"uz": "To'lov kartalari sozlanmagan. Admin bilan bog'laning.",
                "ru": "Платёжные карты не настроены. Свяжитесь с админом."}.get(lang)
    if not cards:
        await call.message.edit_text(no_cards, reply_markup=back_menu(lang))
        return await call.answer()
    pay_title = {"uz": "💳 <b>To'lov</b>\n\nQuyidagi kartaga to'lov qiling:",
                 "ru": "💳 <b>Платёж</b>\n\nОплатите на следующую карту:"}.get(lang)
    pay_tail = {"uz": "So'ng <b>chek</b>ni (rasm yoki PDF) shu yerga yuboring 👇",
                "ru": "Затем пришлите <b>чек</b> (фото или PDF) сюда 👇"}.get(lang)
    card_lines = "\n".join(f"💳 <code>•••• {c.card_last4 or '****'}</code> {c.card_holder or ''} ({c.bank or c.currency})" for c in cards)
    await state.set_state(ConstructorPay.waiting_receipt)
    await state.update_data(tenant_id=str(tenant_id), lang=lang)
    await call.message.edit_text(f"{pay_title}\n{card_lines}\n\n{pay_tail}", reply_markup=cancel_kb(lang))
    await call.answer()


@router.message(ConstructorPay.waiting_receipt, F.photo | F.document)
async def pay_receipt(message: Message, state: FSMContext, lang: str = "uz"):
    receipt = extract_receipt(message)
    invalid = t("common.invalid_file", lang)
    if not receipt:
        await message.answer("❌ " + invalid, reply_markup=cancel_kb(lang))
        return
    data = await state.get_data()
    async with session_scope() as session:
        try:
            await file_service.validate_receipt(session, mime_type=receipt.mime_type, filename=receipt.filename,
                                                file_size=receipt.size, is_photo=receipt.is_photo)
        except Exception:
            await message.answer("❌ " + invalid, reply_markup=cancel_kb(lang))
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
    await message.answer("✅ " + t("ctor.pay.received", lang), reply_markup=constructor_menu(lang))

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
