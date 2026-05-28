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
      title: 'MVP va birinchi tenant',
      state: 'done',
      items: [
        "Multi-tenant Postgres schema (21 jadval, 12 enum)",
        "Telegram OAuth 2.0 + Mini-App initData kirish",
        "Landing, Demo formasi, Bog'lanish formasi",
        "Cloudflare Pages + Fly.io + Supabase + Upstash Redis deploy",
        "Tariflar (Lite / Pro / Scale) seedingi",
      ],
    },
    {
      quarter: '2026 · 2-chorak',
      title: 'CRUD va kunlik ish jarayoni',
      state: 'in-progress',
      items: [
        "Tenant uchun mijoz / mahsulot / bo'lib to'lash / to'lov CRUD endpoint'lari",
        "Yangi mijoz va sotuv yaratish form'lari (wizard)",
        "Chek foto upload (Supabase Storage)",
        "Sotuvchi (Xodim) ko'rinishi va kunlik smena ekrani",
        "Audit jurnali va export (PDF / CSV)",
      ],
    },
    {
      quarter: '2026 · 3-chorak',
      title: 'Avtomatlashtirish',
      state: 'planned',
      items: [
        "Click va Payme to'liq ulanish (sandbox + prod)",
        "Avto-eslatma scheduler (Redis queue + bot)",
        "Xabarnomalar composer (broadcast jadvallari)",
        "Bo'lib to'lash kalkulyatori — boshlang'ich / oylik / ustama",
        "Brendlangan bot (Pro tarif uchun)",
      ],
    },
    {
      quarter: '2026 · 4-chorak',
      title: 'O\'sish va integratsiyalar',
      state: 'planned',
      items: [
        "Reklama kampaniyalari va referral dasturi",
        "1C eksport va REST API",
        "Mobil ilova (React Native)",
        "Telegram Stars to'lovi",
      ],
    },
  ],
  ru: [
    {
      quarter: '2026 · Q1',
      title: 'MVP и первый тенант',
      state: 'done',
      items: [
        'Мульти-тенант Postgres схема (21 таблица, 12 enum)',
        'Вход через Telegram OAuth 2.0 + Mini-App initData',
        'Лендинг, форма Demo, форма Контакты',
        'Деплой на Cloudflare Pages + Fly.io + Supabase + Upstash Redis',
        'Заполнение тарифов (Lite / Pro / Scale)',
      ],
    },
    {
      quarter: '2026 · Q2',
      title: 'CRUD и ежедневный рабочий цикл',
      state: 'in-progress',
      items: [
        'Tenant CRUD: клиенты / товары / рассрочки / платежи',
        'Мастер создания клиента и продажи',
        'Загрузка чеков (Supabase Storage)',
        'Кабинет продавца и экран смены',
        'Журнал аудита и экспорт (PDF / CSV)',
      ],
    },
    {
      quarter: '2026 · Q3',
      title: 'Автоматизация',
      state: 'planned',
      items: [
        'Полная интеграция Click и Payme (sandbox + prod)',
        'Авто-напоминания (Redis queue + бот)',
        'Конструктор рассылок',
        'Калькулятор: первый взнос / ежемесячный / надбавка',
        'Бот под брендом (для Pro)',
      ],
    },
    {
      quarter: '2026 · Q4',
      title: 'Рост и интеграции',
      state: 'planned',
      items: [
        'Рекламные кампании и реферальная программа',
        'Экспорт в 1С и REST API',
        'Мобильное приложение (React Native)',
        'Оплата Telegram Stars',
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
