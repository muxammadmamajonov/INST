import { create } from "zustand";
import { persist } from "zustand/middleware";

// Multi-language ready. Only English is populated now; `uz` and `ru` fall back
// to English until translated (add keys to the dicts below — no code changes).
export type Lang = "en" | "uz" | "ru";

export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "uz", label: "O‘zbekcha" },
  { code: "ru", label: "Русский" },
];

const en: Record<string, string> = {
  // app titles
  "app.superadmin": "Super Admin",
  "app.business": "Business Panel",
  "app.tenantpanel": "Tenant Panel",
  "app.client": "My Installments",
  // nav
  "nav.overview": "Overview",
  "nav.tenants": "Tenants",
  "nav.plans": "Plans",
  "nav.payments": "Payments",
  "nav.catalog": "Catalog",
  "nav.ads": "Ads",
  "nav.settings": "Settings",
  "nav.clients": "Clients",
  "nav.products": "Products",
  "nav.installments": "Installments",
  "nav.broadcasts": "Broadcasts",
  "nav.account": "My account",
  "nav.profile": "Profile",
  "page.dashboard": "Dashboard",
  // profile hub
  "profile.title": "Profile",
  "profile.manage": "Manage",
  "profile.preferences": "Preferences",
  "profile.plans": "Plans",
  "profile.ads": "Ad campaigns",
  "profile.system": "System settings",
  "profile.products": "Products",
  "profile.broadcasts": "Broadcasts",
  "profile.business": "Business settings",
  // common
  "common.signout": "Sign out",
  "common.back_to_admin": "Back to admin",
  "common.new": "New",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.delete": "Delete",
  "common.edit": "Edit",
  "common.approve": "Approve",
  "common.reject": "Reject",
  "common.search": "Search",
  "common.none": "None",
  "common.language": "Language",
  // login / gate
  "login.title": "Installment SaaS",
  "login.subtitle": "Open this app from your Telegram bot to sign in automatically. The form below is a development sign-in.",
  "login.as": "Sign in as",
  "login.platform": "Platform (Super Admin)",
  "login.tenant": "Tenant Admin",
  "login.client": "End Client",
  "login.tenant_id": "Tenant ID (UUID)",
  "login.continue": "Continue",
  "login.signingin": "Signing in…",
  "gate.title": "Open inside Telegram",
  "gate.subtitle": "This panel runs only as a Telegram Mini App. Please open it from your bot using the “Open panel” button.",
};

const uz: Record<string, string> = {
  "app.superadmin": "Super Admin", "app.business": "Biznes panel", "app.tenantpanel": "Tenant panel", "app.client": "Mening nasiyalarim",
  "nav.overview": "Asosiy", "nav.tenants": "Tenantlar", "nav.plans": "Tariflar", "nav.payments": "To‘lovlar",
  "nav.catalog": "Katalog", "nav.ads": "Reklama", "nav.settings": "Sozlamalar", "nav.clients": "Mijozlar",
  "nav.products": "Mahsulotlar", "nav.installments": "Nasiyalar", "nav.broadcasts": "Xabarlar", "nav.account": "Hisobim",
  "nav.profile": "Profil", "page.dashboard": "Boshqaruv paneli",
  "profile.title": "Profil", "profile.manage": "Boshqarish", "profile.preferences": "Sozlamalar",
  "profile.plans": "Tariflar", "profile.ads": "Reklama kampaniyalari", "profile.system": "Tizim sozlamalari",
  "profile.products": "Mahsulotlar", "profile.broadcasts": "Xabarlar", "profile.business": "Biznes sozlamalari",
  "common.signout": "Chiqish", "common.back_to_admin": "Adminga qaytish", "common.new": "Yangi", "common.save": "Saqlash",
  "common.cancel": "Bekor qilish", "common.delete": "O‘chirish", "common.edit": "Tahrirlash", "common.approve": "Tasdiqlash",
  "common.reject": "Rad etish", "common.search": "Qidirish", "common.none": "Yo‘q", "common.language": "Til",
  "login.title": "Nasiya SaaS", "login.subtitle": "Avtomatik kirish uchun ilovani Telegram botingizdan oching. Quyidagi forma — dasturchi kirishi.",
  "login.as": "Sifatida kirish", "login.platform": "Platforma (Super Admin)", "login.tenant": "Tenant Admin", "login.client": "Mijoz",
  "login.tenant_id": "Tenant ID (UUID)", "login.continue": "Davom etish", "login.signingin": "Kirilmoqda…",
  "gate.title": "Telegram ichida oching", "gate.subtitle": "Bu panel faqat Telegram Mini App sifatida ishlaydi. Botdagi «Panelni ochish» tugmasi orqali oching.",
};

const ru: Record<string, string> = {
  "app.superadmin": "Супер админ", "app.business": "Бизнес-панель", "app.tenantpanel": "Панель тенанта", "app.client": "Мои рассрочки",
  "nav.overview": "Обзор", "nav.tenants": "Тенанты", "nav.plans": "Тарифы", "nav.payments": "Платежи",
  "nav.catalog": "Каталог", "nav.ads": "Реклама", "nav.settings": "Настройки", "nav.clients": "Клиенты",
  "nav.products": "Товары", "nav.installments": "Рассрочки", "nav.broadcasts": "Рассылки", "nav.account": "Мой счёт",
  "nav.profile": "Профиль", "page.dashboard": "Панель",
  "profile.title": "Профиль", "profile.manage": "Управление", "profile.preferences": "Предпочтения",
  "profile.plans": "Тарифы", "profile.ads": "Рекламные кампании", "profile.system": "Системные настройки",
  "profile.products": "Товары", "profile.broadcasts": "Рассылки", "profile.business": "Настройки бизнеса",
  "common.signout": "Выйти", "common.back_to_admin": "Назад к админу", "common.new": "Новый", "common.save": "Сохранить",
  "common.cancel": "Отмена", "common.delete": "Удалить", "common.edit": "Изменить", "common.approve": "Подтвердить",
  "common.reject": "Отклонить", "common.search": "Поиск", "common.none": "Нет", "common.language": "Язык",
  "login.title": "Рассрочка SaaS", "login.subtitle": "Откройте приложение из вашего Telegram-бота для автоматического входа. Форма ниже — вход для разработки.",
  "login.as": "Войти как", "login.platform": "Платформа (Супер админ)", "login.tenant": "Админ тенанта", "login.client": "Клиент",
  "login.tenant_id": "ID тенанта (UUID)", "login.continue": "Продолжить", "login.signingin": "Вход…",
  "gate.title": "Откройте в Telegram", "gate.subtitle": "Эта панель работает только как Telegram Mini App. Откройте её из бота кнопкой «Открыть панель».",
};

const messages: Record<Lang, Record<string, string>> = { en, uz, ru };

export function translate(lang: Lang, key: string, vars?: Record<string, unknown>): string {
  const s = messages[lang]?.[key] ?? en[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "")) : s;
}

interface I18nState {
  lang: Lang;
  setLang: (l: Lang) => void;
}

export const useI18n = create<I18nState>()(
  persist((set) => ({ lang: "en", setLang: (lang) => set({ lang }) }), { name: "isaas-lang" })
);

export function useT() {
  const lang = useI18n((s) => s.lang);
  return (key: string, vars?: Record<string, unknown>) => translate(lang, key, vars);
}
