"""Inline-first keyboards for both bots, language-aware.

WebApp buttons are only emitted when the configured web base URL is HTTPS
(Telegram rejects http web_app URLs except for localhost). Falls back to a plain
URL/text otherwise.

Every label is keyed in app.core.i18n and resolves via `t(key, lang)`. The
caller passes the user's language (uz/ru) from the LanguageMiddleware.
"""
from __future__ import annotations

from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    WebAppInfo,
)

from app.core.config import settings
from app.core.i18n import t


def _https(url: str | None) -> bool:
    return bool(url) and url.startswith("https://")


def web_base() -> str:
    return (settings.web_base_url or "").rstrip("/")


def webapp_button(text: str, path: str = "") -> InlineKeyboardButton | None:
    url = f"{web_base()}{path}"
    if not _https(url):
        return None
    return InlineKeyboardButton(text=text, web_app=WebAppInfo(url=url))


# --- Language picker (shown once on /start) -----------------------------
def language_picker_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="🇺🇿 O'zbekcha", callback_data="lang:uz"),
        InlineKeyboardButton(text="🇷🇺 Русский",  callback_data="lang:ru"),
    ]])


# --- Constructor (platform) bot -----------------------------------------
def constructor_menu(lang: str = "uz") -> InlineKeyboardMarkup:
    rows = [
        [InlineKeyboardButton(text="📋 " + t("ctor.menu.plans", lang),  callback_data="menu:plans"),
         InlineKeyboardButton(text="🤖 " + t("ctor.menu.demo", lang),   callback_data="menu:demo")],
        [InlineKeyboardButton(text="💼 " + t("ctor.menu.mybots", lang), callback_data="menu:mybots"),
         InlineKeyboardButton(text="💳 " + t("ctor.menu.pay", lang),    callback_data="menu:pay")],
        [InlineKeyboardButton(text="🌐 " + t("kb.change_language", lang), callback_data="lang:change"),
         InlineKeyboardButton(text="🆘 " + t("ctor.menu.support", lang), callback_data="menu:support")],
    ]
    panel = webapp_button("📊 " + t("kb.open_panel", lang))
    if panel:
        rows.insert(0, [panel])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def back_menu(lang: str = "uz") -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="⬅️ " + t("kb.back", lang), callback_data="menu:home")
    ]])


def cancel_kb(lang: str = "uz") -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="✖️ " + t("kb.cancel", lang), callback_data="cancel")
    ]])


def success_panel_kb(path: str = "", lang: str = "uz") -> InlineKeyboardMarkup:
    rows = []
    panel = webapp_button("📊 " + t("kb.open_panel", lang), path)
    if panel:
        rows.append([panel])
    rows.append([InlineKeyboardButton(text="⬅️ " + t("kb.main_menu", lang), callback_data="menu:home")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def platform_review_kb(payment_id: str, lang: str = "uz") -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="✅ " + t("kb.approve", lang), callback_data=f"pp:approve:{payment_id}"),
        InlineKeyboardButton(text="❌ " + t("kb.reject",  lang), callback_data=f"pp:reject:{payment_id}"),
    ]])


# --- Tenant (client) bot -------------------------------------------------
def client_menu(tenant_id: str, lang: str = "uz") -> InlineKeyboardMarkup:
    rows = [
        [InlineKeyboardButton(text="📦 " + t("cli.menu.installments", lang), callback_data="cli:installments"),
         InlineKeyboardButton(text="⏭ "  + t("cli.menu.next",         lang), callback_data="cli:next")],
        [InlineKeyboardButton(text="💳 " + t("cli.menu.pay",     lang), callback_data="cli:pay"),
         InlineKeyboardButton(text="🧾 " + t("cli.menu.history", lang), callback_data="cli:history")],
        [InlineKeyboardButton(text="🆘 " + t("cli.menu.contact", lang), callback_data="cli:contact")],
    ]
    panel = webapp_button("📱 " + t("kb.open_app", lang), f"?scope=tenant&tenant={tenant_id}")
    if panel:
        rows.insert(0, [panel])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def client_back(lang: str = "uz") -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="⬅️ " + t("kb.back", lang), callback_data="cli:home")
    ]])


def payment_method_kb(lang: str = "uz") -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="💵 " + t("cli.pay.method_cash", lang), callback_data="paym:cash"),
        InlineKeyboardButton(text="💳 " + t("cli.pay.method_card", lang), callback_data="paym:card"),
    ], [InlineKeyboardButton(text="✖️ " + t("kb.cancel", lang), callback_data="cli:home")]])


def client_payment_review_kb(payment_id: str, lang: str = "uz") -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="✅ " + t("kb.approve", lang), callback_data=f"cp:approve:{payment_id}"),
        InlineKeyboardButton(text="❌ " + t("kb.reject",  lang), callback_data=f"cp:reject:{payment_id}"),
    ]])


def admin_panel_kb(tenant_id: str, lang: str = "uz") -> InlineKeyboardMarkup | None:
    btn = webapp_button("📊 " + t("kb.admin_panel", lang), f"?scope=tenant&tenant={tenant_id}")
    return InlineKeyboardMarkup(inline_keyboard=[[btn]]) if btn else None
