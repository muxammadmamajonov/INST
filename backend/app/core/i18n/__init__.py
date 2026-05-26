"""Minimal i18n. Default language Uzbek-Latin (`uz`), plus Russian (`ru`).

Translations live in dicts here for bot/system strings. The web Mini App ships
its own i18n bundle. Adding a language = add a key set + register it.
Tenant/platform settings can override the default language at runtime.
"""
from __future__ import annotations

from app.core.i18n.strings import STRINGS

DEFAULT_LANG = "uz"
SUPPORTED_LANGS = ("uz", "ru")


def t(key: str, lang: str | None = None, /, **kwargs) -> str:
    lang = (lang or DEFAULT_LANG) if (lang in SUPPORTED_LANGS) else DEFAULT_LANG
    table = STRINGS.get(lang, STRINGS[DEFAULT_LANG])
    template = table.get(key) or STRINGS[DEFAULT_LANG].get(key) or key
    if kwargs:
        try:
            return template.format(**kwargs)
        except (KeyError, IndexError):  # pragma: no cover
            return template
    return template
