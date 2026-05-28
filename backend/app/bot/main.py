"""Telegram bot — primarily a launcher for the MuddatoPages WebApp."""
from __future__ import annotations

import logging
from typing import Final

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.filters import Command, CommandStart
from aiogram.types import (
    BotCommand, BotCommandScopeDefault, InlineKeyboardButton, InlineKeyboardMarkup,
    KeyboardButton, Message, ReplyKeyboardMarkup, WebAppInfo,
)

from app.config import settings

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


@router.message(CommandStart())
async def cmd_start(message: Message) -> None:
    name = message.from_user.first_name if message.from_user else "do'st"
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
