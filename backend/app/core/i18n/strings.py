"""Translation tables. Keep keys stable; values are user-facing copy.

Most *business* copy (welcome text, reminder templates, legal/ad notice) is
stored editable in the DB (tenant_settings / platform_settings). These strings
are framework-level fallbacks and bot menu labels.
"""
from __future__ import annotations

STRINGS: dict[str, dict[str, str]] = {
    "uz": {
        # language picker
        "lang.pick.title": "🌐 <b>Tilni tanlang / Выберите язык</b>",
        "lang.pick.prompt": "Iltimos, suhbat tilini tanlang:",
        "lang.saved": "✅ Til o'zbek tiliga o'zgartirildi.",
        # constructor bot
        "ctor.welcome": "👋 <b>Nasiya Bot Konstruktori</b>\n\nO'z biznesingiz uchun Telegram nasiya botini bir necha qadamda yarating.\nQuyidagi menyudan tanlang 👇",
        "ctor.welcome.short": "Assalomu alaykum! Bu — nasiya bot konstruktori.\nO'z biznesingiz uchun Telegram nasiya botini yarating.",
        "ctor.menu.plans": "Tariflar",
        "ctor.menu.demo": "Demo bot yaratish",   # kept for backward compat
        "ctor.menu.add_bot": "Bot qo'shish",
        "ctor.menu.mybots": "Mening botlarim",
        "ctor.menu.pay": "To'lov qilish",
        "ctor.menu.support": "Yordam",
        "ctor.menu.refer": "Do'st taklif qilish",
        "ctor.menu.bots": "Botlar",
        "ctor.menu.prefs": "Sozlamalar",
        "ctor.bots.title": "🤖 <b>Botlar bo'limi</b>\n\nNimani qilmoqchisiz?",
        "ctor.prefs.title": "⚙ <b>Sozlamalar</b>",
        # Add Bot flow
        "ctor.kind.demo": "Demo bot (bepul, sinov)",
        "ctor.kind.paid": "To'liq bot (tarif tanlash)",
        "ctor.kind.prompt": "🤖 <b>Bot qo'shish</b>\n\nQaysi turdagi botni yaratmoqchisiz?",
        "ctor.demo.ask_phone": "📞 Telefon raqamingizni yuboring (faqat O'zbekiston raqami: +998…):",
        "ctor.demo.phone_invalid": "❌ Iltimos, to'g'ri O'zbekiston raqamini kiriting (masalan: +998 90 123 45 67).",
        # Referral
        "refer.title": "🎁 <b>Do'st taklif qiling — bonus oling</b>",
        "refer.body": (
            "Botingizni do'stlaringizga ulashing. Har bir taklif qilingan kishi pullik "
            "tarifda ro'yxatdan o'tib 14 kun faol qolsa, sizga bonus beriladi.\n\n"
            "<b>Bonuslar:</b>\n"
            "• 1 muvaffaqiyatli taklif — keyingi oyga chegirma\n"
            "• 2 — bir oy bepul\n"
            "• 5+ — Hamkor (Partner) statusi\n\n"
            "<b>Sizning shaxsiy havolangiz:</b>\n<code>{link}</code>"
        ),
        "refer.no_link": "🚧 Havola hozircha tayyor emas. Birozdan keyin urinib ko'ring.",
        "refer.stats": "📊 Holat: kutilmoqda <b>{pending}</b> · tasdiqlangan <b>{approved}</b> · bonus <b>{rewarded}</b>",
        "ctor.demo.ask_name": "Biznes nomini kiriting:",
        "ctor.demo.ask_token": "BotFather tokenini yuboring (123456:ABC...):",
        "ctor.demo.token_invalid": "Token noto'g'ri. @BotFather orqali yangi bot yarating va tokenni yuboring.",
        "ctor.demo.created": "Demo bot tayyor!\nBot: @{username}\nDemo {days} kun davom etadi.",
        "ctor.pay.card": "To'lov uchun karta:\n{cards}\n\nTo'lovdan so'ng chekni (rasm/PDF) yuboring.",
        "ctor.pay.received": "Chek qabul qilindi. Tasdiqlashni kuting.",
        "ctor.pay.approved": "To'lovingiz tasdiqlandi: {amount} {currency}. Balans: {balance} {currency}.",
        "ctor.pay.rejected": "To'lovingiz rad etildi. Sabab: {reason}",
        "ctor.no_plans": "Hozircha faol tariflar yo'q.",
        # tenant client bot
        "cli.no_profile": "Profilingiz topilmadi. Iltimos, sotuvchi yuborgan havoladan foydalaning yoki admin bilan bog'laning.",
        "cli.linked": "Xush kelibsiz, {name}! Profilingiz ulandi.",
        "cli.menu.installments": "Mening nasiyalarim",
        "cli.menu.next": "Keyingi to'lov",
        "cli.menu.pay": "To'lov qilish",
        "cli.menu.history": "To'lovlar tarixi",
        "cli.menu.contact": "Admin bilan bog'lanish",
        "cli.next_payment": "Keyingi to'lov: {amount} {currency}\nMuddat: {due}",
        "cli.no_active": "Faol nasiyangiz yo'q.",
        "cli.pay.ask_amount": "To'lov summasini kiriting:",
        "cli.pay.choose_method": "To'lov turini tanlang:",
        "cli.pay.method_cash": "Naqd",
        "cli.pay.method_card": "Karta",
        "cli.pay.ask_receipt": "Chekni yuboring (rasm/PDF):",
        "cli.pay.submitted": "To'lov yuborildi. Admin tasdiqlashini kuting.",
        "cli.pay.approved": "To'lov tasdiqlandi: {amount} {currency}.\nQolgan: {remaining} {currency}\nKeyingi muddat: {due}",
        "cli.pay.rejected": "To'lov rad etildi. Sabab: {reason}",
        "cli.reminder": "Eslatma: {amount} {currency} to'lov muddati {due}.",
        "cli.overdue": "Diqqat! {amount} {currency} to'lov muddati o'tdi ({due}).",
        # suspended / blocked
        "tenant.suspended": "Bot vaqtincha to'xtatilgan. Iltimos, obunani to'lang.",
        "tenant.blocked": "Bot bloklangan.",
        # generic
        "common.invalid_file": "Faqat JPG, JPEG, PNG yoki PDF qabul qilinadi.",
        "common.file_too_large": "Fayl hajmi juda katta.",
        "common.error": "Xatolik yuz berdi. Keyinroq urinib ko'ring.",
        "common.cancelled": "Bekor qilindi.",
        "ad.notice": "Eslatma: bu bot vaqti-vaqti bilan platforma tomonidan xizmat yoki hamkor xabarlarini yuborishi mumkin.",
        # Daily owner summary
        "summary.title": "📊 <b>Bugungi xulosa</b>",
        "summary.received_today": "Bugun qabul qilindi",
        "summary.expected_today": "Bugun kutilmoqda",
        "summary.unpaid_today": "Bugun to'lamadi",
        "summary.overdue_total": "Kechiktirilgan jami",
        "summary.tomorrow_payments": "Ertaga to'lovlar",
        "summary.pending_confirm": "Tasdiqlash kutmoqda",
        # keyboard labels
        "kb.back": "Ortga",
        "kb.cancel": "Bekor qilish",
        "kb.main_menu": "Asosiy menyu",
        "kb.open_panel": "Boshqaruv panelini ochish",
        "kb.open_app": "Ilovani ochish",
        "kb.admin_panel": "Admin panel",
        "kb.approve": "Tasdiqlash",
        "kb.reject": "Rad etish",
        "kb.change_language": "Tilni o'zgartirish",
        # constructor flow extras
        "ctor.cancelled": "Bekor qilindi",
        "ctor.support.text": "🆘 Yordam: @{username}",
        "ctor.support.none": "🆘 Yordam manzili sozlanmagan.",
        "ctor.support.title": "Yordam",
        "ctor.demo.title": "🤖 <b>Demo bot yaratish</b>",
        "ctor.demo.step1": "1️⃣ Biznesingiz nomini kiriting:",
        "ctor.demo.checking": "⏳ Token tekshirilmoqda...",
        "ctor.demo.ready": "✅ <b>Demo bot tayyor!</b>\n\n🤖 Bot: @{username}\n⏱ Demo muddati: {days} kun\n\nEndi botingizni mijozlaringizga ulashing yoki boshqaruv panelini oching 👇",
        "ctor.demo.token_invalid_long": "❌ Token noto'g'ri.\n\n@BotFather orqali to'g'ri token oling va qaytadan yuboring.",
        "ctor.mybots.title": "💼 <b>Mening botlarim</b>",
        "ctor.mybots.empty": "Sizda hali bot yo'q.\n«🤖 Demo bot yaratish» tugmasini bosing.",
        "ctor.notfound": "Topilmadi",
    },
    "ru": {
        # language picker
        "lang.pick.title": "🌐 <b>Tilni tanlang / Выберите язык</b>",
        "lang.pick.prompt": "Пожалуйста, выберите язык общения:",
        "lang.saved": "✅ Язык изменён на русский.",
        "ctor.welcome": "👋 <b>Конструктор ботов рассрочки</b>\n\nСоздайте Telegram-бот рассрочки для своего бизнеса в несколько шагов.\nВыберите из меню ниже 👇",
        "ctor.welcome.short": "Здравствуйте! Это конструктор ботов рассрочки.\nСоздайте собственного Telegram-бота рассрочки для вашего бизнеса.",
        "ctor.menu.plans": "Тарифы",
        "ctor.menu.demo": "Создать демо-бот",   # backward compat
        "ctor.menu.add_bot": "Добавить бота",
        "ctor.menu.mybots": "Мои боты",
        "ctor.menu.pay": "Оплатить",
        "ctor.menu.support": "Поддержка",
        "ctor.menu.refer": "Пригласить друга",
        "ctor.menu.bots": "Боты",
        "ctor.menu.prefs": "Настройки",
        "ctor.bots.title": "🤖 <b>Раздел ботов</b>\n\nЧто хотите сделать?",
        "ctor.prefs.title": "⚙ <b>Настройки</b>",
        # Add Bot flow
        "ctor.kind.demo": "Демо-бот (бесплатно, тест)",
        "ctor.kind.paid": "Полный бот (выбрать тариф)",
        "ctor.kind.prompt": "🤖 <b>Добавить бота</b>\n\nКакого типа бота создаём?",
        "ctor.demo.ask_phone": "📞 Отправьте ваш номер телефона (только Узбекистан: +998…):",
        "ctor.demo.phone_invalid": "❌ Введите корректный узбекский номер (пример: +998 90 123 45 67).",
        # Referral
        "refer.title": "🎁 <b>Пригласи друга — получи бонус</b>",
        "refer.body": (
            "Поделитесь ботом с друзьями. За каждого приглашённого, кто оформит "
            "платный тариф и проработает 14 дней, вы получите бонус.\n\n"
            "<b>Бонусы:</b>\n"
            "• 1 успешный реферал — скидка на следующий месяц\n"
            "• 2 — 1 месяц бесплатно\n"
            "• 5+ — статус Партнёр\n\n"
            "<b>Ваша персональная ссылка:</b>\n<code>{link}</code>"
        ),
        "refer.no_link": "🚧 Ссылка пока не готова. Попробуйте чуть позже.",
        "refer.stats": "📊 Статус: ожидают <b>{pending}</b> · подтверждено <b>{approved}</b> · бонусов <b>{rewarded}</b>",
        "ctor.demo.ask_name": "Введите название бизнеса:",
        "ctor.demo.ask_token": "Отправьте токен от BotFather (123456:ABC...):",
        "ctor.demo.token_invalid": "Неверный токен. Создайте бота через @BotFather и пришлите токен.",
        "ctor.demo.created": "Демо-бот готов!\nБот: @{username}\nДемо длится {days} дн.",
        "ctor.pay.card": "Карта для оплаты:\n{cards}\n\nПосле оплаты пришлите чек (фото/PDF).",
        "ctor.pay.received": "Чек получен. Ожидайте подтверждения.",
        "ctor.pay.approved": "Платёж подтверждён: {amount} {currency}. Баланс: {balance} {currency}.",
        "ctor.pay.rejected": "Платёж отклонён. Причина: {reason}",
        "ctor.no_plans": "Активных тарифов пока нет.",
        "cli.no_profile": "Профиль не найден. Используйте ссылку-приглашение от продавца или свяжитесь с админом.",
        "cli.linked": "Добро пожаловать, {name}! Профиль привязан.",
        "cli.menu.installments": "Мои рассрочки",
        "cli.menu.next": "Следующий платёж",
        "cli.menu.pay": "Оплатить",
        "cli.menu.history": "История платежей",
        "cli.menu.contact": "Связаться с админом",
        "cli.next_payment": "Следующий платёж: {amount} {currency}\nСрок: {due}",
        "cli.no_active": "У вас нет активных рассрочек.",
        "cli.pay.ask_amount": "Введите сумму платежа:",
        "cli.pay.choose_method": "Выберите способ оплаты:",
        "cli.pay.method_cash": "Наличные",
        "cli.pay.method_card": "Карта",
        "cli.pay.ask_receipt": "Пришлите чек (фото/PDF):",
        "cli.pay.submitted": "Платёж отправлен. Ожидайте подтверждения админа.",
        "cli.pay.approved": "Платёж подтверждён: {amount} {currency}.\nОстаток: {remaining} {currency}\nСледующий срок: {due}",
        "cli.pay.rejected": "Платёж отклонён. Причина: {reason}",
        "cli.reminder": "Напоминание: платёж {amount} {currency} до {due}.",
        "cli.overdue": "Внимание! Просрочен платёж {amount} {currency} ({due}).",
        "tenant.suspended": "Бот временно приостановлен. Пожалуйста, оплатите подписку.",
        "tenant.blocked": "Бот заблокирован.",
        "common.invalid_file": "Принимаются только JPG, JPEG, PNG или PDF.",
        "common.file_too_large": "Файл слишком большой.",
        "common.error": "Произошла ошибка. Попробуйте позже.",
        "common.cancelled": "Отменено.",
        "ad.notice": "Примечание: этот бот может иногда присылать сервисные или партнёрские сообщения от платформы.",
        "summary.title": "📊 <b>Сводка за сегодня</b>",
        "summary.received_today": "Получено сегодня",
        "summary.expected_today": "Ожидается сегодня",
        "summary.unpaid_today": "Не оплатили сегодня",
        "summary.overdue_total": "Просрочка всего",
        "summary.tomorrow_payments": "Завтра платежей",
        "summary.pending_confirm": "Ожидает подтверждения",
        # keyboard labels
        "kb.back": "Назад",
        "kb.cancel": "Отмена",
        "kb.main_menu": "Главное меню",
        "kb.open_panel": "Открыть панель управления",
        "kb.open_app": "Открыть приложение",
        "kb.admin_panel": "Админ-панель",
        "kb.approve": "Подтвердить",
        "kb.reject": "Отклонить",
        "kb.change_language": "Сменить язык",
        # constructor flow extras
        "ctor.cancelled": "Отменено",
        "ctor.support.text": "🆘 Поддержка: @{username}",
        "ctor.support.none": "🆘 Контакт поддержки не настроен.",
        "ctor.support.title": "Поддержка",
        "ctor.demo.title": "🤖 <b>Создание демо-бота</b>",
        "ctor.demo.step1": "1️⃣ Введите название вашего бизнеса:",
        "ctor.demo.checking": "⏳ Проверяем токен...",
        "ctor.demo.ready": "✅ <b>Демо-бот готов!</b>\n\n🤖 Бот: @{username}\n⏱ Срок демо: {days} дн.\n\nПоделитесь ботом с клиентами или откройте панель управления 👇",
        "ctor.demo.token_invalid_long": "❌ Неверный токен.\n\nПолучите правильный токен у @BotFather и пришлите снова.",
        "ctor.mybots.title": "💼 <b>Мои боты</b>",
        "ctor.mybots.empty": "У вас пока нет ботов.\nНажмите «🤖 Создать демо-бот».",
        "ctor.notfound": "Не найдено",
    },
}
