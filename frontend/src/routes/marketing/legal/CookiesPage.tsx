import { LegalPage } from './LegalPage';

export default function CookiesPage() {
  return (
    <LegalPage
      uz={{
        kicker: 'YURIDIK',
        title: "Cookie siyosati",
        intro: "Muddato qanday cookie va lokal saqlash mexanizmlaridan foydalanadi.",
        sections: [
          { heading: "1. Asosiy cookie'lar", body: "muddato.session — JWT sessiya tokeni. i18nextLng — sayt tili (uz/ru). Bu cookie'larsiz tizim ishlamaydi." },
          { heading: "2. Tahliliy cookie'lar", body: "Hozircha tahliliy cookie ishlatmaymiz. Qo'shilsa, sahifani ochishda banner orqali rozilik so'raymiz." },
          { heading: "3. Marketing cookie'lar", body: "Marketing cookie ishlatmaymiz. Uchinchi tomon piksellari yo'q." },
          { heading: "4. Boshqarish", body: "Brauzer sozlamalaridan cookie'larni o'chirishingiz mumkin. Bu sizni sayt tizimidan chiqarishi mumkin." },
        ],
      }}
      ru={{
        kicker: 'ЮРИДИКА',
        title: 'Политика Cookies',
        intro: 'Какие cookies и локальные хранилища использует Muddato.',
        sections: [
          { heading: '1. Базовые', body: 'muddato.session — JWT сессия. i18nextLng — язык (uz/ru). Без них сайт не работает.' },
          { heading: '2. Аналитика', body: 'Пока нет. При добавлении — баннер согласия.' },
          { heading: '3. Маркетинг', body: 'Не используем. Сторонних пикселей нет.' },
          { heading: '4. Управление', body: 'Удалить cookies можно в настройках браузера. Это может разлогинить вас.' },
        ],
      }}
    />
  );
}
