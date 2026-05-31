import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight, Bell, Calculator, Check, ChevronDown, CreditCard, MessageSquare,
  ShieldCheck, Smartphone, Wallet,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { PublicHeader, PublicFooter } from '@/components/marketing/PublicLayout';
import { cn } from '@/lib/cn';
import { usePublicPlans, type PublicPlan } from '@/lib/queries';
import { money } from '@/lib/format';

// Nav lives in <PublicHeader />.

export default function LandingPage() {
  const { i18n } = useTranslation();
  const { locale } = useParams<{ locale?: string }>();
  const lng = (locale ?? i18n.language ?? 'uz') as 'uz' | 'ru';

  return (
    <div className="min-h-screen bg-cream text-ink">
      <PublicHeader lng={lng} />
      <Hero lng={lng} />
      <HowItWorks lng={lng} />
      <Features lng={lng} variant="teaser" />
      <ProductTour lng={lng} variant="teaser" />
      <Stats lng={lng} />
      <Pricing lng={lng} variant="teaser" />
      <Faq lng={lng} />
      <FinalCta lng={lng} />
      <PublicFooter lng={lng} />
    </div>
  );
}

// ── Header ──────────────────────────────────────────────────────────────────
// SiteHeader removed — landing now uses the shared <PublicHeader />.

// ── Hero ────────────────────────────────────────────────────────────────────
function Hero({ lng }: { lng: 'uz' | 'ru' }) {
  return (
    <section className="border-b border-line">
      <Container className="grid grid-cols-1 gap-12 py-16 lg:grid-cols-2 lg:py-24">
        <div>
          <span className="inline-flex items-center gap-2 rounded-pill border border-line bg-surface px-3 py-1 text-[12px] text-ink-soft">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            {tCopy(lng, 'hero.tag')}
          </span>
          <h1 className="mt-6 text-[36px] sm:text-[52px] lg:text-[68px] font-semibold leading-[1.05] sm:leading-[1.02] tracking-tight break-words">
            {tCopy(lng, 'hero.title.l1')}{' '}
            <span className="text-accent">{tCopy(lng, 'hero.title.accent')}</span>{' '}
            {tCopy(lng, 'hero.title.l2')}
          </h1>
          <p className="mt-6 max-w-[560px] text-ink-soft text-[17px] leading-relaxed">
            {tCopy(lng, 'hero.sub')}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to={`/${lng}/signup`}>
              <Button variant="dark" size="lg">
                {tCopy(lng, 'cta.tryDemo')} <ArrowRight size={18} />
              </Button>
            </Link>
            <Link to={`/${lng}/demo`}>
              <Button variant="outline" size="lg">
                {tCopy(lng, 'cta.talkToSales')}
              </Button>
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted">
            {(tCopy(lng, 'hero.socialProof') as string).split('·').map((chip, i) => (
              <span key={i} className="inline-flex items-center gap-1.5">
                <Check size={15} className="text-success" /> {chip.trim()}
              </span>
            ))}
          </div>
        </div>

        <HeroIllustration lng={lng} />
      </Container>
    </section>
  );
}

/** Real product screenshot (web dashboard + mobile companion) rendered as a
 *  single responsive image so it scales cleanly on resize — no coded mockup. */
function HeroIllustration({ lng }: { lng: 'uz' | 'ru' }) {
  return (
    <div className="flex items-center justify-center lg:justify-end">
      <img
        src="/hero-dashboard.png"
        alt={lng === 'ru'
          ? 'Панель Muddato — веб и мобильная версия'
          : "Muddato paneli — web va mobil ko'rinish"}
        width={1446}
        height={1114}
        loading="eager"
        decoding="async"
        className="h-auto w-full max-w-[560px]"
      />
    </div>
  );
}

// ── Trust bar ───────────────────────────────────────────────────────────────
// ── How it works ────────────────────────────────────────────────────────────
function HowItWorks({ lng }: { lng: 'uz' | 'ru' }) {
  const steps = [1, 2, 3] as const;
  return (
    <section id="how" className="border-b border-line py-20">
      <Container>
        <div className="kicker text-accent">{tCopy(lng, 'how.kicker')}</div>
        <h2 className="mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight">
          {tCopy(lng, 'how.title')}
        </h2>
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {steps.map((n) => (
            <article key={n} className="card p-7">
              <div className="font-mono text-sm text-muted">{String(n).padStart(2, '0')}</div>
              <h3 className="mt-3 text-xl font-semibold tracking-tight">{tCopy(lng, `how.step${n}.title`)}</h3>
              <p className="mt-3 text-sm text-ink-soft leading-relaxed">{tCopy(lng, `how.step${n}.body`)}</p>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}

// ── Features grid ───────────────────────────────────────────────────────────
export function Features({ lng, variant = 'full' }: { lng: 'uz' | 'ru'; variant?: 'full' | 'teaser' }) {
  const allItems = [
    { key: 'calc',     icon: Calculator    },
    { key: 'payment',  icon: Wallet        },
    { key: 'reminder', icon: Bell          },
    { key: 'roles',    icon: ShieldCheck   },
    { key: 'reports',  icon: CreditCard    },
    { key: 'bot',      icon: MessageSquare },
  ] as const;
  const teaser = variant === 'teaser';
  const items = teaser ? allItems.slice(0, 3) : allItems;
  return (
    <section id="features" className="border-b border-line py-20">
      <Container>
        <div className="kicker text-accent">{tCopy(lng, 'features.kicker')}</div>
        <h2 className="mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight">
          {tCopy(lng, 'features.title')}
        </h2>
        <p className="mt-4 max-w-2xl text-ink-soft">{tCopy(lng, 'features.sub')}</p>

        <div className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ key, icon: Icon }) => (
            <div key={key} className="bg-surface p-6">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-[color:var(--c-accent-soft)] text-accent">
                <Icon size={18} />
              </div>
              <h3 className="mt-4 font-semibold tracking-tight">{tCopy(lng, `features.${key}.title`)}</h3>
              <p className="mt-2 text-sm text-ink-soft">{tCopy(lng, `features.${key}.body`)}</p>
            </div>
          ))}
        </div>

        {teaser && (
          <Link to={`/${lng}/features`}
                className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:gap-2.5 transition-all">
            {tCopy(lng, 'more.features')} <ArrowRight size={15} />
          </Link>
        )}
      </Container>
    </section>
  );
}

// ── Product tour — single dashboard snapshot (no tabs) ─────────────────────
export function ProductTour({ lng, variant = 'full' }: { lng: 'uz' | 'ru'; variant?: 'full' | 'teaser' }) {
  if (variant === 'teaser') {
    return (
      <section id="product" className="border-b border-line bg-surface py-20">
        <Container>
          <div className="kicker text-accent">{tCopy(lng, 'tour.kicker')}</div>
          <h2 className="mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight">
            {tCopy(lng, 'tour.title')}
          </h2>
          <p className="mt-4 max-w-2xl text-ink-soft">{tCopy(lng, 'tour.overview.body')}</p>
          <Link to={`/${lng}/product`}
                className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:gap-2.5 transition-all">
            {tCopy(lng, 'more.product')} <ArrowRight size={15} />
          </Link>
        </Container>
      </section>
    );
  }
  return <ProductTourFull lng={lng} />;
}

const TOUR_TABS = ['overview', 'customers', 'installments', 'payments', 'broadcasts'] as const;

function ProductTourFull({ lng }: { lng: 'uz' | 'ru' }) {
  const [tab, setTab] = useState<(typeof TOUR_TABS)[number]>('overview');
  return (
    <section id="product" className="border-b border-line bg-surface py-20">
      <Container>
        <div className="kicker text-accent">{tCopy(lng, 'tour.kicker')}</div>
        <h2 className="mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight">
          {tCopy(lng, 'tour.title')}
        </h2>

        {/* Tab pills — switch the feature being explained. */}
        <div className="mt-8 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {TOUR_TABS.map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`shrink-0 rounded-pill px-4 py-2 text-sm font-medium transition ${
                tab === k ? 'bg-ink text-white' : 'border border-line bg-surface text-ink-soft hover:text-ink'
              }`}
            >
              {tCopy(lng, `tour.tabs.${k}`)}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <h3 className="text-2xl font-semibold tracking-tight">{tCopy(lng, `tour.${tab}.title`)}</h3>
            <p className="mt-3 text-ink-soft">{tCopy(lng, `tour.${tab}.body`)}</p>
          </div>
          <div className="overflow-hidden rounded-card border border-line bg-cream p-3 shadow-pop sm:p-5">
            <img
              src="/hero-dashboard.png"
              alt={tCopy(lng, `tour.${tab}.title`)}
              width={1456}
              height={1114}
              loading="lazy"
              className="w-full rounded-xl"
            />
          </div>
        </div>
      </Container>
    </section>
  );
}

// ── Stats ──────────────────────────────────────────────────────────────────
function Stats({ lng }: { lng: 'uz' | 'ru' }) {
  const items = [
    { val: '14',   key: 'freeDays'  },
    { val: '3',    key: 'setupMin'  },
    { val: '24/7', key: 'reminders' },
    { val: '0%',   key: 'hiddenFee' },
  ];
  return (
    <section id="audience" className="border-b border-line py-20">
      <Container>
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
          {items.map(({ val, key }) => (
            <div key={key}>
              <div className="text-[40px] sm:text-[56px] font-semibold tracking-tight leading-none">{val}</div>
              <div className="mt-2 text-sm text-ink-soft">{tCopy(lng, `stats.${key}`)}</div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

// ── Pricing ────────────────────────────────────────────────────────────────
export function Pricing({ lng, variant = 'full' }: { lng: 'uz' | 'ru'; variant?: 'full' | 'teaser' }) {
  // Fully data-driven from the DB (GET /plans/public → only is_public plans).
  const { data: live, isLoading, isError, refetch } = usePublicPlans();
  const plans = live ?? [];
  const planName = (p: PublicPlan) => (lng === 'ru' ? p.name_ru : p.name_uz);
  const fmt = (n: number | null | undefined) => (n == null ? '∞' : new Intl.NumberFormat('uz').format(n));
  const isFlex = (p: PublicPlan) => p.max_active_installments === 0 && !!p.overage?.contract?.enabled;
  const notes = lng === 'ru' ? PRICING_NOTES_RU : PRICING_NOTES_UZ;

  return (
    <section id="pricing" className="border-b border-line bg-surface py-20">
      <Container>
        <div className="kicker text-accent">{tCopy(lng, 'pricing.kicker')}</div>
        <h2 className="mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight">
          {tCopy(lng, 'pricing.title')}
        </h2>
        <p className="mt-4 max-w-2xl text-ink-soft">{tCopy(lng, 'pricing.sub')}</p>

        {isLoading && !live ? (
          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-[420px] animate-pulse rounded-card border border-line bg-surface"
              />
            ))}
          </div>
        ) : isError && (!live || live.length === 0) ? (
          <div className="mt-12 grid grid-cols-1">
            <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-card border border-line bg-surface p-8 text-center">
              <p className="text-ink-soft">
                {lng === 'ru'
                  ? 'Не удалось загрузить тарифы. Попробуйте ещё раз.'
                  : "Tariflarni yuklab bo'lmadi. Qayta urinib ko'ring."}
              </p>
              <Button variant="outline" size="md" onClick={() => refetch()}>
                {lng === 'ru' ? 'Повторить' : 'Qayta urinish'}
              </Button>
            </div>
          </div>
        ) : (
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {plans.map((p) => {
            const popular = p.is_popular;
            const cov = p.overage?.contract;
            return (
              <article key={p.code} className={cn(
                'flex flex-col rounded-card border p-6 shadow-card',
                popular ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink',
              )}>
                {popular && (
                  <div className="mb-2 inline-flex w-fit rounded-pill bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    {lng === 'ru' ? 'Самый популярный' : 'Eng ommabop'}
                  </div>
                )}
                <div className={cn('text-[11px] font-medium uppercase tracking-kicker', popular ? 'text-white/70' : 'text-accent')}>
                  {planName(p)}
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  {p.is_contact_sales ? (
                    <span className="text-[30px] font-semibold tracking-tight">{lng === 'ru' ? 'Договорная' : 'Kelishiladi'}</span>
                  ) : (
                    <>
                      <span className="text-[34px] font-semibold tracking-tight">{money(p.price_monthly)}</span>
                      <span className={cn('text-sm', popular ? 'text-white/70' : 'text-muted')}>{lng === 'ru' ? 'сум/мес' : 'soʻm/oy'}</span>
                    </>
                  )}
                </div>
                {isFlex(p) && cov ? (
                  <div className={cn('mt-1 text-[12px]', popular ? 'text-white/85' : 'text-ink-soft')}>
                    {lng === 'ru'
                      ? `+ ${money(cov.price)} сум за каждый активный договор`
                      : `+ har bir aktiv shartnoma uchun ${money(cov.price)} soʻm`}
                  </div>
                ) : (!p.is_contact_sales && cov?.enabled ? (
                  <div className={cn('mt-1 text-[12px]', popular ? 'text-white/70' : 'text-muted')}>
                    {lng === 'ru'
                      ? `Сверх лимита: ${money(cov.price)} сум / договор`
                      : `Limitdan oshsa: ${money(cov.price)} soʻm / shartnoma`}
                  </div>
                ) : null)}

                <ul className={cn('mt-5 space-y-2 text-sm', popular ? 'text-white' : 'text-ink-soft')}>
                  {([
                    [lng === 'ru' ? 'Активные договоры' : 'Faol shartnomalar', fmt(p.max_active_installments)],
                    [lng === 'ru' ? 'Сотрудники' : 'Xodimlar', fmt(p.max_staff)],
                    [lng === 'ru' ? 'Филиалы' : 'Filiallar', fmt(p.max_branches)],
                    [lng === 'ru' ? 'Рассылки / мес' : 'Broadcast / oy', fmt(p.caps.broadcasts_per_month)],
                  ] as const).map(([label, val]) => (
                    <li key={label} className="flex items-center justify-between gap-2">
                      <span className={cn(popular ? 'text-white/80' : 'text-muted')}>{label}</span>
                      <span className="font-medium tabular-nums">{val}</span>
                    </li>
                  ))}
                </ul>

                {isFlex(p) && (
                  <div className={cn('mt-3 rounded-xl px-3 py-2 text-[12px]', popular ? 'bg-white/10 text-white/90' : 'bg-[color:var(--c-accent-soft)] text-ink-soft')}>
                    {lng === 'ru'
                      ? 'Для бизнеса с малым числом клиентов и длинными рассрочками'
                      : 'Kam mijozli, uzoq muddatli savdolar uchun'}
                  </div>
                )}

                <div className="mt-auto pt-6">
                  <Link to={p.is_contact_sales ? `/${lng}/demo` : `/${lng}/signup?plan=${p.code}`} className="block">
                    <Button variant={popular ? 'primary' : 'dark'} block size="md">
                      {p.is_contact_sales
                        ? (lng === 'ru' ? 'Связаться' : 'Bogʻlanish')
                        : (lng === 'ru' ? 'Попробовать' : 'Sinab koʻrish')}
                    </Button>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
        )}

        {/* Subscription + overage explanation */}
        <div className="mt-8 grid gap-2 text-sm text-ink-soft sm:grid-cols-2">
          {notes.map((n, i) => (
            <div key={i} className="flex items-start gap-2">
              <Check size={15} className="mt-0.5 shrink-0 text-success" />
              <span>{n}</span>
            </div>
          ))}
        </div>

        {variant === 'teaser' ? (
          <Link to={`/${lng}/pricing`}
                className="mt-10 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:gap-2.5 transition-all">
            {tCopy(lng, 'more.pricing')} <ArrowRight size={15} />
          </Link>
        ) : (
          <PricingMatrix lng={lng} plans={plans} />
        )}
      </Container>
    </section>
  );
}

const PRICING_NOTES_UZ = [
  'Har bir tarifda oylik obuna bor.',
  'Tarif limitidan oshsangiz, qoʻshimcha foydalanish alohida hisoblanadi.',
  'Kichik bizneslar kam toʻlab boshlashi mumkin.',
  'Biznes oʻsgani sari tarifni yangilash mumkin.',
  'Flex — kam mijozli, lekin uzoq muddatli shartnomalar bilan ishlaydigan bizneslar uchun.',
];
const PRICING_NOTES_RU = [
  'В каждом тарифе есть месячная подписка.',
  'При превышении лимита тарифа доппользование считается отдельно.',
  'Малый бизнес может начать с небольшой оплаты.',
  'По мере роста бизнеса тариф можно повысить.',
  'Flex — для бизнеса с малым числом клиентов, но длинными договорами.',
];

// ── Feature comparison matrix (data-driven from the live plans) ─────────────
function PricingMatrix({ lng, plans }: { lng: 'uz' | 'ru'; plans: PublicPlan[] }) {
  type Cell = boolean | string | number;
  const ru = lng === 'ru';
  if (!plans.length) return null;
  const num = (n: number | null | undefined): Cell => (n == null ? '∞' : new Intl.NumberFormat('uz').format(n));
  const feat = (p: PublicPlan, k: string): Cell => !!p.features?.[k];

  const rows: { label: string; val: (p: PublicPlan) => Cell }[] = [
    { label: ru ? 'Сотрудники' : 'Xodimlar', val: (p) => num(p.max_staff) },
    { label: ru ? 'Активные договоры' : 'Faol shartnomalar', val: (p) => num(p.max_active_installments) },
    { label: ru ? 'Филиалы' : 'Filiallar', val: (p) => num(p.max_branches) },
    { label: ru ? 'Кастомные поля' : 'Maxsus maydonlar', val: (p) => num(p.caps.max_custom_fields) },
    { label: ru ? 'Рассылки / мес' : 'Broadcast / oy', val: (p) => num(p.caps.broadcasts_per_month) },
    { label: ru ? 'Telegram-бот + WebApp' : 'Telegram bot + WebApp', val: (p) => feat(p, 'telegram_bot') },
    { label: ru ? 'Click + Payme + наличные' : 'Click + Payme + naqd', val: (p) => feat(p, 'click') },
    { label: ru ? 'Автонапоминания' : 'Avtomatik eslatmalar', val: (p) => feat(p, 'reminders') },
    { label: ru ? 'Управление клиентами' : 'Mijozlar boshqaruvi', val: (p) => feat(p, 'customer_management') },
    { label: ru ? 'История платежей' : "Toʻlovlar tarixi", val: (p) => feat(p, 'payment_history') },
    { label: ru ? 'Экспорт в Excel' : 'Excel eksport', val: (p) => feat(p, 'excel_export') },
    { label: ru ? 'Журнал аудита' : 'Audit jurnali', val: (p) => feat(p, 'audit_logs') },
    { label: ru ? 'Базовые отчёты' : 'Asosiy hisobotlar', val: (p) => feat(p, 'basic_reports') },
    { label: ru ? 'Расширенные отчёты' : 'Kengaytirilgan hisobotlar', val: (p) => feat(p, 'advanced_reports') },
    { label: ru ? 'Мультифилиальность' : "Koʻp filial", val: (p) => feat(p, 'multi_branch') },
    { label: ru ? 'Расчёт комиссии' : 'Komissiya hisoblash', val: (p) => feat(p, 'commission') },
    { label: ru ? 'Мониторинг рисков' : 'Risk monitoringi', val: (p) => feat(p, 'risk_monitoring') },
    { label: ru ? 'Загрузка PDF-шаблонов' : 'PDF shablon yuklash', val: (p) => feat(p, 'pdf_template_upload') },
    { label: ru ? 'API-ключи' : 'API kalitlar', val: (p) => feat(p, 'api_keys') },
    { label: 'Webhooks', val: (p) => feat(p, 'webhooks') },
    { label: ru ? 'Свой домен' : 'Maxsus domen', val: (p) => feat(p, 'custom_domain') },
    { label: 'White label', val: (p) => feat(p, 'white_label') },
    { label: ru ? 'Приоритетная поддержка' : 'Prioritet qoʻllab-quvvatlash', val: (p) => feat(p, 'support_high') || feat(p, 'support_standard') },
    { label: ru ? 'Персональный менеджер' : 'Shaxsiy menejer', val: (p) => feat(p, 'account_manager') },
    { label: ru ? 'Овередж разрешён' : 'Overage ruxsat', val: (p) => !!p.overage?.contract?.enabled },
    { label: ru ? 'Цена доп. договора' : 'Qoʻshimcha shartnoma narxi',
      val: (p) => (p.overage?.contract?.enabled ? `${money(p.overage.contract.price)}` : '—') },
  ];

  const renderCell = (v: Cell) => {
    if (v === true) return <Check size={16} className="mx-auto text-success" />;
    if (v === false) return <span className="mx-auto inline-block h-px w-4 bg-line align-middle" />;
    return <span className="text-sm tabular-nums">{v}</span>;
  };

  return (
    <div className="mt-12 card overflow-x-auto p-0">
      <table className="w-full min-w-[640px]">
        <thead>
          <tr className="border-b border-line">
            <th className="px-5 py-4 text-left text-[11px] font-medium uppercase tracking-kicker text-muted">
              {ru ? 'Сравнение возможностей' : 'Imkoniyatlar taqqoslash'}
            </th>
            {plans.map((p) => (
              <th key={p.code} className={cn(
                'border-l px-4 py-4 text-center text-[11px] font-medium uppercase tracking-kicker',
                p.is_popular ? 'border-ink bg-ink/[0.03] text-ink' : 'border-line text-ink-soft',
              )}>
                {lng === 'ru' ? p.name_ru : p.name_uz}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-line last:border-0">
              <td className="px-5 py-3 text-sm">{r.label}</td>
              {plans.map((p) => (
                <td key={p.code} className={cn('border-l border-line px-4 py-3 text-center', p.is_popular && 'bg-ink/[0.015]')}>
                  {renderCell(r.val(p))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── FAQ ────────────────────────────────────────────────────────────────────
function Faq({ lng }: { lng: 'uz' | 'ru' }) {
  const qs = [1, 2, 3, 4, 5, 6] as const;
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="border-b border-line bg-surface py-20">
      <Container className="max-w-3xl">
        <div className="kicker text-accent">{tCopy(lng, 'faq.kicker')}</div>
        <h2 className="mt-2 text-[36px] sm:text-[44px] font-semibold tracking-tight">
          {tCopy(lng, 'faq.title')}
        </h2>
        <p className="mt-3 text-ink-soft">{tCopy(lng, 'faq.sub')}</p>

        <ul className="mt-10 divide-y divide-line border-y border-line">
          {qs.map((i) => {
            const isOpen = open === i;
            return (
              <li key={i}>
                <button
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-6 py-5 text-left text-base font-medium"
                >
                  <span>{tCopy(lng, `faq.q${i}.q`)}</span>
                  <ChevronDown size={18} className={cn('shrink-0 transition', isOpen && 'rotate-180')} />
                </button>
                {isOpen && (
                  <p className="pb-6 pr-8 text-sm text-ink-soft leading-relaxed">
                    {tCopy(lng, `faq.q${i}.a`)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}

// ── Final CTA ──────────────────────────────────────────────────────────────
function FinalCta({ lng }: { lng: 'uz' | 'ru' }) {
  return (
    <section id="contact" className="bg-ink py-20 text-white">
      <Container className="text-center">
        <h2 className="mx-auto max-w-3xl text-[36px] sm:text-[52px] font-semibold tracking-tight">
          {tCopy(lng, 'finalCta.title')}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-white/70">{tCopy(lng, 'finalCta.sub')}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to={`/${lng}/signup`}>
            <Button variant="primary" size="lg">
              {tCopy(lng, 'cta.tryDemo')} <ArrowRight size={18} />
            </Button>
          </Link>
          <Link to={`/${lng}/demo`}>
            <Button variant="outline" size="lg" className="border-white/20 bg-transparent text-white hover:bg-white/5">
              {tCopy(lng, 'cta.talkToSales')}
            </Button>
          </Link>
          <Link to="/auth/login">
            <Button variant="outline" size="lg" className="border-white/20 bg-transparent text-white hover:bg-white/5">
              <Smartphone size={16} /> {tCopy(lng, 'cta.signIn')}
            </Button>
          </Link>
        </div>
      </Container>
    </section>
  );
}

// SiteFooter removed — landing now uses the shared <PublicFooter />.

// ── Local copy table ───────────────────────────────────────────────────────
// Kept inline so the landing ships independently of the rest of i18n. Real
// translations stay in src/i18n/locales/* for the app shell.
const COPY: Record<'uz' | 'ru', Record<string, string>> = {
  uz: {
    'nav.product': 'Mahsulot',
    'nav.pricing': 'Tariflar',
    'nav.audience': 'Kim foydalanadi',
    'nav.faq': 'FAQ',
    'nav.contact': "Bog'lanish",
    'cta.startDemo': 'Demo botni ishga tushiring',
    'cta.tryDemo': 'Demoni sinab ko‘rish',
    'cta.talkToSales': 'Savdo bilan bog‘lanish',
    'cta.signIn': 'Kirish',
    'cta.watchVideo': "Video ko'rish (1:42)",
    'hero.tag': 'v0.4 chiqdi · Demo bot 14 kun bepul',
    'hero.title.l1': "Bo'lib to'lashni",
    'hero.title.accent': "Telegram'da",
    'hero.title.l2': 'boshqaring.',
    'hero.sub': "Mijoz, mahsulot, to'lov, eslatma — bitta botda. O'z brendingiz, o'z shartlaringiz. 3 daqiqada o'rnatasiz, 14 kun bepul sinab ko'rasiz.",
    'hero.socialProof': "Karta kerak emas · 14 kun bepul · 3 daqiqada o'rnatasiz",

    'how.kicker': 'QANDAY ISHLAYDI',
    'how.title': '3 daqiqada ishga tushadi',
    'how.step1.title': 'Demo botingizni yarating',
    'how.step1.body': "BotFather'dan token oling, @MuddatoBot'ga yuboring. O'z brendingiz bilan bo'lib to'lash boti tayyor — 14 kun bepul.",
    'how.step2.title': "Mahsulot va mijozlarni qo'shing",
    'how.step2.body': "Apple, Samsung, Xiaomi — platforma katalogidan tanlang. Mijozni Telegram orqali taklif qiling. Shartni siz belgilaysiz.",
    'how.step3.title': "Sotuvni boshlang",
    'how.step3.body': "Birinchi savdo — bir necha tugmada. Telegram'da chek, panel'da hisobot. Eslatmalar avtomatik ishlaydi.",

    'more.features': "Barcha imkoniyatlar",
    'more.product': "Mahsulot bilan tanishish",
    'more.pricing': "To'liq taqqoslash jadvali",

    'features.kicker': 'IMKONIYATLAR',
    'features.title': "Bir CRM, butun bo'lib to'lash biznesi.",
    'features.sub': "1C, Excel, qog'oz daftarlar — hammasi bitta panelda. Mijoz Telegram'dan chiqmaydi, siz panel'dan chiqmaysiz.",
    'features.calc.title': "Bo'lib to'lash kalkulyatori",
    'features.calc.body': "Boshlang'ich, oylik, ustama — bir necha variant chiqaring va mijozga yuboring.",
    'features.payment.title': "Telegram'da to'lov",
    'features.payment.body': 'Chek yuborsin, siz tasdiqlaysiz. UzCard, Humo, Click, Payme yoki naqd.',
    'features.reminder.title': 'Avto-eslatma',
    'features.reminder.body': "Telegram'da yumshoq turtki: 3 kun oldin, 1 kun oldin, kun bo'yi. Sizning matningiz.",
    'features.roles.title': 'Xodim rollari',
    'features.roles.body': "Sotuvchi faqat sotadi, ega esa hammasini ko'radi. Audit jurnali — har bir o'zgarish.",
    'features.reports.title': 'Hisobot va eksport',
    'features.reports.body': "Tushum, qarzdorlik, mijoz LTV. PDF/CSV eksporti — 1C bilan do'st.",
    'features.bot.title': 'Brendlangan bot',
    'features.bot.body': "Bot avatari, nomi, javoblari — sizning brendingiz. Mijoz Muddato'ni ko'rmaydi.",

    'tour.kicker': 'MAHSULOT',
    'tour.title': 'Hamma narsa bitta panelda',
    'tour.tabs.overview': 'Bosh sahifa',
    'tour.tabs.customers': 'Mijozlar',
    'tour.tabs.installments': "Bo'lib to'lash",
    'tour.tabs.payments': "To'lovlar",
    'tour.tabs.broadcasts': 'Xabarnomalar',
    'tour.overview.title': "Bugun nima sodir bo'lyapti — bir qarashda",
    'tour.overview.body': "Bugungi reja, tushum va kutilayotgan to'lovlar. Tasdiqlash kerak bo'lganlar — yuqorida.",
    'tour.customers.title': "Mijozlar — passport, telefon, tarix",
    'tour.customers.body': "Har bir mijoz uchun to'liq tarix: passport, to'lovlar, eslatmalar, izohlar.",
    'tour.installments.title': "Bo'lib to'lash jadvallari, 1 daqiqada",
    'tour.installments.body': "Mahsulot, mijoz, oy soni, ustama — va jadval tayyor. PDF chek darhol.",
    'tour.payments.title': "Tasdiqlash navbati — tezkor",
    'tour.payments.body': "Chek yuborildi → siz tasdiqlaysiz. To'lov metodi (Click/Payme/naqd) avto belgilanadi.",
    'tour.broadcasts.title': "Mijozlarga maqsadli xabar yuboring",
    'tour.broadcasts.body': "Aksiya, eslatma, yangi mahsulot — istalgan segmentga. Statistika real vaqtda.",
    'tour.kpi.debt': 'Qarzdorlik (jami)',
    'tour.kpi.debtHint': '184 mijozda',
    'tour.kpi.overdue': "Muddati o'tgan",

    'status.active': 'Faol',
    'status.overdue': "Muddati o'tgan",
    'status.completed': 'Yakunlangan',

    'stats.freeDays': 'Kun bepul demo',
    'stats.setupMin': "Daqiqada o'rnatish",
    'stats.reminders': 'Avtomatik eslatma',
    'stats.hiddenFee': "Yashirin to'lovsiz",

    'pricing.kicker': 'TARIFLAR',
    'pricing.title': 'Oddiy va halol narx',
    'pricing.sub': "Demo 14 kun bepul. Yashirin to'lovlar yo'q. Istalgan vaqtda bekor qilasiz.",
    'pricing.perMonth': 'UZS / oy',
    'pricing.contactLabel': "Bog'laning",
    'pricing.demoCta': 'Demo boshlash',
    'pricing.contactCta': "Bog'lanish",

    'pricing.lite.kicker': 'LITE',
    'pricing.lite.tagline': "Kichik do'konlar uchun — 50 tagacha faol bo'lib to'lash",
    'pricing.lite.feat1': "1 ta filial · 2 ta xodim",
    'pricing.lite.feat2': "Telegram bot + WebApp",
    'pricing.lite.feat3': "Avto eslatma · 3 ta yo'l",
    'pricing.lite.feat4': "Click + Payme + naqd",

    'pricing.pro.kicker': 'PRO',
    'pricing.pro.tagline': "Tezroq o'sayotgan biznes uchun — 500 tagacha faol",
    'pricing.pro.feat1': "5 ta filial · 20 ta xodim",
    'pricing.pro.feat2': "Brendlangan bot va WebApp",
    'pricing.pro.feat3': "Hisobotlar, eksport, audit jurnali",
    'pricing.pro.feat4': "Ad campaigns + Referrals",

    'pricing.scale.priceCustom': 'Custom',
    'pricing.scale.kicker': 'SCALE',
    'pricing.scale.tagline': "Tarmoq do'konlar va banklar uchun",
    'pricing.scale.feat1': 'Cheksiz filial · cheksiz xodim',
    'pricing.scale.feat2': 'API kalitlar + Webhooks',
    'pricing.scale.feat3': "Shaxsiy domen + PDF shablon",
    'pricing.scale.feat4': "Risk tarmog'i + komissiya hisobi",


    'faq.kicker': 'SAVOL-JAVOB',
    'faq.title': 'Hali ham savollar bormi?',
    'faq.sub': "Tushunmagan joyingiz bo'lsa @MuddatoSupport'ga yozing.",
    'faq.q1.q': 'Demo qancha vaqt davom etadi?',
    'faq.q1.a': '14 kun, hech qanday cheklovsiz. Karta talab qilinmaydi.',
    'faq.q2.q': 'Boshqa banklar bilan ishlaydimi?',
    'faq.q2.a': "Ha. UzCard, Humo, Click, Payme va naqd to'lov — hammasi qo'llab-quvvatlanadi.",
    'faq.q3.q': "Mijozning ma'lumotlari kimning qo'lida?",
    'faq.q3.a': "Sizning. Biz ma'lumotni faqat saqlaymiz. Eksport — istalgan vaqtda CSV/PDF.",
    'faq.q4.q': 'Botni o\'z brendim ostida ishlatishim mumkinmi?',
    'faq.q4.a': "Ha. Pro va Scale tariflarida bot avatari, nomi va matnlari to'liq sizniki.",
    'faq.q5.q': "Internet yo'q paytda ham ishlaydimi?",
    'faq.q5.a': "Telegram qaytsa darhol sinxronlanadi. Panel — onlayn, lekin chek yuborish offline navbatga tushadi.",
    'faq.q6.q': "Narx oshib ketsa nima bo'ladi?",
    'faq.q6.a': "Oldindan 30 kun ogohlantiramiz. Eski narx siz uchun joriy davr oxirigacha amal qiladi.",

    'finalCta.title': "Bugundan boshlab aqlli sotuv qiling.",
    'finalCta.sub': "14 kun bepul demo · karta talab qilinmaydi · 3 daqiqada o'rnatasiz",

    'footer.tagline': "Telegram orqali ishlaydigan bo'lib to'lash CRM platformasi. Toshkent, 2026.",
    'footer.product.title': 'MAHSULOT',
    'footer.product.item1': 'Imkoniyatlar',
    'footer.product.item2': 'Tariflar',
    'footer.product.item3': 'Yangiliklar',
    'footer.product.item4': "Yo'l xaritasi",
    'footer.company.title': 'KOMPANIYA',
    'footer.company.item1': 'Biz haqimizda',
    'footer.company.item2': "Bog'lanish",
    'footer.company.item3': 'Maxfiylik',
    'footer.company.item4': 'Foydalanish shartlari',
    'footer.legal': 'Barcha huquqlar himoyalangan',
  },
  ru: {
    'nav.product': 'Продукт',
    'nav.pricing': 'Тарифы',
    'nav.audience': 'Кому подходит',
    'nav.faq': 'FAQ',
    'nav.contact': 'Контакты',
    'cta.startDemo': 'Запустить демо-бота',
    'cta.tryDemo': 'Попробовать демо',
    'cta.talkToSales': 'Связаться с отделом продаж',
    'cta.signIn': 'Войти',
    'cta.watchVideo': 'Видео (1:42)',
    'hero.tag': 'v0.4 · демо-бот бесплатно 14 дней',
    'hero.title.l1': 'Управляйте',
    'hero.title.accent': 'рассрочкой',
    'hero.title.l2': 'через Telegram.',
    'hero.sub': "Клиент, товар, оплата, напоминание — в одном боте. Под вашим брендом и на ваших условиях. Настройка за 3 минуты, 14 дней бесплатно.",
    'hero.socialProof': "Без карты · 14 дней бесплатно · настройка за 3 минуты",

    'how.kicker': 'КАК ЭТО РАБОТАЕТ',
    'how.title': 'Запуск за 3 минуты',
    'how.step1.title': 'Создайте демо-бот',
    'how.step1.body': "Получите токен у BotFather, отправьте в @MuddatoBot. Готовый CRM-бот под вашим брендом — 14 дней бесплатно.",
    'how.step2.title': 'Добавьте товары и клиентов',
    'how.step2.body': "Apple, Samsung, Xiaomi — из каталога платформы. Пригласите клиента через Telegram. Условия задаёте вы.",
    'how.step3.title': 'Начните продавать',
    'how.step3.body': "Первая продажа — в пару кликов. Чек в Telegram, отчёт в панели. Напоминания работают автоматически.",

    'more.features': 'Все возможности',
    'more.product': 'Знакомство с продуктом',
    'more.pricing': 'Полная таблица сравнения',

    'features.kicker': 'ВОЗМОЖНОСТИ',
    'features.title': 'Одна CRM для всего бизнеса рассрочки.',
    'features.sub': "1C, Excel, тетради — всё в одной панели. Клиент не выходит из Telegram, вы — из панели.",
    'features.calc.title': 'Калькулятор рассрочки',
    'features.calc.body': 'Первый взнос, ежемесячный, наценка — несколько вариантов одной кнопкой.',
    'features.payment.title': 'Оплата в Telegram',
    'features.payment.body': 'Клиент отправляет чек, вы подтверждаете. UzCard, Humo, Click, Payme или наличные.',
    'features.reminder.title': 'Авто-напоминания',
    'features.reminder.body': "Мягкие пуши в Telegram: за 3 дня, за 1 день, в день оплаты. Ваш текст.",
    'features.roles.title': 'Роли сотрудников',
    'features.roles.body': "Продавец только продаёт, владелец видит всё. Аудит-журнал каждого изменения.",
    'features.reports.title': 'Отчёты и экспорт',
    'features.reports.body': "Оборот, задолженности, LTV. Экспорт в PDF/CSV — дружит с 1С.",
    'features.bot.title': 'Бот под вашим брендом',
    'features.bot.body': "Аватар, имя, тексты — всё ваше. Клиент не видит Muddato.",

    'tour.kicker': 'ПРОДУКТ',
    'tour.title': 'Всё в одной панели',
    'tour.tabs.overview': 'Главная',
    'tour.tabs.customers': 'Клиенты',
    'tour.tabs.installments': 'Рассрочки',
    'tour.tabs.payments': 'Платежи',
    'tour.tabs.broadcasts': 'Рассылки',
    'tour.overview.title': 'Что происходит сегодня — в одном взгляде',
    'tour.overview.body': 'План на день, выручка, ожидаемые платежи. Подтверждения — наверху.',
    'tour.customers.title': 'Клиенты — паспорт, телефон, история',
    'tour.customers.body': 'Полная карточка: документы, платежи, напоминания, заметки.',
    'tour.installments.title': 'Графики рассрочки за минуту',
    'tour.installments.body': 'Товар, клиент, срок, наценка — и график готов. PDF-чек сразу.',
    'tour.payments.title': 'Очередь подтверждений — быстро',
    'tour.payments.body': 'Чек отправлен → вы подтверждаете. Метод (Click/Payme/наличные) определяется автоматически.',
    'tour.broadcasts.title': 'Целевые рассылки клиентам',
    'tour.broadcasts.body': 'Акции, напоминания, новинки — нужному сегменту. Статистика в реальном времени.',
    'tour.kpi.debt': 'Задолженность (всего)',
    'tour.kpi.debtHint': 'у 184 клиентов',
    'tour.kpi.overdue': 'Просрочено',

    'status.active': 'Активные',
    'status.overdue': 'Просрочено',
    'status.completed': 'Завершено',

    'stats.freeDays': 'Дней бесплатно',
    'stats.setupMin': 'Минуты на настройку',
    'stats.reminders': 'Автонапоминания',
    'stats.hiddenFee': 'Скрытых комиссий',

    'pricing.kicker': 'ТАРИФЫ',
    'pricing.title': 'Простая и честная цена',
    'pricing.sub': 'Демо 14 дней бесплатно. Без скрытых платежей. Отмена в любой момент.',
    'pricing.perMonth': 'UZS / мес',
    'pricing.contactLabel': 'Свяжитесь с нами',
    'pricing.demoCta': 'Запустить демо',
    'pricing.contactCta': 'Связаться',

    'pricing.lite.kicker': 'LITE',
    'pricing.lite.tagline': 'Для небольших магазинов — до 50 активных рассрочек',
    'pricing.lite.feat1': '1 филиал · 2 сотрудника',
    'pricing.lite.feat2': 'Telegram-бот + WebApp',
    'pricing.lite.feat3': 'Автоматические напоминания',
    'pricing.lite.feat4': 'Click + Payme + наличные',

    'pricing.pro.kicker': 'PRO',
    'pricing.pro.tagline': 'Для растущего бизнеса — до 500 активных рассрочек',
    'pricing.pro.feat1': '5 филиалов · 20 сотрудников',
    'pricing.pro.feat2': 'Бот и WebApp под вашим брендом',
    'pricing.pro.feat3': 'Отчёты, экспорт, аудит',
    'pricing.pro.feat4': 'Рекламные кампании + Рефералы',

    'pricing.scale.priceCustom': 'Custom',
    'pricing.scale.kicker': 'SCALE',
    'pricing.scale.tagline': 'Сетевые магазины и банки',
    'pricing.scale.feat1': 'Без лимитов на филиалы и сотрудников',
    'pricing.scale.feat2': 'API-ключи + вебхуки',
    'pricing.scale.feat3': 'Свой домен + PDF-шаблон',
    'pricing.scale.feat4': 'Сеть рисков + учёт комиссий',


    'faq.kicker': 'ВОПРОСЫ И ОТВЕТЫ',
    'faq.title': 'Остались вопросы?',
    'faq.sub': 'Если что-то непонятно — напишите @MuddatoSupport.',
    'faq.q1.q': 'Сколько длится демо?',
    'faq.q1.a': '14 дней без ограничений. Карта не нужна.',
    'faq.q2.q': 'С какими банками работает?',
    'faq.q2.a': 'UzCard, Humo, Click, Payme и наличные — всё поддерживается.',
    'faq.q3.q': 'Чьи данные клиентов?',
    'faq.q3.a': 'Ваши. Мы только храним. Экспорт в CSV/PDF в любой момент.',
    'faq.q4.q': 'Можно ли использовать бот под своим брендом?',
    'faq.q4.a': 'Да, в Pro и Scale — аватар, имя и тексты полностью ваши.',
    'faq.q5.q': 'Работает ли без интернета?',
    'faq.q5.a': 'Когда Telegram вернётся — синхронизация автоматическая. Панель онлайн, чеки уйдут в очередь.',
    'faq.q6.q': 'Что если цена поднимется?',
    'faq.q6.a': 'Предупредим за 30 дней. Старая цена действует до конца вашего текущего периода.',

    'finalCta.title': 'Начните продавать умнее с сегодняшнего дня.',
    'finalCta.sub': '14 дней бесплатно · без карты · настройка за 3 минуты',

    'footer.tagline': 'CRM-платформа рассрочки через Telegram. Ташкент, 2026.',
    'footer.product.title': 'ПРОДУКТ',
    'footer.product.item1': 'Возможности',
    'footer.product.item2': 'Тарифы',
    'footer.product.item3': 'Новости',
    'footer.product.item4': 'Roadmap',
    'footer.company.title': 'КОМПАНИЯ',
    'footer.company.item1': 'О нас',
    'footer.company.item2': 'Контакты',
    'footer.company.item3': 'Конфиденциальность',
    'footer.company.item4': 'Условия использования',
    'footer.legal': 'Все права защищены',
  },
};

function tCopy(lng: 'uz' | 'ru', key: string): string {
  return COPY[lng]?.[key] ?? COPY.uz[key] ?? key;
}
