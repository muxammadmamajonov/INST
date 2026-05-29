import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight, Bell, Calculator, Check, ChevronDown, CreditCard, LayoutGrid, MessageSquare,
  MoreHorizontal, Play, ShieldCheck, ShoppingBag, Smartphone, Users, Wallet,
} from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { KpiCard } from '@/components/ui/KpiCard';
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
            <Link to={`/${lng}/demo`}>
              <Button variant="dark" size="lg">
                {tCopy(lng, 'cta.startDemo')} <ArrowRight size={18} />
              </Button>
            </Link>
            <button className="inline-flex h-12 items-center gap-2 px-3 text-sm font-medium text-ink-soft hover:text-ink">
              <Play size={16} className="text-accent" /> {tCopy(lng, 'cta.watchVideo')}
            </button>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted">
            {(tCopy(lng, 'hero.socialProof') as string).split('·').map((chip, i) => (
              <span key={i} className="inline-flex items-center gap-1.5">
                <Check size={15} className="text-success" /> {chip.trim()}
              </span>
            ))}
          </div>
        </div>

        <HeroIllustration />
      </Container>
    </section>
  );
}

function HeroIllustration() {
  return (
    <div className="relative isolate pb-24 sm:pb-28 lg:pb-0">
      <WebPreview />
      <PhonePreview />
    </div>
  );
}

/** Browser-framed web dashboard — mirrors the real AppShell (sidebar + KPIs + chart). */
function WebPreview() {
  const slices = [
    { key: 'a', label: 'Active',  value: 184, color: '#2f8a5b' },
    { key: 'o', label: 'Overdue', value: 12,  color: '#e07347' },
    { key: 'd', label: 'Done',    value: 14,  color: '#1c1f29' },
  ];
  const series = [
    { x: 'may', y: 4 }, { x: 'iyn', y: 6 }, { x: 'iyl', y: 5 },
    { x: 'avg', y: 8 }, { x: 'sen', y: 9 }, { x: 'okt', y: 11 }, { x: 'noy', y: 13 },
  ];
  const navIcons = [LayoutGrid, Users, ShoppingBag, CreditCard, Wallet];
  return (
    <div className="card relative overflow-hidden p-0 shadow-pop lg:translate-y-2 lg:-rotate-1">
      {/* browser chrome */}
      <div className="flex items-center gap-2 border-b border-line bg-cream px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#c98b2e]/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
        <span className="ml-3 hidden rounded-pill bg-surface px-3 py-1 text-[11px] text-muted sm:inline">app.muddato.uz/overview</span>
      </div>
      <div className="flex">
        {/* sidebar */}
        <aside className="hidden w-[120px] shrink-0 flex-col gap-1 border-r border-line bg-surface p-3 sm:flex">
          <div className="flex items-center gap-2 px-1 pb-2"><Logo size={18} /></div>
          {navIcons.map((Icon, i) => (
            <div key={i} className={cn(
              'flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-medium',
              i === 0 ? 'bg-ink text-white' : 'text-ink-soft',
            )}>
              <Icon size={13} /> <span className="h-1.5 w-10 rounded-full bg-current opacity-30" />
            </div>
          ))}
        </aside>
        {/* main */}
        <div className="min-w-0 flex-1 p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <MiniKpi label="MRR" value="12 480" unit="K UZS" delta="+9.4%" />
            <MiniKpi label="Approved" value="48 720" unit="K UZS" delta="+17.9%" />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:mt-4 sm:gap-4 md:grid-cols-2">
            <div className="card p-4"><Spark data={series} /></div>
            <div className="card p-4"><Donut slices={slices} total={210} totalLabel="total" /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Compact KPI tile sized for the in-hero web mockup (the full KpiCard is too large here). */
function MiniKpi({ label, value, unit, delta }: { label: string; value: string; unit: string; delta: string }) {
  return (
    <div className="card flex min-w-0 flex-col gap-1.5 p-3 sm:p-4">
      <div className="flex items-center gap-1.5 text-[11px] text-ink-soft">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
        <span className="truncate font-medium">{label}</span>
      </div>
      <div className="flex items-baseline gap-1 leading-none">
        <span className="truncate text-[20px] font-semibold tabular-nums tracking-tight sm:text-[24px]">{value}</span>
        <span className="shrink-0 text-[9px] uppercase tracking-wider text-muted">{unit}</span>
      </div>
      <span className="text-[11px] font-medium text-success">{delta}</span>
    </div>
  );
}

/** Phone-framed mobile dashboard — mirrors the real mobile shell (header + KPIs + bottom nav). */
function PhonePreview() {
  const nav = [LayoutGrid, Users, CreditCard, Wallet, MoreHorizontal];
  return (
    <div className="pointer-events-none absolute -bottom-6 right-1 w-[150px] sm:-bottom-10 sm:-right-4 sm:w-[200px] lg:-bottom-6 lg:-right-2">
      <div className="overflow-hidden rounded-[28px] border-[7px] border-ink bg-cream shadow-pop sm:rounded-[38px] sm:border-[9px]">
        {/* status/header */}
        <div className="flex items-center justify-between border-b border-line bg-cream/95 px-3 py-2">
          <Logo size={16} />
          <Bell size={12} className="text-ink-soft" />
        </div>
        <div className="space-y-2 p-2.5">
          <div className="rounded-2xl bg-accent p-3 text-accent-ink">
            <div className="text-[8px] font-medium uppercase tracking-kicker text-white/70">KEYINGI TO'LOV</div>
            <div className="mt-1 text-lg font-semibold tabular-nums leading-none sm:text-xl">520 000</div>
            <div className="mt-0.5 text-[8px] text-white/80">3 kun qoldi</div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-2.5">
            <div className="text-[8px] uppercase tracking-kicker text-muted">Qarzdorlik</div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums">48 720 000</div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-2.5">
            <div className="text-[8px] uppercase tracking-kicker text-muted">Bugun kutilmoqda</div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums">1 240 000</div>
          </div>
        </div>
        {/* bottom nav */}
        <div className="grid grid-cols-5 border-t border-line bg-surface px-1 py-1.5">
          {nav.map((Icon, i) => (
            <div key={i} className="flex items-center justify-center">
              <span className={cn(
                'grid h-6 w-7 place-items-center rounded-md',
                i === 0 ? 'bg-[color:var(--c-accent-soft)] text-accent' : 'text-muted',
              )}>
                <Icon size={13} />
              </span>
            </div>
          ))}
        </div>
      </div>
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
  const slices = [
    { key: 'active',    label: tCopy(lng, 'status.active'),    value: 184, color: '#2f8a5b' },
    { key: 'overdue',   label: tCopy(lng, 'status.overdue'),   value: 12,  color: '#e07347' },
    { key: 'completed', label: tCopy(lng, 'status.completed'), value: 14,  color: '#1c1f29' },
  ];
  const series = [
    { x: 'may', y: 4 }, { x: 'iyn', y: 6 }, { x: 'iyl', y: 5 },
    { x: 'avg', y: 8 }, { x: 'sen', y: 9 }, { x: 'okt', y: 11 }, { x: 'noy', y: 13 },
  ];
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

        {variant === 'teaser' ? (
          <Link to={`/${lng}/pricing`}
                className="mt-10 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:gap-2.5 transition-all">
            {tCopy(lng, 'more.pricing')} <ArrowRight size={15} />
          </Link>
        ) : (
          <PricingMatrix lng={lng} plans={live} />
        )}
      </Container>
    </section>
  );
}

// ── Feature comparison matrix ───────────────────────────────────────────────
// Driven by the live plan capabilities (GET /plans/public → caps). Every row
// maps to a real backend capability — no aspirational claims. Falls back to a
// small honest static set only when the API is unreachable.
function PricingMatrix({ lng, plans }: { lng: 'uz' | 'ru'; plans?: PublicPlan[] }) {
  type Cell = boolean | string | number;
  const ru = lng === 'ru';
  const inf = '∞';

  const byCode = (c: string) => plans?.find((p) => p.code === c);
  const lite = byCode('lite');
  const pro  = byCode('pro');
  const cust = byCode('custom');

  // Render a number, treating null/very-large as "unlimited".
  const num = (n: number | null | undefined): Cell =>
    n == null ? inf : n >= 100_000 ? inf : n;

  type Row = { key: string; label: string; lite: Cell; pro: Cell; scale: Cell };
  let rows: Row[];

  if (lite && pro && cust) {
    rows = [
      { key: 'staff',    label: ru ? 'Сотрудники'          : 'Xodimlar',
        lite: num(lite.max_staff),               pro: num(pro.max_staff),               scale: num(cust.max_staff) },
      { key: 'inst',     label: ru ? 'Активных рассрочек'  : "Faol bo'lib to'lashlar",
        lite: num(lite.max_active_installments), pro: num(pro.max_active_installments), scale: num(cust.max_active_installments) },
      { key: 'branch',   label: ru ? 'Несколько филиалов'  : "Ko'p filial",
        lite: lite.caps.multi_branch,            pro: pro.caps.multi_branch,            scale: cust.caps.multi_branch },
      { key: 'bot',      label: ru ? 'Telegram-бот + WebApp' : 'Telegram bot + WebApp',
        lite: true,                              pro: true,                             scale: true },
      { key: 'pay',      label: ru ? 'Click + Payme + наличные' : "Click + Payme + naqd",
        lite: true,                              pro: true,                             scale: true },
      { key: 'reminder', label: ru ? 'Авто-напоминания'    : 'Avto-eslatma',
        lite: true,                              pro: true,                             scale: true },
      { key: 'reports',  label: ru ? 'Расширенные отчёты'  : 'Kengaytirilgan hisobotlar',
        lite: lite.caps.reports_advanced,        pro: pro.caps.reports_advanced,        scale: cust.caps.reports_advanced },
      { key: 'commis',   label: ru ? 'Учёт комиссий'       : 'Komissiya hisobi',
        lite: lite.caps.commission_management,   pro: pro.caps.commission_management,   scale: cust.caps.commission_management },
      { key: 'risk',     label: ru ? 'Сеть рисков'         : "Risk tarmog'i",
        lite: lite.caps.risk_network_access,     pro: pro.caps.risk_network_access,     scale: cust.caps.risk_network_access },
      { key: 'fields',   label: ru ? 'Доп. поля'           : "Qo'shimcha maydonlar",
        lite: num(lite.caps.max_custom_fields),  pro: num(pro.caps.max_custom_fields),  scale: num(cust.caps.max_custom_fields) },
      { key: 'sms',      label: ru ? 'SMS / месяц'         : 'SMS / oy',
        lite: num(lite.caps.sms_included_per_month), pro: num(pro.caps.sms_included_per_month), scale: num(cust.caps.sms_included_per_month) },
      { key: 'casts',    label: ru ? 'Рассылки / месяц'    : 'Reklama xabarlari / oy',
        lite: num(lite.caps.broadcasts_per_month), pro: num(pro.caps.broadcasts_per_month), scale: num(cust.caps.broadcasts_per_month) },
      { key: 'domain',   label: ru ? 'Свой домен'          : 'Shaxsiy domen',
        lite: lite.caps.allow_custom_domain,     pro: pro.caps.allow_custom_domain,     scale: cust.caps.allow_custom_domain },
      { key: 'pdf',      label: ru ? 'Свой PDF-шаблон'     : 'PDF shablon yuklash',
        lite: lite.caps.allow_pdf_template_upload, pro: pro.caps.allow_pdf_template_upload, scale: cust.caps.allow_pdf_template_upload },
      { key: 'api',      label: ru ? 'API-ключи'           : 'API kalitlar',
        lite: lite.caps.allow_api_keys,          pro: pro.caps.allow_api_keys,          scale: cust.caps.allow_api_keys },
      { key: 'hooks',    label: 'Webhooks',
        lite: lite.caps.allow_outbound_webhooks, pro: pro.caps.allow_outbound_webhooks, scale: cust.caps.allow_outbound_webhooks },
    ];
  } else {
    // Offline fallback — honest baseline only, no fabricated enterprise claims.
    rows = [
      { key: 'bot',      label: ru ? 'Telegram-бот + WebApp' : 'Telegram bot + WebApp',  lite: true,  pro: true,  scale: true },
      { key: 'pay',      label: ru ? 'Click + Payme + наличные' : "Click + Payme + naqd", lite: true,  pro: true,  scale: true },
      { key: 'reminder', label: ru ? 'Авто-напоминания'    : 'Avto-eslatma',             lite: true,  pro: true,  scale: true },
      { key: 'reports',  label: ru ? 'Расширенные отчёты'  : 'Kengaytirilgan hisobotlar', lite: false, pro: true,  scale: true },
      { key: 'branch',   label: ru ? 'Несколько филиалов'  : "Ko'p filial",              lite: false, pro: true,  scale: true },
    ];
  }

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
