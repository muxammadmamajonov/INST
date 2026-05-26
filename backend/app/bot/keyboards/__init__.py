"""Inline-first keyboards for both bots.

WebApp buttons are only emitted when the configured web base URL is HTTPS
(Telegram rejects http web_app URLs except for localhost). Falls back to a plain
URL/text otherwise."""
from __future__ import annotations

from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    WebAppInfo,
)

from app.core.config import settings


def _https(url: str | None) -> bool:
    return bool(url) and url.startswith("https://")


def web_base() -> str:
    return (settings.web_base_url or "").rstrip("/")


def webapp_button(text: str, path: str = "") -> InlineKeyboardButton | None:
    url = f"{web_base()}{path}"
    if not _https(url):
        return None
    return InlineKeyboardButton(text=text, web_app=WebAppInfo(url=url))


# --- Constructor (platform) bot -----------------------------------------
def constructor_menu() -> InlineKeyboardMarkup:
    rows = [
        [InlineKeyboardButton(text="📋 Tariflar", callback_data="menu:plans"),
         InlineKeyboardButton(text="🤖 Demo bot yaratish", callback_data="menu:demo")],
        [InlineKeyboardButton(text="💼 Mening botlarim", callback_data="menu:mybots"),
         InlineKeyboardButton(text="💳 To'lov qilish", callback_data="menu:pay")],
        [InlineKeyboardButton(text="🆘 Yordam", callback_data="menu:support")],
    ]
    panel = webapp_button("📊 Boshqaruv panelini ochish")
    if panel:
        rows.insert(0, [panel])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def back_menu() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="⬅️ Ortga", callback_data="menu:home")]])


def cancel_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="✖️ Bekor qilish", callback_data="cancel")]])


def success_panel_kb(path: str = "") -> InlineKeyboardMarkup:
    rows = []
    panel = webapp_button("📊 Panelni ochish", path)
    if panel:
        rows.append([panel])
    rows.append([InlineKeyboardButton(text="⬅️ Asosiy menyu", callback_data="menu:home")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def platform_review_kb(payment_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="✅ Tasdiqlash", callback_data=f"pp:approve:{payment_id}"),
        InlineKeyboardButton(text="❌ Rad etish", callback_data=f"pp:reject:{payment_id}"),
    ]])


# --- Tenant (client) bot -------------------------------------------------
def client_menu(tenant_id: str) -> InlineKeyboardMarkup:
    rows = [
        [InlineKeyboardButton(text="📦 Mening nasiyalarim", callback_data="cli:installments"),
         InlineKeyboardButton(text="⏭ Keyingi to'lov", callback_data="cli:next")],
        [InlineKeyboardButton(text="💳 To'lov qilish", callback_data="cli:pay"),
         InlineKeyboardButton(text="🧾 Tarix", callback_data="cli:history")],
        [InlineKeyboardButton(text="🆘 Admin bilan bog'lanish", callback_data="cli:contact")],
    ]
    panel = webapp_button("📱 Ilovani ochish", f"?scope=tenant&tenant={tenant_id}")
    if panel:
        rows.insert(0, [panel])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def client_back() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="⬅️ Ortga", callback_data="cli:home")]])


def payment_method_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="💵 Naqd", callback_data="paym:cash"),
        InlineKeyboardButton(text="💳 Karta", callback_data="paym:card"),
    ], [InlineKeyboardButton(text="✖️ Bekor qilish", callback_data="cli:home")]])


def client_payment_review_kb(payment_id: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="✅ Tasdiqlash", callback_data=f"cp:approve:{payment_id}"),
        InlineKeyboardButton(text="❌ Rad etish", callback_data=f"cp:reject:{payment_id}"),
    ]])


def admin_panel_kb(tenant_id: str) -> InlineKeyboardMarkup | None:
    btn = webapp_button("📊 Admin panel", f"?scope=tenant&tenant={tenant_id}")
    return InlineKeyboardMarkup(inline_keyboard=[[btn]]) if btn else None
