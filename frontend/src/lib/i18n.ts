import { create } from "zustand";
import { persist } from "zustand/middleware";

// UZ + RU only. Default: uz. Adding a key = add to both dicts below.
export type Lang = "uz" | "ru";

export const LANGS: { code: Lang; label: string }[] = [
  { code: "uz", label: "O'zbekcha" },
  { code: "ru", label: "Русский" },
];

const uz: Record<string, string> = {
  // app titles
  "app.superadmin": "Super admin",
  "app.business": "Biznes panel",
  "app.tenantpanel": "Tenant panel",
  "app.client": "Mening nasiyalarim",
  // nav
  "nav.overview": "Asosiy",
  "nav.tenants": "Tenantlar",
  "nav.plans": "Tariflar",
  "nav.payments": "To'lovlar",
  "nav.catalog": "Katalog",
  "nav.ads": "Reklama",
  "nav.settings": "Sozlamalar",
  "nav.clients": "Mijozlar",
  "nav.products": "Mahsulotlar",
  "nav.installments": "Nasiyalar",
  "nav.broadcasts": "Xabarlar",
  "nav.account": "Hisobim",
  "nav.profile": "Profil",
  "page.dashboard": "Boshqaruv paneli",
  // profile hub
  "profile.title": "Profil",
  "profile.manage": "Boshqarish",
  "profile.preferences": "Sozlamalar",
  "profile.plans": "Tariflar",
  "profile.ads": "Reklama kampaniyalari",
  "profile.system": "Tizim sozlamalari",
  "profile.products": "Mahsulotlar",
  "profile.broadcasts": "Xabarlar",
  "profile.business": "Biznes sozlamalari",
  // common buttons
  "common.signout": "Chiqish",
  "common.back_to_admin": "Adminga qaytish",
  "common.new": "Yangi",
  "common.save": "Saqlash",
  "common.cancel": "Bekor qilish",
  "common.delete": "O'chirish",
  "common.edit": "Tahrirlash",
  "common.view": "Ko'rish",
  "common.close": "Yopish",
  "common.approve": "Tasdiqlash",
  "common.reject": "Rad etish",
  "common.search": "Qidirish",
  "common.none": "Yo'q",
  "common.loading": "Yuklanmoqda…",
  "common.add": "Qo'shish",
  "common.create": "Yaratish",
  "common.confirm": "Tasdiqlayman",
  "common.back": "Ortga",
  "common.next": "Keyingisi",
  "common.yes": "Ha",
  "common.no": "Yo'q",
  "common.language": "Til",
  "common.actions": "Amallar",
  "common.optional": "Ixtiyoriy",
  "common.required": "Majburiy",
  "common.empty": "Bo'sh",
  "common.details": "Tafsilotlar",
  "common.settings": "Sozlash",
  // status
  "status.active": "Faol",
  "status.inactive": "Faol emas",
  "status.pending": "Kutilmoqda",
  "status.completed": "Tugatilgan",
  "status.overdue": "Muddati o'tgan",
  "status.demo": "Demo",
  "status.suspended": "To'xtatilgan",
  "status.blocked": "Bloklangan",
  // login / gate
  "login.title": "Nasiya SaaS",
  "login.subtitle": "Avtomatik kirish uchun ilovani Telegram botingizdan oching. Quyidagi forma — dasturchi kirishi.",
  "login.as": "Sifatida kirish",
  "login.platform": "Platforma (Super admin)",
  "login.tenant": "Tenant Admin",
  "login.client": "Mijoz",
  "login.tenant_id": "Tenant ID (UUID)",
  "login.continue": "Davom etish",
  "login.signingin": "Kirilmoqda…",
  "gate.title": "Telegram ichida oching",
  "gate.subtitle": "Bu panel faqat Telegram Mini App sifatida ishlaydi. Botdagi «Panelni ochish» tugmasi orqali oching.",
  // catalog
  "catalog.categories": "Toifalar",
  "catalog.brands": "Brendlar",
  "catalog.models": "Modellar",
  "catalog.requests": "So'rovlar",
  "catalog.pick_category": "Toifa tanlang",
  "catalog.pick_brand": "Brend tanlang",
  "catalog.pick_model": "Model tanlang",
  "catalog.model_details": "Model haqida ma'lumot",
  "catalog.no_models": "Modellar topilmadi",
  "catalog.no_brands": "Brendlar topilmadi",
  "catalog.variant_attributes": "Variant xususiyatlari",
  // installment form
  "installment.product": "Mahsulot",
  "installment.product_label": "Mahsulot nomi",
  "installment.product_manual": "Yoki mahsulot nomini qo'lda kiriting",
  "installment.price": "Narx",
  "installment.down_payment": "Boshlang'ich to'lov",
  "installment.term_months": "Muddati (oy)",
  "installment.percent": "Yillik foiz",
  "installment.frequency": "To'lov chastotasi",
  "installment.first_payment": "Birinchi to'lov sanasi",
  "installment.quote": "Hisoblash",
  "installment.create": "Nasiya yaratish",
  // form prompts
  "form.required": "To'ldirilishi shart",
  "form.invalid": "Noto'g'ri qiymat",
  // catalog actions
  "catalog.view_only": "Faqat ko'rish",
  "catalog.click_settings": "Tahrirlash uchun ⚙ tugmasini bosing",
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
  "common.cancel": "Отмена", "common.delete": "Удалить", "common.edit": "Изменить", "common.view": "Посмотреть",
  "common.close": "Закрыть", "common.approve": "Подтвердить", "common.reject": "Отклонить",
  "common.search": "Поиск", "common.none": "Нет", "common.loading": "Загрузка…", "common.add": "Добавить",
  "common.create": "Создать", "common.confirm": "Подтверждаю", "common.back": "Назад", "common.next": "Дальше",
  "common.yes": "Да", "common.no": "Нет", "common.language": "Язык", "common.actions": "Действия",
  "common.optional": "Необязательно", "common.required": "Обязательно", "common.empty": "Пусто",
  "common.details": "Подробнее", "common.settings": "Настроить",
  "status.active": "Активен", "status.inactive": "Неактивен", "status.pending": "Ожидание",
  "status.completed": "Завершён", "status.overdue": "Просрочен", "status.demo": "Демо",
  "status.suspended": "Приостановлен", "status.blocked": "Заблокирован",
  "login.title": "Рассрочка SaaS",
  "login.subtitle": "Откройте приложение из вашего Telegram-бота для автоматического входа. Форма ниже — вход для разработки.",
  "login.as": "Войти как", "login.platform": "Платформа (Супер админ)", "login.tenant": "Админ тенанта", "login.client": "Клиент",
  "login.tenant_id": "ID тенанта (UUID)", "login.continue": "Продолжить", "login.signingin": "Вход…",
  "gate.title": "Откройте в Telegram",
  "gate.subtitle": "Эта панель работает только как Telegram Mini App. Откройте её из бота кнопкой «Открыть панель».",
  "catalog.categories": "Категории", "catalog.brands": "Бренды", "catalog.models": "Модели",
  "catalog.requests": "Заявки", "catalog.pick_category": "Выберите категорию", "catalog.pick_brand": "Выберите бренд",
  "catalog.pick_model": "Выберите модель", "catalog.model_details": "Информация о модели",
  "catalog.no_models": "Модели не найдены", "catalog.no_brands": "Бренды не найдены",
  "catalog.variant_attributes": "Атрибуты вариантов",
  "installment.product": "Товар", "installment.product_label": "Название товара",
  "installment.product_manual": "Или введите название товара вручную",
  "installment.price": "Цена", "installment.down_payment": "Первый взнос",
  "installment.term_months": "Срок (мес)", "installment.percent": "Годовой процент",
  "installment.frequency": "Частота платежей", "installment.first_payment": "Дата первого платежа",
  "installment.quote": "Рассчитать", "installment.create": "Создать рассрочку",
  "form.required": "Обязательно для заполнения", "form.invalid": "Неверное значение",
  "catalog.view_only": "Только просмотр", "catalog.click_settings": "Нажмите ⚙ чтобы редактировать",
};

const messages: Record<Lang, Record<string, string>> = { uz, ru };

export function translate(lang: Lang, key: string, vars?: Record<string, unknown>): string {
  // Always fall back to Uzbek (default), never to English.
  const s = messages[lang]?.[key] ?? uz[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "")) : s;
}

interface I18nState {
  lang: Lang;
  setLang: (l: Lang) => void;
}

export const useI18n = create<I18nState>()(
  persist((set) => ({ lang: "uz", setLang: (lang) => set({ lang }) }), {
    name: "isaas-lang",
    // Migrate any legacy "en" persistence to "uz" automatically.
    migrate: (persisted: any) => {
      if (persisted?.lang === "en") return { ...persisted, lang: "uz" };
      return persisted as I18nState;
    },
    version: 2,
  })
);

export function useT() {
  const lang = useI18n((s) => s.lang);
  return (key: string, vars?: Record<string, unknown>) => translate(lang, key, vars);
}

/** Pick a localized name (e.g. category) — falls back to `name` if `name_ru` is null. */
export function localizedName(lang: Lang, name: string, nameRu?: string | null): string {
  return lang === "ru" && nameRu ? nameRu : name;
}
