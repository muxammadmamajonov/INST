"""Telegram bot — primarily a launcher for the MuddatoPages WebApp."""
from __future__ import annotations

import html
import logging
from datetime import UTC, datetime
from typing import Final

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.types import (
    BotCommand,
    BotCommandScopeDefault,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    Message,
    ReplyKeyboardMarkup,
    WebAppInfo,
)
from sqlalchemy import select

from app.api.demo import consume_intent
from app.config import settings
from app.db import SessionLocal
from app.models import User
from app.services.demo_plan import get_config as get_demo_config
from app.services.onboarding import provision_tenant_from_intent
from app.services.referral import record_referral_intent

logger = logging.getLogger("muddato.bot")

WEBAPP_URL: Final[str] = settings.frontend_url.rstrip("/")

router = Router(name="muddato-bot")


def _open_webapp_keyboard(label_open: str = "Muddato'ni ochish") -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[[KeyboardButton(text=label_open, web_app=WebAppInfo(url=WEBAPP_URL))]],
        resize_keyboard=True,
        is_persistent=True,
        input_field_placeholder="Muddato'ni oching →",
    )


def _login_inline(label: str = "Hisobga kirish") -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text=label, web_app=WebAppInfo(url=f"{WEBAPP_URL}/auth/login")),
    ]])


async def _ensure_user(message: Message) -> User | None:
    """Idempotently upsert a User row for the message's sender."""
    if message.from_user is None:
        return None
    async with SessionLocal() as db:
        user = (await db.execute(select(User).where(User.telegram_id == message.from_user.id))).scalar_one_or_none()
        if user is None:
            user = User(
                telegram_id=message.from_user.id,
                telegram_username=message.from_user.username,
                first_name=message.from_user.first_name,
                last_name=message.from_user.last_name,
                locale="ru" if (message.from_user.language_code or "").startswith("ru") else "uz",
            )
            db.add(user)
        else:
            user.telegram_username = message.from_user.username
            user.first_name = message.from_user.first_name
            user.last_name = message.from_user.last_name
        user.last_seen_at = datetime.now(UTC)
        await db.commit()
        await db.refresh(user)
        return user


@router.message(CommandStart())
async def cmd_start(message: Message, command: CommandObject | None = None) -> None:
    # (#101) Escape the Telegram first_name before it goes into an HTML message.
    name = html.escape(message.from_user.first_name) if (message.from_user and message.from_user.first_name) else "do'st"
    user = await _ensure_user(message)

    # Deep-link routing: /start arg → demo / invitation / unknown.
    start_arg = command.args if command else None

    # 1) Demo trial provisioning: /start demo_<slug>
    if user and start_arg and start_arg.startswith("demo_"):
        slug = start_arg.removeprefix("demo_")
        intent = await consume_intent(slug)
        if intent is None:
            await message.answer(
                "Bu demo havola muddati o'tib ketgan yoki avval ishlatilgan.\n"
                "Yangi havola olish uchun: muddato.uz"
            )
            return
        async with SessionLocal() as db:
            db_user = (await db.execute(select(User).where(User.telegram_id == user.telegram_id))).scalar_one()
            # (#195) One source of truth for trial length — the demo_plan config; the
            # message + provisioning use the same value (was a hardcoded "7 kunlik").
            trial_days = int((await get_demo_config(db)).get("trial_days") or 14)
            try:
                tenant = await provision_tenant_from_intent(db, user=db_user, intent=intent, trial_days=trial_days)
            except ValueError:
                # (#209) Platform operators can't open a demo shop on their own account.
                await message.answer(
                    "Siz platforma administratorisiz — demo do'kon platforma hisobida ochilmaydi.\n"
                    "Demo sinab ko'rish uchun administrator bo'lmagan alohida Telegram hisobidan oching."
                )
                return
        await message.answer(
            f"<b>{html.escape(tenant.name)}</b> tayyor! 🎉\n\n"
            f"{trial_days} kunlik demo ishga tushdi. Tariflar va xodimlarni keyin sozlaysiz.\n\n"
            "Quyidagi tugmani bossangiz panelga kirasiz.",
            reply_markup=_open_webapp_keyboard("Panelni ochish"),
        )
        return

    # 2) Invitation: /start inv_<token> → open the JoinPage Mini-App.
    #    This is the fallback for clients that don't honour `startapp=`
    #    (older Telegram versions). Modern clients open the Mini-App
    #    directly without ever firing this handler.
    if user and start_arg and start_arg.startswith("inv_"):
        token = start_arg.removeprefix("inv_")
        url = f"{settings.frontend_url.rstrip('/')}/i/{token}"
        await message.answer(
            "Sizga taklif yuborilgan. Pastdagi tugmani bosing 👇",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[[
                InlineKeyboardButton(text="📝 Forma to'ldirish", web_app=WebAppInfo(url=url)),
            ]]),
        )
        return

    # 3) Referral capture: /start ref_<code> → stamp who referred this user (#196).
    #    No tenant exists yet, so the Referral row + any reward are materialised
    #    later (at the referee's first paid subscription). NO early return — the
    #    referred user still falls through to the standard welcome + WebApp button.
    if user and start_arg and start_arg.startswith("ref_"):
        async with SessionLocal() as db:
            db_user = (await db.execute(
                select(User).where(User.telegram_id == user.telegram_id)
            )).scalar_one()
            if await record_referral_intent(db, db_user, start_arg.removeprefix("ref_")):
                await db.commit()

    text = (
        f"Assalomu alaykum, <b>{name}</b>!\n\n"
        "Men <b>Muddato</b> — bo'lib to'lashlarni boshqarish CRM'ining yordamchi botiman.\n\n"
        "• Mijoz bo'lsangiz: keyingi to'lovingizni shu yerda ko'rasiz va chek yuborasiz.\n"
        "• Biznes egasi yoki xodim bo'lsangiz: WebApp orqali to'liq paneliga kiring.\n\n"
        "Boshlash uchun pastdagi tugmani bosing 👇"
    )
    await message.answer(text, reply_markup=_open_webapp_keyboard())


@router.message(Command("login"))
async def cmd_login(message: Message) -> None:
    await message.answer(
        "Telegram orqali hisobingizga kiring:",
        reply_markup=_login_inline(),
    )


@router.message(Command("help"))
async def cmd_help(message: Message) -> None:
    await message.answer(
        "Komandalar:\n"
        "/start — botni boshlash\n"
        "/login — hisobga kirish\n"
        "/help — yordam"
    )


@router.message(F.text)
async def fallback(message: Message) -> None:
    await message.answer(
        "Iltimos, pastdagi <b>Muddato'ni ochish</b> tugmasini bosing.",
        reply_markup=_open_webapp_keyboard(),
    )


async def setup_commands(bot: Bot) -> None:
    await bot.set_my_commands(
        [
            BotCommand(command="start",  description="Boshlash"),
            BotCommand(command="login",  description="Hisobga kirish"),
            BotCommand(command="help",   description="Yordam"),
        ],
        scope=BotCommandScopeDefault(),
    )


def build_bot() -> Bot:
    return Bot(
        token=settings.telegram_bot_token,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )


def build_dispatcher() -> Dispatcher:
    dp = Dispatcher()
    dp.include_router(router)
    return dp
