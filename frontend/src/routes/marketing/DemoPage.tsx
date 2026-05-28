import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Loader2, Send } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { api } from '@/lib/api';
import { BOT_USERNAME } from '@/lib/telegram';
import { cn } from '@/lib/cn';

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

  const [form, setForm] = useState({
    businessName: '',
    ownerName: '',
    phone: '+998 ',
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
    setBusy(true); setError(null);
    try {
      const { data } = await api.post<IntentResponse>('/demo/intent', {
        business_name: form.businessName,
        owner_name: form.ownerName,
        phone: form.phone,
        plan_code: form.plan,
        locale: lng,
        referrer: document.referrer || null,
      });
      setResult(data);
      // Open the Telegram deep link in a new tab so the user keeps the redeem
      // instructions visible if they navigate back.
      window.open(data.telegram_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setError(e.response?.data?.detail ?? e.message ?? 'Xatolik yuz berdi');
    } finally {
      setBusy(false);
    }
  };

  const t = COPY[lng];

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-line bg-cream/90 backdrop-blur">
        <Container className="flex h-16 items-center">
          <Link to={`/${lng}`} aria-label="Home"><Logo /></Link>
          <Link to={`/${lng}`} className="ml-auto text-sm text-ink-soft hover:text-ink">
            ← {t.back}
          </Link>
        </Container>
      </header>

      <main className="py-16">
        <Container className="max-w-2xl">
          {result ? (
            <SuccessPanel data={result} lng={lng} />
          ) : (
            <>
              <div className="kicker text-accent">{t.kicker}</div>
              <h1 className="mt-2 text-[36px] sm:text-[44px] font-semibold tracking-tight leading-[1.05]">
                {t.title}
              </h1>
              <p className="mt-3 max-w-prose text-ink-soft">{t.sub}</p>

              <form onSubmit={submit} className="card mt-10 grid grid-cols-1 gap-5 p-6 sm:p-8">
                <Field label={t.fields.businessName} required>
                  <input
                    required minLength={2} maxLength={120}
                    value={form.businessName}
                    onChange={(e) => update('businessName', e.target.value)}
                    className={inputClass}
                    placeholder="Bismillah Electronics"
                  />
                </Field>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <Field label={t.fields.ownerName} required>
                    <input
                      required minLength={2} maxLength={80}
                      value={form.ownerName}
                      onChange={(e) => update('ownerName', e.target.value)}
                      className={inputClass}
                      placeholder="Sardor Mamatov"
                    />
                  </Field>
                  <Field label={t.fields.phone} required>
                    <input
                      required minLength={4} maxLength={32}
                      type="tel"
                      value={form.phone}
                      onChange={(e) => update('phone', e.target.value)}
                      className={inputClass}
                      placeholder="+998 90 123 45 67"
                    />
                  </Field>
                </div>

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
                  {busy ? (
                    <><Loader2 size={18} className="animate-spin" /> {t.submitting}</>
                  ) : (
                    <><Send size={18} /> {t.submit} <ArrowRight size={16} /></>
                  )}
                </Button>

                <div className="text-[12px] text-muted">
                  {t.disclaimer.replace('{{days}}', '7')}
                </div>
              </form>
            </>
          )}
        </Container>
      </main>
    </div>
  );
}

function SuccessPanel({ data, lng }: { data: IntentResponse; lng: 'uz' | 'ru' }) {
  const t = COPY[lng];
  return (
    <div className="card p-8 sm:p-10 text-center">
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

      <a
        href={data.telegram_url}
        target="_blank"
        rel="noopener noreferrer"
        className="block"
      >
        <Button variant="primary" size="lg" block>
          <Send size={18} /> @{BOT_USERNAME} · {t.success.openCta} <ArrowRight size={16} />
        </Button>
      </a>

      <p className="mt-4 text-[12px] text-muted">{t.success.hint}</p>
    </div>
  );
}

// ── Small bits ─────────────────────────────────────────────────────────────

function Field({
  label, required, children,
}: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      <span>
        {label} {required && <span className="text-accent">*</span>}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  'h-11 w-full rounded-xl border border-line bg-cream px-3 text-base placeholder:text-muted focus:border-ink/30 focus:outline-none focus:bg-white';

const COPY = {
  uz: {
    back: 'Asosiy sahifa',
    kicker: 'DEMO',
    title: '7 kunlik bepul demo',
    sub: "Bu formani to'ldiring — sizning brendingiz ostida ishlaydigan demo bot va panel ochiladi. Karta talab qilinmaydi.",
    fields: {
      businessName: 'Biznes nomi',
      ownerName: 'Sizning ismingiz',
      phone: 'Telefon raqami',
      plan: 'Tarif',
    },
    consent: "Demo davomida ma'lumotlarim sinov uchun ishlatilishiga roziman.",
    consentRequired: "Roziligingizni belgilang.",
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
    back: 'На главную',
    kicker: 'ДЕМО',
    title: '7-дневное бесплатное демо',
    sub: 'Заполните форму — мы создадим демо-бот и панель под вашим брендом. Карта не нужна.',
    fields: {
      businessName: 'Название бизнеса',
      ownerName: 'Ваше имя',
      phone: 'Номер телефона',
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
