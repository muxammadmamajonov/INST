import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Loader2, Send } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { PublicShell } from '@/components/marketing/PublicLayout';
import { SmartContact, isValidPhone } from '@/components/ui/SmartContact';
import { api } from '@/lib/api';
import { BOT_USERNAME } from '@/lib/telegram';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import { usePublicPlans } from '@/lib/queries';

type PlanCode = 'lite' | 'pro' | 'scale';

interface IntentResponse {
  slug: string;
  telegram_url: string;
  trial_days: number;
  expires_in_seconds: number;
}

export default function DemoPage() {
  const { i18n } = useTranslation();
  const { locale } = useParams<{ locale?: string }>();
  const lng = (locale ?? i18n.language ?? 'uz') as 'uz' | 'ru';
  const [params] = useSearchParams();
  const t = COPY[lng];

  const [form, setForm] = useState({
    businessName: '',
    ownerName: '',
    contact: '+998 ',
    plan: (params.get('plan') ?? 'lite') as PlanCode,
    consent: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<IntentResponse | null>(null);

  const update = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!form.consent) { setError(t.consentRequired); return; }
    if (!isValidPhone(form.contact)) { setError("+998 bilan to'g'ri raqam kiriting."); return; }
    setBusy(true); setError(null);
    try {
      const { data } = await api.post<IntentResponse>('/demo/intent', {
        business_name: form.businessName,
        owner_name: form.ownerName,
        phone: form.contact,
        plan_code: form.plan,
        locale: lng,
        referrer: document.referrer || null,
      });
      setResult(data);
      window.open(data.telegram_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      const e2 = err as { response?: { data?: { detail?: string } }; message?: string };
      setError(e2.response?.data?.detail ?? e2.message ?? 'Xatolik');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicShell>
      <section className="border-b border-line py-12">
        <Container>
          <div className="kicker text-accent">{t.kicker}</div>
          <h1 className="mt-2 text-[34px] sm:text-[44px] font-semibold tracking-tight leading-[1.05]">
            {t.title}
          </h1>
          <p className="mt-3 max-w-2xl text-ink-soft text-[16px]">{t.sub}</p>
        </Container>
      </section>

      <section className="py-12">
        <Container>
          {result ? (
            <SuccessPanel data={result} lng={lng} />
          ) : (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.2fr_1fr]">
              {/* Form (LEFT on desktop, top on mobile) */}
              <form onSubmit={submit} className="card flex flex-col gap-5 p-6 sm:p-8">
                <Field label={t.fields.businessName} required>
                  <input
                    required minLength={2} maxLength={120}
                    value={form.businessName}
                    onChange={(e) => update('businessName', e.target.value)}
                    className={inputCls}
                    placeholder="Bismillah Electronics"
                  />
                </Field>

                <Field label={t.fields.ownerName} required>
                  <input
                    required minLength={2} maxLength={80}
                    value={form.ownerName}
                    onChange={(e) => update('ownerName', e.target.value)}
                    className={inputCls}
                    placeholder="Sardor Mamatov"
                  />
                </Field>

                <SmartContact
                  required
                  label={t.fields.contact}
                  value={form.contact}
                  onChange={(v) => update('contact', v)}
                />

                <Field label={t.fields.plan}>
                  <div className="grid grid-cols-3 gap-2">
                    {(['lite', 'pro', 'scale'] as const).map((code) => (
                      <button
                        type="button"
                        key={code}
                        onClick={() => update('plan', code)}
                        className={cn(
                          'h-10 rounded-xl border text-sm font-medium transition',
                          form.plan === code
                            ? 'border-ink bg-ink text-white'
                            : 'border-line bg-cream text-ink-soft hover:border-ink/30',
                        )}
                      >
                        {code.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </Field>

                <label className="mt-2 flex items-start gap-3 text-sm text-ink-soft">
                  <input
                    type="checkbox"
                    checked={form.consent}
                    onChange={(e) => update('consent', e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-line text-accent focus:ring-accent"
                  />
                  <span>{t.consent}</span>
                </label>

                {error && (
                  <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={busy || !form.consent}
                >
                  {busy
                    ? (<><Loader2 size={18} className="animate-spin" /> {t.submitting}</>)
                    : (<><Send size={18} /> {t.submit} <ArrowRight size={16} /></>)}
                </Button>

                <div className="text-[12px] text-muted">
                  {t.disclaimer.replace('{{days}}', '14')}
                </div>
              </form>

              {/* Plan details (RIGHT on desktop, below on mobile) */}
              <PlanDetails plan={form.plan} lng={lng} />
            </div>
          )}
        </Container>
      </section>
    </PublicShell>
  );
}

function PlanDetails({ plan, lng }: { plan: PlanCode; lng: 'uz' | 'ru' }) {
  const data = PLAN_INFO[plan][lng];
  const { data: plans } = usePublicPlans();
  // The live /plans/public price is the source of truth — keeps the demo panel
  // from drifting out of sync with real pricing. The hardcoded PLAN_INFO price
  // is only a fallback (before the fetch resolves, or for contact-sales/custom
  // plans that have no monthly price).
  const live = plans?.find((p) => p.code === plan);
  const showLive = !!live && !live.is_contact_sales && live.price_monthly > 0;
  const price = showLive ? money(live!.price_monthly) : data.price;
  const priceUnit = showLive ? (lng === 'ru' ? 'UZS / мес' : 'UZS / oy') : data.priceUnit;
  return (
    <aside className="card sticky top-24 flex h-fit flex-col p-6 sm:p-8">
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-kicker text-accent">{plan.toUpperCase()}</div>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">{data.name}</h2>
        </div>
        <div className="text-right">
          <div className="text-3xl font-semibold tabular-nums">{price}</div>
          <div className="text-[12px] text-muted">{priceUnit}</div>
        </div>
      </div>
      <p className="mt-3 text-sm text-ink-soft">{data.tagline}</p>

      <ul className="mt-6 space-y-3 text-sm">
        {data.features.map((f) => (
          <li key={f} className="flex items-start gap-3">
            <Check size={16} className="mt-0.5 shrink-0 text-success" />
            <span>{f}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6 rounded-xl border border-line bg-cream p-4 text-[12px] text-muted">
        {data.note}
      </div>
    </aside>
  );
}

function SuccessPanel({ data, lng }: { data: IntentResponse; lng: 'uz' | 'ru' }) {
  const t = COPY[lng];
  return (
    <div className="card mx-auto max-w-xl p-8 sm:p-10 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[color:var(--c-success-soft)] text-success">
        <Check size={28} />
      </div>
      <h2 className="mt-5 text-3xl font-semibold tracking-tight">{t.success.title}</h2>
      <p className="mt-3 text-ink-soft">
        {t.success.body.replace('{{days}}', String(data.trial_days))}
      </p>
      <div className="my-7 inline-flex items-baseline gap-2 rounded-xl border border-line bg-cream px-5 py-3 font-mono text-sm">
        <span className="text-muted">demo:</span>
        <span className="text-base font-semibold tracking-wider">{data.slug}</span>
      </div>
      <a href={data.telegram_url} target="_blank" rel="noopener noreferrer" className="block">
        <Button variant="primary" size="lg" block>
          <Send size={18} /> @{BOT_USERNAME} · {t.success.openCta} <ArrowRight size={16} />
        </Button>
      </a>
      <p className="mt-4 text-[12px] text-muted">{t.success.hint}</p>
    </div>
  );
}

// ── helpers ────────────────────────────────────────────────────────────────

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      <span>{label} {required && <span className="text-accent">*</span>}</span>
      {children}
    </label>
  );
}

const inputCls = 'h-11 w-full rounded-xl border border-line bg-cream px-3 text-base placeholder:text-muted focus:border-ink/30 focus:outline-none focus:bg-white';

// ── content ────────────────────────────────────────────────────────────────

const PLAN_INFO: Record<PlanCode, { uz: PlanCopy; ru: PlanCopy }> = {
  lite: {
    uz: {
      name: 'Lite',
      price: '240 000',
      priceUnit: 'UZS / oy',
      tagline: "Kichik do'konlar uchun · 50 ta faol bo'lib to'lash",
      features: [
        '1 ta filial · 2 ta xodim',
        'Telegram bot + WebApp',
        'Avto-eslatma (3 ta yo\'l)',
        'Click + Payme + naqd to\'lov',
        'PDF/CSV eksport',
        'Email yordami',
      ],
      note: 'Birinchi sotuv shu kunning o\'zida tushadi.',
    },
    ru: {
      name: 'Lite',
      price: '240 000',
      priceUnit: 'UZS / мес',
      tagline: 'Для небольших магазинов · до 50 активных рассрочек',
      features: [
        '1 филиал · 2 сотрудника',
        'Telegram-бот + WebApp',
        'Авто-напоминания (3 уровня)',
        'Click + Payme + наличные',
        'Экспорт PDF/CSV',
        'Поддержка по email',
      ],
      note: 'Первая продажа в тот же день.',
    },
  },
  pro: {
    uz: {
      name: 'Pro',
      price: '480 000',
      priceUnit: 'UZS / oy',
      tagline: "O'sayotgan biznes uchun · 500 tagacha faol",
      features: [
        '5 ta filial · 20 ta xodim',
        'Brendlangan bot va WebApp',
        'Hisobotlar, eksport, audit jurnali',
        'Ad campaigns + Referrals',
        'Xodim rollari (owner / manager / sales)',
        'Priority Telegram yordami',
      ],
      note: 'Avtomatik to\'lov hisoblari, dispatcher rejimi, broadcast yetkazib berish kafolati.',
    },
    ru: {
      name: 'Pro',
      price: '480 000',
      priceUnit: 'UZS / мес',
      tagline: 'Для растущего бизнеса · до 500 активных',
      features: [
        '5 филиалов · 20 сотрудников',
        'Бот и WebApp под вашим брендом',
        'Отчёты, экспорт, журнал аудита',
        'Рекламные кампании + Рефералы',
        'Роли (owner / manager / sales)',
        'Приоритетная поддержка',
      ],
      note: 'Авто-биллинг, режим диспетчера, гарантия доставки рассылок.',
    },
  },
  scale: {
    uz: {
      name: 'Scale',
      price: 'Custom',
      priceUnit: 'individual',
      tagline: "Tarmoq do'konlar va banklar uchun",
      features: [
        'Cheksiz filial va xodim',
        'Audit log eksporti',
        'White-label bot + REST API + webhooks',
        'Dedicated onboarding',
        'Talab bo‘yicha: SSO/SAML, SLA, 1C/SAP integratsiyasi',
      ],
      note: "Korporativ talablar bitim asosida kelishiladi. Bog'lanish: @MuddatoSupport.",
    },
    ru: {
      name: 'Scale',
      price: 'Custom',
      priceUnit: 'индивидуально',
      tagline: 'Сетевые магазины и банки',
      features: [
        'Без лимитов на филиалы и сотрудников',
        'Экспорт журнала аудита',
        'White-label бот + REST API + вебхуки',
        'Выделенный онбординг',
        'По запросу: SSO/SAML, SLA, интеграция 1С/SAP',
      ],
      note: 'Корпоративные требования обсуждаются индивидуально. Свяжитесь: @MuddatoSupport.',
    },
  },
};

interface PlanCopy { name: string; price: string; priceUnit: string; tagline: string; features: string[]; note: string }

const COPY = {
  uz: {
    kicker: 'DEMO',
    title: '14 kunlik bepul demo',
    sub: "Formani to'ldiring — Telegram'da bir tugmada sizning brendingiz ostida ishlaydigan bot va panel ochiladi.",
    fields: {
      businessName: 'Biznes nomi',
      ownerName: 'Sizning ismingiz',
      contact: 'Telefon raqami yoki e-pochta',
      plan: 'Tarif',
    },
    consent: "Ma'lumotlarim sinov uchun ishlatilishiga roziman.",
    consentRequired: 'Roziligingizni belgilang.',
    submit: 'Demoni ishga tushirish',
    submitting: 'Yaratilmoqda…',
    disclaimer: '{{days}} kun bepul · karta talab qilinmaydi · istalgan vaqtda bekor qilasiz',
    success: {
      title: 'Demo havola tayyor',
      body: "@MuddatoBot'da bu havolani oching — biznesingiz {{days}} kunlik demo bilan avtomatik tayyor bo'ladi.",
      openCta: 'Ochish',
      hint: "Agar yangi oyna ochilmagan bo'lsa, yuqoridagi tugmani bosing.",
    },
  },
  ru: {
    kicker: 'ДЕМО',
    title: '14-дневное бесплатное демо',
    sub: 'Заполните форму — в Telegram одним нажатием откроется бот и панель под вашим брендом.',
    fields: {
      businessName: 'Название бизнеса',
      ownerName: 'Ваше имя',
      contact: 'Номер телефона или e-mail',
      plan: 'Тариф',
    },
    consent: 'Согласен на обработку данных в рамках демо-периода.',
    consentRequired: 'Подтвердите согласие.',
    submit: 'Запустить демо',
    submitting: 'Создаём…',
    disclaimer: '{{days}} дней бесплатно · без карты · отмена в любой момент',
    success: {
      title: 'Демо-ссылка готова',
      body: 'Откройте эту ссылку в @MuddatoBot — ваш бизнес автоматически активируется с {{days}}-дневным демо.',
      openCta: 'Открыть',
      hint: 'Если новое окно не открылось, нажмите на кнопку выше.',
    },
  },
} as const;
