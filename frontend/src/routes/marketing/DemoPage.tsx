import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Loader2, Send } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { PublicShell } from '@/components/marketing/PublicLayout';
import { SmartContact, isValidPhone } from '@/components/ui/SmartContact';
import { api } from '@/lib/api';
import { BOT_USERNAME } from '@/lib/telegram';
import { usePublicPlans } from '@/lib/queries';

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

  // The demo doesn't ask visitors to pick a plan — it provisions a free trial on
  // the popular plan; they upgrade later (enterprise is contact-sales anyway).
  // We read the real catalog only to send a valid default plan_code.
  const { data: allPlans } = usePublicPlans();

  const [form, setForm] = useState({
    businessName: '',
    ownerName: '',
    contact: '+998 ',
    plan: params.get('plan') ?? '',
    consent: false,
  });

  // Default-select a real plan once they load (prefer the popular one), and
  // correct any stale/invalid ?plan= code that isn't a self-serve plan.
  useEffect(() => {
    const sel = (allPlans ?? []).filter((p) => !p.is_contact_sales);
    if (sel.length && !sel.some((p) => p.code === form.plan)) {
      setForm((s) => ({ ...s, plan: (sel.find((p) => p.is_popular) ?? sel[0]).code }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allPlans]);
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
            <div className="mx-auto w-full max-w-xl">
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
            </div>
          )}
        </Container>
      </section>
    </PublicShell>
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
