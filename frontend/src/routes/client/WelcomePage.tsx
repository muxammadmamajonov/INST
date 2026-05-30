import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Briefcase, Loader2, MessageCircle, ShoppingBag, Users,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, inputCls } from '@/components/ui/Modal';
import { PhoneInput } from '@/components/ui/FormFields';
import { phoneOrEmpty } from '@/lib/phone';
import { cn } from '@/lib/cn';
import { api } from '@/lib/api';
import { useSession } from '@/store/session';
import { useMySummary } from '@/lib/queries';
import { SUPPORT_USERNAME, getTelegramWebApp } from '@/lib/telegram';

/**
 * Shown to authenticated users who have no platform_role and no tenant
 * memberships — i.e. they came in via Telegram but they're not yet
 * connected to any shop.
 *
 * 3 cards / 3 personas:
 *   1. I want to buy on credit          → look for the shop's invite
 *   2. I run a business                 → start a 7-day demo
 *   3. I want to work as a staff member → contact support
 */
export default function ClientWelcomePage() {
  const { t } = useTranslation();
  const me   = useSession((s) => s.me);
  const nav  = useNavigate();
  const locale = window.location.pathname.split('/')[1] === 'ru' ? 'ru' : 'uz';

  // Business onboarding form (shown inside the webapp instead of bouncing to
  // the marketing /demo page + bot round-trip).
  const [showBiz, setShowBiz] = useState(false);
  const [bizName, setBizName] = useState('');
  const [ownerName, setOwnerName] = useState(me?.firstName ?? '');
  const [phone, setPhone] = useState(me?.phone ?? '');
  const [plan, setPlan] = useState<'lite' | 'pro' | 'custom'>('lite');
  const [busy, setBusy] = useState(false);
  const [bizErr, setBizErr] = useState<string | null>(null);

  const startBusiness = async () => {
    if (bizName.trim().length < 2) { setBizErr(t('welcome.business.nameErr', 'Biznes nomini kiriting (kamida 2 harf)')); return; }
    setBusy(true); setBizErr(null);
    try {
      await api.post('/auth/provision-trial', {
        business_name: bizName.trim(),
        owner_name: ownerName.trim() || undefined,
        phone: phoneOrEmpty(phone) || undefined,
        plan_code: plan,
        locale,
      });
      // Full reload re-bootstraps the session so the app sees the new tenant
      // and routes straight to the owner dashboard.
      window.location.replace(`/${locale}/tenant/overview`);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setBizErr(e.response?.data?.detail ?? t('common.errorLoading'));
      setBusy(false);
    }
  };

  // If we were opened with a start_param (Telegram Mini-App deep-link),
  // forward to the invitation join page.
  const [forwarded, setForwarded] = useState(false);
  useEffect(() => {
    if (forwarded) return;
    const tg = getTelegramWebApp() as { initDataUnsafe?: { start_param?: string } } | undefined;
    const sp = tg?.initDataUnsafe?.start_param;
    if (sp && sp.startsWith('inv_')) {
      setForwarded(true);
      nav(`/i/${sp.slice(4)}`, { replace: true });
    }
  }, [nav, forwarded]);

  // If the user already has installments at some shop, skip the 3-personas
  // hub and take them straight to the home screen. The summary query is
  // cheap and the redirect happens before render so they never see a flash
  // of the placeholder cards.
  const summary = useMySummary();
  useEffect(() => {
    if (forwarded) return;
    const count = summary.data?.installments_count ?? 0;
    if (count > 0) {
      const locale = window.location.pathname.split('/')[1] === 'ru' ? 'ru' : 'uz';
      setForwarded(true);
      nav(`/${locale}/me/my`, { replace: true });
    }
  }, [summary.data, nav, forwarded]);

  if (showBiz) {
    return (
      <div className="mx-auto w-full max-w-[480px]">
        <button onClick={() => setShowBiz(false)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink">
          <ArrowLeft size={16} /> {t('common.back', 'Orqaga')}
        </button>
        <div className="card p-6">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[color:var(--c-accent-soft)] text-accent">
            <Briefcase size={22} />
          </span>
          <h2 className="mt-4 text-[20px] font-semibold tracking-tight">{t('welcome.business.formTitle', 'Biznesingizni oching')}</h2>
          <p className="mt-1.5 text-sm text-ink-soft">{t('welcome.business.formBody', '14 kunlik bepul demo. Karta shart emas — hoziroq boshlang.')}</p>
          <div className="mt-5 grid gap-3">
            <Field label={t('welcome.business.nameLabel', 'Biznes nomi')} required>
              <input className={inputCls} value={bizName} maxLength={120} autoFocus
                     onChange={(e) => setBizName(e.target.value)}
                     placeholder={t('welcome.business.namePh', 'Masalan: Bismillah Electronics')} />
            </Field>
            <Field label={t('welcome.business.ownerLabel', 'Ismingiz')}>
              <input className={inputCls} value={ownerName} maxLength={120}
                     onChange={(e) => setOwnerName(e.target.value)}
                     placeholder={t('welcome.business.ownerPh', 'Ism Familiya')} />
            </Field>
            <Field label={t('welcome.business.phoneLabel', 'Telefon')}>
              <PhoneInput value={phone} onChange={setPhone} />
            </Field>
            <Field label={t('welcome.business.planLabel', 'Qiziqayotgan tarif')}>
              <div className="grid grid-cols-3 gap-2">
                {(['lite', 'pro', 'custom'] as const).map((p) => (
                  <button key={p} type="button" onClick={() => setPlan(p)}
                          className={cn('rounded-xl border py-2.5 text-[13px] font-semibold transition',
                            plan === p ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-ink/5')}>
                    {p.toUpperCase()}
                  </button>
                ))}
              </div>
            </Field>
          </div>
          {bizErr && <div className="mt-3 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{bizErr}</div>}
          <Button variant="primary" size="lg" className="mt-5 w-full" onClick={startBusiness} disabled={busy || bizName.trim().length < 2}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            {t('welcome.business.formCta', 'Demoni boshlash')} <ArrowRight size={15} />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[640px]">
      <header className="mb-8 text-center sm:text-left">
        <div className="text-[28px] font-semibold tracking-tight">
          {t('welcome.greeting', { name: me?.firstName ?? '' })}
        </div>
        <p className="mt-2 text-[15px] text-ink-soft">
          {t('welcome.tagline')}
        </p>
        <div className="mt-3 text-[13px] text-muted">{t('welcome.choose')}</div>
      </header>

      <div className="grid gap-4">
        {/* Card 1 — Customer */}
        <article className="card flex flex-col p-6 sm:flex-row sm:items-center sm:gap-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[color:var(--c-accent-soft)] text-accent">
            <ShoppingBag size={22} />
          </span>
          <div className="mt-3 min-w-0 flex-1 sm:mt-0">
            <h3 className="text-[17px] font-semibold tracking-tight">{t('welcome.customer.title')}</h3>
            <p className="mt-1 text-sm text-ink-soft">{t('welcome.customer.body')}</p>
          </div>
          <a
            href={`https://t.me/${SUPPORT_USERNAME}`}
            target="_blank" rel="noreferrer"
            className="mt-4 inline-flex h-10 items-center justify-center gap-1 rounded-pill border border-line bg-surface px-4 text-[13px] font-medium text-ink-soft hover:bg-ink/5 sm:mt-0 sm:shrink-0"
          >
            {t('welcome.customer.cta')} <ArrowRight size={14} />
          </a>
        </article>

        {/* Card 2 — Business owner (primary CTA) */}
        <article className="rounded-card bg-ink text-white p-6 flex flex-col sm:flex-row sm:items-center sm:gap-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-accent">
            <Briefcase size={22} />
          </span>
          <div className="mt-3 min-w-0 flex-1 sm:mt-0">
            <h3 className="text-[17px] font-semibold tracking-tight">{t('welcome.business.title')}</h3>
            <p className="mt-1 text-sm text-white/70">{t('welcome.business.body')}</p>
          </div>
          <Button
            variant="primary"
            size="md"
            className="mt-4 sm:mt-0 sm:shrink-0"
            onClick={() => setShowBiz(true)}
          >
            {t('welcome.business.cta')} <ArrowRight size={14} />
          </Button>
        </article>

        {/* Card 3 — Staff */}
        <article className="card flex flex-col p-6 sm:flex-row sm:items-center sm:gap-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-cream text-ink">
            <Users size={22} />
          </span>
          <div className="mt-3 min-w-0 flex-1 sm:mt-0">
            <h3 className="text-[17px] font-semibold tracking-tight">{t('welcome.staff.title')}</h3>
            <p className="mt-1 text-sm text-ink-soft">{t('welcome.staff.body')}</p>
          </div>
          <a
            href={`https://t.me/${SUPPORT_USERNAME}`}
            target="_blank" rel="noreferrer"
            className="mt-4 inline-flex h-10 items-center justify-center gap-1 rounded-pill border border-line bg-surface px-4 text-[13px] font-medium text-ink-soft hover:bg-ink/5 sm:mt-0 sm:shrink-0"
          >
            <MessageCircle size={14} /> {t('welcome.staff.cta')}
          </a>
        </article>
      </div>

      <p className="mt-8 text-center text-[12px] text-muted">
        {t('welcome.footer')}{' '}
        <a href={`https://t.me/${SUPPORT_USERNAME}`} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          @{SUPPORT_USERNAME}
        </a>
      </p>
    </div>
  );
}
