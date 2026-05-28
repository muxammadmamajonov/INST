import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight, Bell, Calculator, Check, ChevronDown, CreditCard, MessageSquare, Play,
  ShieldCheck, Smartphone, Wallet,
} from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { KpiCard } from '@/components/ui/KpiCard';
import { PublicHeader, PublicFooter } from '@/components/marketing/PublicLayout';
import { cn } from '@/lib/cn';
import { usePublicPlans } from '@/lib/queries';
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
      <TrustBar lng={lng} />
      <HowItWorks lng={lng} />
      <Features lng={lng} />
      <ProductTour lng={lng} />
      <Stats lng={lng} />
      <Pricing lng={lng} />
      <Testimonials lng={lng} />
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
            <Link to={`/${lng}/demo`}>
              <Button variant="dark" size="lg">
                {tCopy(lng, 'cta.startDemo')} <ArrowRight size={18} />
              </Button>
            </Link>
            <button className="inline-flex h-12 items-center gap-2 px-3 text-sm font-medium text-ink-soft hover:text-ink">
              <Play size={16} className="text-accent" /> {tCopy(lng, 'cta.watchVideo')}
            </button>
          </div>
          <div className="mt-10 flex items-center gap-4">
            <div className="flex -space-x-2">
              {['#1c1f29', '#e07347', '#2f8a5b', '#c98b2e'].map((c, i) => (
                <span key={i} className="h-8 w-8 rounded-full ring-2 ring-cream" style={{ background: c }} />
              ))}
            </div>
            <p className="text-[13px] text-muted">{tCopy(lng, 'hero.socialProof')}</p>
          </div>
        </div>

        <HeroIllustration />
      </Container>
    </section>
  );
}

function HeroIllustration() {
  const slices = [
    { key: 'a', label: 'Active',  value: 184, color: '#2f8a5b' },
    { key: 'o', label: 'Overdue', value: 12,  color: '#e07347' },
    { key: 'd', label: 'Done',    value: 14,  color: '#1c1f29' },
  ];
  const series = [
    { x: 'may', y: 4 }, { x: 'iyn', y: 6 }, { x: 'iyl', y: 5 },
    { x: 'avg', y: 8 }, { x: 'sen', y: 9 }, { x: 'okt', y: 11 }, { x: 'noy', y: 13 },
  ];
  return (
    <div className="relative isolate pb-20 sm:pb-20 lg:pb-0">
      <div className="card relative overflow-hidden p-4 sm:p-5 lg:translate-y-3 lg:-rotate-1">
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <KpiCard label="MRR" value={'12 480'} unit="K UZS" delta={{ value: '+9.4%', positive: true }} tone="success" />
          <KpiCard label="Approved" value={'48 720'} unit="K UZS" delta={{ value: '+17.9%', positive: true }} tone="success" />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:mt-4 sm:gap-4 md:grid-cols-2">
          <div className="card p-4"><Spark data={series} /></div>
          <div className="card p-4"><Donut slices={slices} total={210} totalLabel="total" /></div>
        </div>
      </div>
      <PhonePreview />
    </div>
  );
}

function PhonePreview() {
  return (
    <div className="pointer-events-none absolute -bottom-4 right-2 w-[180px] sm:-bottom-8 sm:-right-6 sm:w-[260px] lg:-bottom-4 lg:-right-2">
      <div className="rounded-[24px] border-[7px] border-ink bg-cream p-2 shadow-pop sm:rounded-[36px] sm:border-[10px] sm:p-3">
        <div className="rounded-xl bg-accent p-3 text-accent-ink sm:rounded-2xl sm:p-4">
          <div className="text-[10px] font-medium uppercase tracking-kicker text-white/70 sm:text-[11px]">KEYINGI TO'LOV</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums leading-none sm:mt-2 sm:text-3xl">520 000</div>
          <div className="mt-1 text-[10px] text-white/80 sm:text-[11px]">3 kun qoldi</div>
          <div className="mt-3 rounded-pill bg-white px-3 py-1.5 text-center text-[11px] font-semibold text-accent sm:py-2 sm:text-[12px]">
            Chek yuborish
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Trust bar ───────────────────────────────────────────────────────────────
function TrustBar({ lng }: { lng: 'uz' | 'ru' }) {
  const brands = ['BISMILLAH', 'OLMA', 'TEXNO BOZOR', 'TOSHKENT MOBILE', 'ANDIJON TELECOM'];
  return (
    <section className="border-b border-line py-10">
      <Container>
        <div className="kicker text-muted">{tCopy(lng, 'trust.kicker')}</div>
        <div className="mt-4 flex flex-wrap items-center gap-x-10 gap-y-4 text-sm font-semibold tracking-wider text-ink-soft">
          {brands.map((b) => <span key={b}>{b}</span>)}
        </div>
      </Container>
    </section>
  );
}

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
function Features({ lng }: { lng: 'uz' | 'ru' }) {
  const items = [
    { key: 'calc',     icon: Calculator    },
    { key: 'payment',  icon: Wallet        },
    { key: 'reminder', icon: Bell          },
    { key: 'roles',    icon: ShieldCheck   },
    { key: 'reports',  icon: CreditCard    },
    { key: 'bot',      icon: MessageSquare },
  ] as const;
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
      </Container>
    </section>
  );
}

// ── Product tour — single dashboard snapshot (no tabs) ─────────────────────
function ProductTour({ lng }: { lng: 'uz' | 'ru' }) {
  const slices = [
    { key: 'active',    label: tCopy(lng, 'status.active'),    value: 184, color: '#2f8a5b' },
    { key: 'overdue',   label: tCopy(lng, 'status.overdue'),   value: 12,  color: '#e07347' },
    { key: 'completed', label: tCopy(lng, 'status.completed'), value: 14,  color: '#1c1f29' },
  ];
  const series = [
    { x: 'may', y: 4 }, { x: 'iyn', y: 6 }, { x: 'iyl', y: 5 },
    { x: 'avg', y: 8 }, { x: 'sen', y: 9 }, { x: 'okt', y: 11 }, { x: 'noy', y: 13 },
  ];
  return (
    <section id="product" className="border-b border-line bg-surface py-20">
      <Container>
        <div className="kicker text-accent">{tCopy(lng, 'tour.kicker')}</div>
        <h2 className="mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight">
          {tCopy(lng, 'tour.title')}
        </h2>
        <p className="mt-4 max-w-2xl text-ink-soft">{tCopy(lng, 'tour.overview.body')}</p>

        <div className="mt-10 card overflow-hidden p-0">
          <div className="grid grid-cols-1 gap-0 md:grid-cols-[260px_1fr]">
            <aside className="hidden border-r border-line bg-cream p-5 md:block">
              <Logo />
              <div className="mt-4 rounded-card border border-line bg-surface p-3 text-sm">
                <div className="font-semibold">Bismillah Electronics</div>
                <div className="text-[11px] text-muted">Business</div>
              </div>
              <ul className="mt-4 space-y-0.5 text-sm">
                <li className="rounded-lg bg-ink px-3 py-2 text-white">Bosh sahifa</li>
                <li className="rounded-lg px-3 py-2 text-ink-soft">Mijozlar</li>
                <li className="rounded-lg px-3 py-2 text-ink-soft">Mahsulotlar</li>
                <li className="rounded-lg px-3 py-2 text-ink-soft">Bo'lib to'lashlar</li>
                <li className="rounded-lg px-3 py-2 text-ink-soft">To'lovlar</li>
                <li className="rounded-lg px-3 py-2 text-ink-soft">Xabarnomalar</li>
                <li className="rounded-lg px-3 py-2 text-ink-soft">Xodimlar</li>
                <li className="rounded-lg px-3 py-2 text-ink-soft">Biznes sozlamasi</li>
              </ul>
            </aside>

            <div className="p-6 md:p-8">
              <div className="kicker">BUSINESS · BOSH SAHIFA</div>
              <h3 className="mt-2 text-[28px] font-semibold tracking-tight">Bugun nima sodir bo'lyapti — bir qarashda</h3>
              <p className="mt-2 text-sm text-ink-soft">Bugungi reja, tushum, kutilayotgan to'lovlar va tasdiqlash kerak bo'lganlar — hammasi yuqorida.</p>
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard label="Qarzdorlik (jami)" value={'48 720 000'} unit="UZS" hint="184 mijozda" />
                <KpiCard label="Muddati o'tgan"   value={'3 280 000'}   unit="UZS" tone="danger" delta={{value:'-4.1%',positive:false}} />
                <KpiCard label="Bugun kutilmoqda" value={'1 240 000'}   unit="UZS" tone="warn"   hint="14 ta to'lov" />
                <KpiCard label="Tasdiqlash kerak" value={'7'}                       tone="accent" hint="o'rtacha 2s kutadi" />
              </div>
              <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="card p-4">
                  <h4 className="text-sm font-semibold mb-2">Tushum, oxirgi 6 oy</h4>
                  <Spark data={series} />
                </div>
                <div className="card p-4">
                  <h4 className="text-sm font-semibold mb-4">Bo'lib to'lashlar holati</h4>
                  <Donut slices={slices} total={210} totalLabel="total" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

// ── Stats ──────────────────────────────────────────────────────────────────
function Stats({ lng }: { lng: 'uz' | 'ru' }) {
  const items = [
    { val: '42',   key: 'businesses' },
    { val: '2 416', key: 'customers' },
    { val: '3.2B', key: 'turnover'   },
    { val: '99.7%', key: 'uptime'    },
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
function Pricing({ lng }: { lng: 'uz' | 'ru' }) {
  // Live prices from the DB (GET /plans/public); fall back to copy if offline.
  const { data: live } = usePublicPlans();
  const priceByCode = (code: string): string | null => {
    const p = live?.find((x) => x.code === code);
    if (!p) return null;
    if (p.code === 'custom') return tCopy(lng, 'pricing.scale.priceCustom');
    return money(p.price_monthly);
  };
  const tiers = [
    { code: 'lite', planCode: 'lite',   fallback: '240 000', highlight: false },
    { code: 'pro',  planCode: 'pro',    fallback: '480 000', highlight: true  },
    { code: 'scale', planCode: 'custom', fallback: tCopy(lng, 'pricing.scale.priceCustom'), highlight: false },
  ].map((t) => ({ code: t.code, price: priceByCode(t.planCode) ?? t.fallback, highlight: t.highlight }));
  return (
    <section id="pricing" className="border-b border-line bg-surface py-20">
      <Container>
        <div className="kicker text-accent">{tCopy(lng, 'pricing.kicker')}</div>
        <h2 className="mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight">
          {tCopy(lng, 'pricing.title')}
        </h2>
        <p className="mt-4 max-w-2xl text-ink-soft">{tCopy(lng, 'pricing.sub')}</p>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {tiers.map(({ code, price, highlight }) => (
            <article
              key={code}
              className={cn(
                'flex flex-col rounded-card border p-7 shadow-card',
                highlight
                  ? 'border-ink bg-ink text-white'
                  : 'border-line bg-surface text-ink',
              )}
            >
              <div
                className={cn(
                  'text-[11px] font-medium uppercase tracking-kicker',
                  highlight ? 'text-white/70' : 'text-accent',
                )}
              >
                {tCopy(lng, `pricing.${code}.kicker`)}
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-[40px] font-semibold tracking-tight">{price}</span>
                <span className={cn('text-sm', highlight ? 'text-white/70' : 'text-muted')}>
                  {tCopy(lng, code === 'scale' ? 'pricing.contactLabel' : 'pricing.perMonth')}
                </span>
              </div>
              <p className={cn('mt-3 text-sm', highlight ? 'text-white/85' : 'text-ink-soft')}>
                {tCopy(lng, `pricing.${code}.tagline`)}
              </p>
              <ul className={cn('mt-6 space-y-3 text-sm', highlight ? 'text-white' : 'text-ink-soft')}>
                {[1, 2, 3, 4].map((i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <Check
                      size={14}
                      className={cn('mt-0.5 shrink-0', highlight ? 'text-accent' : 'text-success')}
                    />
                    <span>{tCopy(lng, `pricing.${code}.feat${i}`)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-7">
                <Link
                  to={code === 'scale' ? `/${lng}/contact` : `/${lng}/signup?plan=${code}`}
                  className="block"
                >
                  <Button
                    variant={highlight ? 'primary' : 'dark'}
                    block
                    size="md"
                  >
                    {tCopy(lng, code === 'scale' ? 'pricing.contactCta' : 'pricing.demoCta')}
                  </Button>
                </Link>
              </div>
            </article>
          ))}
        </div>

        <PricingMatrix lng={lng} />
      </Container>
    </section>
  );
}

// ── Feature comparison matrix ───────────────────────────────────────────────
function PricingMatrix({ lng }: { lng: 'uz' | 'ru' }) {
  type Cell = boolean | string | number;
  const rows: Array<{ key: string; label: string; lite: Cell; pro: Cell; scale: Cell }> = [
    { key: 'branches',  label: lng === 'ru' ? 'Филиалы'             : 'Filiallar',                          lite: 1,        pro: 5,        scale: '∞' },
    { key: 'staff',     label: lng === 'ru' ? 'Сотрудники'          : 'Xodimlar',                           lite: 2,        pro: 20,       scale: '∞' },
    { key: 'inst',      label: lng === 'ru' ? 'Активных рассрочек'  : "Faol bo'lib to'lashlar",             lite: 50,       pro: 500,      scale: '∞' },
    { key: 'bot',       label: lng === 'ru' ? 'Telegram-бот + WebApp': "Telegram bot + WebApp",              lite: true,     pro: true,     scale: true },
    { key: 'brandbot',  label: lng === 'ru' ? 'Бот под брендом'     : "Brendlangan bot",                    lite: false,    pro: true,     scale: true },
    { key: 'click',     label: 'Click + Payme',                                                              lite: true,     pro: true,     scale: true },
    { key: 'reminder',  label: lng === 'ru' ? 'Авто-напоминания'    : 'Avto-eslatma',                        lite: true,     pro: true,     scale: true },
    { key: 'reports',   label: lng === 'ru' ? 'Отчёты, PDF/CSV'     : 'Hisobotlar, PDF/CSV',                 lite: 'CSV',    pro: true,     scale: true },
    { key: 'audit',     label: lng === 'ru' ? 'Аудит-журнал'        : 'Audit jurnali',                       lite: false,    pro: true,     scale: true },
    { key: 'ads',       label: lng === 'ru' ? 'Реклама + Рефералы'  : 'Ad campaigns + Referrals',            lite: false,    pro: true,     scale: true },
    { key: 'roles',     label: lng === 'ru' ? 'Роли сотрудников'    : 'Xodim rollari',                       lite: 'owner+1',pro: true,     scale: true },
    { key: 'sso',       label: 'SSO / SAML',                                                                 lite: false,    pro: false,    scale: true },
    { key: 'api',       label: 'REST API + webhooks',                                                        lite: false,    pro: false,    scale: true },
    { key: 'wlabel',    label: lng === 'ru' ? 'White-label'         : 'White-label',                         lite: false,    pro: false,    scale: true },
    { key: 'sla',       label: 'SLA',                                                                        lite: 'email',  pro: 'priority', scale: 'dedicated' },
  ];

  const headers = [
    { key: 'lite',  label: 'Lite',  tone: 'border-line' },
    { key: 'pro',   label: 'Pro',   tone: 'border-ink bg-ink/[0.02]' },
    { key: 'scale', label: 'Scale', tone: 'border-line' },
  ];

  const renderCell = (v: Cell) => {
    if (v === true)  return <Check size={16} className="mx-auto text-success" />;
    if (v === false) return <span className="mx-auto inline-block h-px w-4 bg-line align-middle" />;
    return <span className="text-sm tabular-nums">{v}</span>;
  };

  return (
    <div className="mt-12 card overflow-hidden p-0">
      <table className="w-full">
        <thead>
          <tr className="border-b border-line">
            <th className="px-5 py-4 text-left text-[11px] font-medium uppercase tracking-kicker text-muted">
              {lng === 'ru' ? 'Сравнение возможностей' : 'Imkoniyatlar taqqoslash'}
            </th>
            {headers.map((h) => (
              <th
                key={h.key}
                className={cn(
                  'border-l px-5 py-4 text-center text-[11px] font-medium uppercase tracking-kicker text-ink-soft',
                  h.tone,
                )}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-0">
              <td className="px-5 py-3 text-sm">{r.label}</td>
              <td className="border-l border-line px-5 py-3 text-center">{renderCell(r.lite)}</td>
              <td className="border-l border-line bg-ink/[0.015] px-5 py-3 text-center">{renderCell(r.pro)}</td>
              <td className="border-l border-line px-5 py-3 text-center">{renderCell(r.scale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Testimonials ───────────────────────────────────────────────────────────
function Testimonials({ lng }: { lng: 'uz' | 'ru' }) {
  const items = [
    { name: 'Sardor M.',  org: 'Bismillah Electronics', initial: 'S' },
    { name: 'Aziza N.',   org: 'Olma Store',            initial: 'A' },
  ];
  return (
    <section className="border-b border-line py-20">
      <Container>
        <div className="kicker text-accent">{tCopy(lng, 'voices.kicker')}</div>
        <h2 className="mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight">
          {tCopy(lng, 'voices.title')}
        </h2>
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {items.map((it, i) => (
            <figure key={it.name} className="card flex flex-col gap-6 p-7">
              <blockquote className="text-lg text-ink leading-snug">
                <span className="mr-1 text-3xl text-accent leading-none">"</span>
                {tCopy(lng, `voices.q${i + 1}`)}
              </blockquote>
              <figcaption className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-sm font-semibold text-white">{it.initial}</span>
                <span>
                  <div className="text-sm font-semibold">{it.name}</div>
                  <div className="text-[12px] text-muted">{it.org}</div>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </Container>
    </section>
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
          <Link to={`/${lng}/demo`}>
            <Button variant="primary" size="lg">
              {tCopy(lng, 'cta.startDemo')} <ArrowRight size={18} />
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
    'cta.signIn': 'Kirish',
    'cta.watchVideo': "Video ko'rish (1:42)",
    'hero.tag': 'v0.4 chiqdi · Demo bot 14 kun bepul',
    'hero.title.l1': "Bo'lib to'lashni",
    'hero.title.accent': "Telegram'da",
    'hero.title.l2': 'boshqaring.',
    'hero.sub': "Mijoz, mahsulot, to'lov, eslatma — bitta botda. O'z brendingiz, o'z shartlaringiz. 3 daqiqada o'rnatasiz, 14 kun bepul sinab ko'rasiz.",
    'hero.socialProof': "42 ta biznes · 2 416 ta mijoz · 3.2B UZS aylanma / oy",
    'trust.kicker': "O'ZBEKISTONDAGI 42+ BIZNES ISHONADI",

    'how.kicker': 'QANDAY ISHLAYDI',
    'how.title': '3 daqiqada ishga tushadi',
    'how.step1.title': 'Demo botingizni yarating',
    'how.step1.body': "BotFather'dan token oling, @MuddatoBot'ga yuboring. O'z brendingiz bilan bo'lib to'lash boti tayyor — 14 kun bepul.",
    'how.step2.title': "Mahsulot va mijozlarni qo'shing",
    'how.step2.body': "Apple, Samsung, Xiaomi — platforma katalogidan tanlang. Mijozni Telegram orqali taklif qiling. Shartni siz belgilaysiz.",
    'how.step3.title': "Sotuvni boshlang",
    'how.step3.body': "Birinchi savdo — bir necha tugmada. Telegram'da chek, panel'da hisobot. Eslatmalar avtomatik ishlaydi.",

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

    'stats.businesses': "Biznes Muddato'da",
    'stats.customers': 'Faol oxirgi mijozlar',
    'stats.turnover': 'UZS aylanma / oy',
    'stats.uptime': 'Up-time, oxirgi 90 kun',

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
    'pricing.scale.feat2': 'SSO, audit, SOC 2',
    'pricing.scale.feat3': 'Dedicated SLA + onboarding',
    'pricing.scale.feat4': "API, webhooks, white-label",

    'voices.kicker': 'MIJOZLAR FIKRI',
    'voices.title': "Bo'lib to'lashni soddalashtirdik",
    'voices.q1': "Birinchi oydan keyin qog'oz daftardan voz kechdik. Eslatma avtomatik ketadi, mijoz ham, men ham eslab yurmaymiz.",
    'voices.q2': "Bizda 3 ta filial, har birida boshqa admin. Muddato'da hammasi bitta panelda. Hisobotni 1C'dan ko'ra tezroq olamiz.",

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
    'cta.signIn': 'Войти',
    'cta.watchVideo': 'Видео (1:42)',
    'hero.tag': 'v0.4 · демо-бот бесплатно 14 дней',
    'hero.title.l1': 'Управляйте',
    'hero.title.accent': 'рассрочкой',
    'hero.title.l2': 'через Telegram.',
    'hero.sub': "Клиент, товар, оплата, напоминание — в одном боте. Под вашим брендом и на ваших условиях. Настройка за 3 минуты, 14 дней бесплатно.",
    'hero.socialProof': "42 бизнеса · 2 416 клиентов · 3.2B UZS оборот / мес",
    'trust.kicker': "42+ БИЗНЕСА УЗБЕКИСТАНА ДОВЕРЯЮТ",

    'how.kicker': 'КАК ЭТО РАБОТАЕТ',
    'how.title': 'Запуск за 3 минуты',
    'how.step1.title': 'Создайте демо-бот',
    'how.step1.body': "Получите токен у BotFather, отправьте в @MuddatoBot. Готовый CRM-бот под вашим брендом — 14 дней бесплатно.",
    'how.step2.title': 'Добавьте товары и клиентов',
    'how.step2.body': "Apple, Samsung, Xiaomi — из каталога платформы. Пригласите клиента через Telegram. Условия задаёте вы.",
    'how.step3.title': 'Начните продавать',
    'how.step3.body': "Первая продажа — в пару кликов. Чек в Telegram, отчёт в панели. Напоминания работают автоматически.",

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

    'stats.businesses': 'Бизнесов в Muddato',
    'stats.customers': 'Активных клиентов',
    'stats.turnover': 'UZS оборот / мес',
    'stats.uptime': 'Аптайм за 90 дней',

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
    'pricing.scale.feat2': 'SSO, аудит, SOC 2',
    'pricing.scale.feat3': 'Выделенный SLA и онбординг',
    'pricing.scale.feat4': 'API, вебхуки, white-label',

    'voices.kicker': 'ОТЗЫВЫ',
    'voices.title': 'Мы упростили рассрочку',
    'voices.q1': "С первого месяца отказались от бумажных тетрадей. Напоминания идут сами — клиент и я больше ничего не помним.",
    'voices.q2': "У нас 3 филиала, в каждом свой админ. В Muddato всё в одной панели. Отчёт собираем быстрее, чем в 1С.",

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
