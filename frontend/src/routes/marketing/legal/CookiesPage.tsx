import { LegalPage } from './LegalPage';

export default function CookiesPage() {
  return (
    <LegalPage
      uz={{
        kicker: 'YURIDIK',
        title: "Cookie va lokal saqlash siyosati",
        intro: "Muddato kuzatuv (tracking) cookie'laridan foydalanmaydi. Tizim ishlashi uchun faqat brauzeringizning lokal xotirasiga (localStorage) ikkita yozuv saqlaymiz.",
        sections: [
          { heading: "1. Biz cookie ishlatmaymiz", body: "Muddato hech qanday cookie o'rnatmaydi. Sessiya va sozlamalar brauzeringizning localStorage'ida saqlanadi — bu ma'lumotlar serverga avtomatik yuborilmaydi va saytlararo kuzatuvga ishlatilmaydi." },
          { heading: "2. Saqlanadigan yozuvlar", body: "muddato.session — kirish uchun JWT sessiya tokeni (localStorage). i18nextLng — tanlangan til, uz yoki ru (localStorage). Bu yozuvlarsiz tizimga kirib bo'lmaydi." },
          { heading: "3. Tahliliy va marketing", body: "Tahliliy yoki marketing cookie'lari, uchinchi tomon piksellari yoki reklama kuzatuvchilari ishlatilmaydi. Kelajakda tahlil qo'shilsa, oldindan banner orqali roziligingizni so'raymiz." },
          { heading: "4. Boshqarish", body: "Brauzeringiz sozlamalaridan saqlangan ma'lumotlarni (cookie va localStorage) istalgan vaqtda tozalashingiz mumkin. Buning natijasida tizimdan chiqib ketasiz va tilni qayta tanlashingiz kerak bo'ladi." },
        ],
      }}
      ru={{
        kicker: 'ЮРИДИКА',
        title: 'Политика Cookies и локального хранилища',
        intro: 'Muddato не использует отслеживающие (tracking) cookies. Для работы сервиса мы храним только две записи в локальном хранилище (localStorage) вашего браузера.',
        sections: [
          { heading: '1. Мы не используем cookies', body: 'Muddato не устанавливает cookies. Сессия и настройки хранятся в localStorage браузера — эти данные не отправляются на сервер автоматически и не используются для межсайтового отслеживания.' },
          { heading: '2. Какие записи храним', body: 'muddato.session — JWT токен сессии для входа (localStorage). i18nextLng — выбранный язык, uz или ru (localStorage). Без этих записей вход в систему невозможен.' },
          { heading: '3. Аналитика и маркетинг', body: 'Аналитические и маркетинговые cookies, сторонние пиксели и рекламные трекеры не используются. Если в будущем добавим аналитику — заранее запросим согласие через баннер.' },
          { heading: '4. Управление', body: 'Сохранённые данные (cookies и localStorage) можно очистить в настройках браузера в любой момент. После этого вы выйдете из системы и потребуется заново выбрать язык.' },
        ],
      }}
    />
  );
}
