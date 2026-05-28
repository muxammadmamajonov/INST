import { useParams } from 'react-router-dom';
import { Check, Circle, Sparkles } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { PublicShell } from '@/components/marketing/PublicLayout';
import { cn } from '@/lib/cn';

type Milestone = { quarter: string; title: string; items: string[]; state: 'done' | 'in-progress' | 'planned' };

const ROADMAP: Record<'uz' | 'ru', Milestone[]> = {
  uz: [
    {
      quarter: '2026 · 1-chorak',
      title: 'MVP va platforma poydevori',
      state: 'done',
      items: [
        "Multi-tenant Postgres schema (21 jadval, 12 enum)",
        "Telegram OAuth 2.0 + Mini-App initData kirish",
        "Landing, Demo formasi, Bog'lanish formasi",
        "Cloudflare Pages + Fly.io + Supabase + Upstash Redis deploy",
        "Tenant Settings (5 tab) + Xodim CRUD + Notification servisi",
        "Plan capability flags + Taklif havolalari (mijoz + xodim)",
        "Mahsulot katalogi: kategoriya → brend → model ierarxiyasi",
      ],
    },
    {
      quarter: '2026 · 2-chorak',
      title: "Avtomatlashtirish va shartnoma",
      state: 'in-progress',
      items: [
        "Kunlik cron: muddati o'tgan kreditni belgilash + jarima qo'shish",
        "Avto-eslatma scheduler (3 / 1 / 0 kun oldin)",
        "O'zbekiston bayramlari kalendari (eslatmani o'tkazib yuborish)",
        "Shartnoma PDF generator (UZ huquqiy template)",
        "Pro tarif uchun: o'z shartnoma template'ini yuklash",
        "Chek PDF (A4 + termal 80mm print)",
      ],
    },
    {
      quarter: '2026 · 3-chorak',
      title: "Mijoz Mini-App + Click/Payme",
      state: 'planned',
      items: [
        "Click + Payme to'liq integratsiya (sandbox + prod)",
        "Mijoz Mini-App: \"Mening to'lovlarim\" + countdown",
        "Hozir to'lash: Click / Payme / Humo / Uzcard bir tugmada",
        "Chek foto yuborish (offline naqd to'lov uchun)",
        "Muddatdan oldin yopish kalkulyatori",
        "Shartnoma PDF mijoz tomonidan yuklab olish",
        "Telefon do'koni paketi: IMEI tracking + Kafil + Ish joyi / oylik",
      ],
    },
    {
      quarter: '2026 · 4-chorak',
      title: 'Risk tarmog\'i + Hisobotlar',
      state: 'planned',
      items: [
        "Cross-tenant qora ro'yxat (opt-in tarmoq) — JSHSHIR hash bilan",
        "Mijoz risk skori: ichki tarix + tashqi signal'lar",
        "Hisobotlar paketi: aging, cash flow, sotuvchi performance, margin",
        "Sotuvchi komissiya hisobi + smena boshqaruvi",
        "PDF + CSV + Excel eksport har bir hisobotda",
        "SMS fallback (Eskiz.uz) — Telegram'siz mijozlar uchun",
      ],
    },
    {
      quarter: '2027 · 1-chorak',
      title: "Plan editor + O'sish",
      state: 'planned',
      items: [
        "Self-service signup + 14 kun trial avtomatik provision",
        "Platform admin plan editor (capability flag toggle)",
        "Per-installment Custom tarif: avto-taklif + self-service switch",
        "Billing avtomatlashtirish: invoice / dunning / suspend",
        "Stock movements + Excel/CSV import (mavjud bazadan ko'chish)",
        "Mahsulot kam qoldi alert (minimum stock threshold)",
      ],
    },
    {
      quarter: '2027 · 2-chorak+',
      title: 'Integratsiyalar va kengayish',
      state: 'planned',
      items: [
        "1C / SmartUp eksport + REST API + outbound webhook",
        "Soliq Komiteti fiskalizatsiyasi (online chek)",
        "Refund / restructuring / partial payment flow",
        "Murabaha (Islamic finance) hisob-kitobi",
        "Multi-filial (branches) bitta tenant ostida",
        "Telegram Stars to'lovi va React Native mobil ilova",
      ],
    },
  ],
  ru: [
    {
      quarter: '2026 · Q1',
      title: 'MVP и фундамент платформы',
      state: 'done',
      items: [
        'Мульти-тенант Postgres схема (21 таблица, 12 enum)',
        'Вход через Telegram OAuth 2.0 + Mini-App initData',
        'Лендинг, форма Demo, форма Контакты',
        'Деплой на Cloudflare Pages + Fly.io + Supabase + Upstash Redis',
        'Настройки тенанта (5 вкладок) + CRUD сотрудников + сервис уведомлений',
        'Capability-флаги тарифов + приглашения (клиент + сотрудник)',
        'Каталог товаров: категория → бренд → модель',
      ],
    },
    {
      quarter: '2026 · Q2',
      title: 'Автоматизация и договор',
      state: 'in-progress',
      items: [
        'Ежедневный cron: пометка просрочки + начисление пени',
        'Авто-напоминания (за 3 / 1 / 0 дней)',
        'Календарь праздников Узбекистана (пропуск напоминаний)',
        'Генератор PDF договора (юридический шаблон UZ)',
        'Pro: загрузка собственного шаблона договора',
        'PDF чека (A4 + термопринтер 80мм)',
      ],
    },
    {
      quarter: '2026 · Q3',
      title: 'Клиентское Mini-App + Click/Payme',
      state: 'planned',
      items: [
        'Полная интеграция Click + Payme (sandbox + prod)',
        'Mini-App клиента: «Мои рассрочки» + обратный отсчёт',
        'Оплатить сейчас: Click / Payme / Humo / Uzcard одной кнопкой',
        'Отправка фото чека (для офлайн оплаты наличными)',
        'Калькулятор досрочного погашения',
        'Скачивание PDF договора клиентом',
        'Пакет для телефонных магазинов: IMEI + поручитель + место работы',
      ],
    },
    {
      quarter: '2026 · Q4',
      title: 'Сеть рисков + Отчёты',
      state: 'planned',
      items: [
        'Кросс-тенант чёрный список (opt-in сеть) — по хешу ЖШШИР',
        'Скоринг риска: внутренняя история + внешние сигналы',
        'Отчёты: aging, cash flow, продавцы, маржа',
        'Расчёт комиссий продавцов + управление сменой',
        'Экспорт PDF + CSV + Excel в каждом отчёте',
        'SMS fallback (Eskiz.uz) — для клиентов без Telegram',
      ],
    },
    {
      quarter: '2027 · Q1',
      title: 'Редактор тарифов + Рост',
      state: 'planned',
      items: [
        'Self-service регистрация + автоматический 14-дневный trial',
        'Редактор тарифов в админке (toggle capability-флагов)',
        'Per-installment Custom тариф: авто-предложение + self-service переход',
        'Автоматизация биллинга: счета / dunning / suspend',
        'Движения склада + импорт из Excel/CSV',
        'Алерт о низком остатке (минимальный порог)',
      ],
    },
    {
      quarter: '2027 · Q2+',
      title: 'Интеграции и расширение',
      state: 'planned',
      items: [
        '1С / SmartUp экспорт + REST API + исходящие webhook',
        'Фискализация Налогового комитета (онлайн-чек)',
        'Возврат / реструктуризация / частичные платежи',
        'Расчёт «Мурабаха» (исламский финансинг)',
        'Мультифилиал (несколько точек одного тенанта)',
        'Оплата Telegram Stars и мобильное приложение (React Native)',
      ],
    },
  ],
};

export default function RoadmapPage() {
  const { locale } = useParams<{ locale?: string }>();
  const lng = (locale ?? 'uz') as 'uz' | 'ru';
  const t = COPY[lng];

  return (
    <PublicShell>
      <section className="border-b border-line py-16">
        <Container>
          <div className="kicker text-accent">{t.kicker}</div>
          <h1 className="mt-2 text-[40px] sm:text-[56px] font-semibold tracking-tight leading-[1.05]">{t.title}</h1>
          <p className="mt-4 max-w-2xl text-ink-soft text-[17px]">{t.sub}</p>
        </Container>
      </section>

      <section className="py-12">
        <Container className="max-w-3xl">
          <ol className="relative space-y-10 pl-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-line">
            {ROADMAP[lng].map((m) => <Step key={m.quarter} m={m} lng={lng} />)}
          </ol>
        </Container>
      </section>
    </PublicShell>
  );
}

function Step({ m, lng }: { m: Milestone; lng: 'uz' | 'ru' }) {
  return (
    <li className="relative">
      <span className={cn(
        'absolute -left-[19px] top-1 grid h-5 w-5 place-items-center rounded-full ring-4 ring-cream',
        m.state === 'done' && 'bg-success text-white',
        m.state === 'in-progress' && 'bg-accent text-white',
        m.state === 'planned' && 'bg-line text-muted',
      )}>
        {m.state === 'done' && <Check size={11} />}
        {m.state === 'in-progress' && <Sparkles size={11} />}
        {m.state === 'planned' && <Circle size={9} />}
      </span>
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="font-mono text-[12px] uppercase tracking-wider text-muted">{m.quarter}</span>
        <h2 className="text-xl font-semibold tracking-tight">{m.title}</h2>
        <StateBadge state={m.state} lng={lng} />
      </div>
      <ul className="mt-4 space-y-2 text-sm text-ink-soft">
        {m.items.map((it) => (
          <li key={it} className="flex items-start gap-2">
            <span className={cn(
              'mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full',
              m.state === 'done' ? 'bg-success' : m.state === 'in-progress' ? 'bg-accent' : 'bg-ink/30',
            )} />
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

function StateBadge({ state, lng }: { state: Milestone['state']; lng: 'uz' | 'ru' }) {
  const label =
    state === 'done' ? (lng === 'ru' ? 'Сделано' : 'Bajarildi') :
    state === 'in-progress' ? (lng === 'ru' ? 'В работе' : 'Jarayonda') :
    (lng === 'ru' ? 'Запланировано' : 'Rejada');
  const tone =
    state === 'done' ? 'bg-[color:var(--c-success-soft)] text-success' :
    state === 'in-progress' ? 'bg-[color:var(--c-accent-soft)] text-accent' :
    'bg-line text-muted';
  return (
    <span className={cn('inline-flex items-center rounded-pill px-2.5 py-0.5 text-[11px] font-medium', tone)}>
      {label}
    </span>
  );
}

const COPY = {
  uz: { kicker: "YO'L XARITASI", title: "Hozir va keyingi qadamlar.",  sub: "Muddato ochiq jadvalda ishlaydi — nima qilingani, nima ustida va keyin nima keladi." },
  ru: { kicker: 'ROADMAP',        title: 'Сейчас и следующие шаги.',  sub: 'Muddato работает по открытой дорожной карте — что сделано, что в работе и что дальше.' },
} as const;
