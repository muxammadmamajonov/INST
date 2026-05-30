import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCircle2, Coins, Loader2, Megaphone, Settings as SettingsIcon } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Button } from '@/components/ui/Button';
import { Field, inputCls } from '@/components/ui/Modal';
import { MobileHeader } from '@/components/mobile/primitives';
import { toast } from '@/lib/feedback';
import { usePlatformSettings } from '@/lib/queries';
import { usePutSetting } from '@/lib/mutations';

/**
 * Platforma admin · Sozlamalar.
 *
 * Haqiqiy boshqaruv:
 *   - Default plan/locale/timezone
 *   - Trial period uzunligi
 *   - Reminder offsetlari (kun)
 *   - Aloqa kanali (support / channel ID)
 * Bitta "Saqlash" tugmasi barcha bo'limlarni birga saqlaydi.
 */
export default function PlatformSettingsPage() {
  const { t } = useTranslation();
  const q = usePlatformSettings();
  const put = usePutSetting();
  const [saved, setSaved] = useState(false);

  // Resolve a setting by key with a fallback
  const get = (key: string, fallback: unknown = '') => {
    const row = q.data?.find((s) => s.key === key);
    return row?.value ?? fallback;
  };

  // Local form state per group — pre-fill from API on first render.
  const [defaults, setDefaults] = useState({
    default_plan: 'lite' as 'trial' | 'lite' | 'pro' | 'custom',
    default_locale: 'uz' as 'uz' | 'ru',
    default_timezone: 'Asia/Tashkent',
    trial_days: 7,
  });
  const [reminders, setReminders] = useState({
    before_due_days: [3, 1, 0] as number[],
    after_overdue_days: [1, 3, 7] as number[],
    receipt_review_sla_hours: 24,
  });
  const [support, setSupport] = useState({
    support_username: 'MuddatoSupport',
    contact_channel_id: '-1003916712263',
    company_email: 'salom@muddato.uz',
  });

  // Hydrate from server once when settings load
  useEffect(() => {
    if (!q.data) return;
    setDefaults({
      default_plan:     (get('default_plan', 'lite') as 'trial' | 'lite' | 'pro' | 'custom'),
      default_locale:   (get('default_locale', 'uz') as 'uz' | 'ru'),
      default_timezone: String(get('default_timezone', 'Asia/Tashkent')),
      trial_days:       Number(get('trial_days', 7)),
    });
    const r = get('reminders', {}) as Record<string, unknown>;
    if (r && typeof r === 'object') {
      setReminders((prev) => ({
        before_due_days: Array.isArray(r.before_due_days) ? r.before_due_days as number[] : prev.before_due_days,
        after_overdue_days: Array.isArray(r.after_overdue_days) ? r.after_overdue_days as number[] : prev.after_overdue_days,
        receipt_review_sla_hours: typeof r.receipt_review_sla_hours === 'number' ? r.receipt_review_sla_hours : prev.receipt_review_sla_hours,
      }));
    }
    const s = get('support', {}) as Record<string, unknown>;
    if (s && typeof s === 'object') {
      setSupport((prev) => ({
        support_username: String(s.support_username ?? prev.support_username),
        contact_channel_id: String(s.contact_channel_id ?? prev.contact_channel_id),
        company_email: String(s.company_email ?? prev.company_email),
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const saveAll = async () => {
    try {
      await Promise.all([
        put.mutateAsync({ key: 'defaults', value: defaults }),
        put.mutateAsync({ key: 'reminders', value: reminders }),
        put.mutateAsync({ key: 'support', value: support }),
      ]);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.settings').toUpperCase()}`}
          title={t('nav.settings')}
          subtitle={t('platformSettings.subtitle')}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={saveAll} disabled={put.isPending}>
                {put.isPending ? <Loader2 size={16} className="animate-spin" />
                  : saved ? <CheckCircle2 size={16} /> : <CheckCircle2 size={16} />}
                {saved ? t('common.saved', 'Saqlandi') : t('common.save')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader
          title={t('nav.settings')}
          action={
            <button
              onClick={saveAll}
              disabled={put.isPending}
              aria-label={t('common.save')}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-white shadow-pop disabled:opacity-50"
            >
              {put.isPending ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
            </button>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* ── Defaults ───────────────────────────────────────────── */}
        <SectionCard icon={<SettingsIcon size={18} />} title={t('platformSettings.defaultsTitle')} hint={t('platformSettings.defaultsHint')}>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t('platformSettings.defaultPlan')}>
              <select className={inputCls} value={defaults.default_plan}
                      onChange={(e) => setDefaults((p) => ({ ...p, default_plan: e.target.value as 'trial' | 'lite' | 'pro' | 'custom' }))}>
                <option value="trial">Trial</option><option value="lite">Lite</option>
                <option value="pro">Pro</option><option value="custom">Custom</option>
              </select>
            </Field>
            <Field label={t('platformSettings.defaultLocale')}>
              <select className={inputCls} value={defaults.default_locale}
                      onChange={(e) => setDefaults((p) => ({ ...p, default_locale: e.target.value as 'uz' | 'ru' }))}>
                <option value="uz">O'zbekcha</option>
                <option value="ru">Русский</option>
              </select>
            </Field>
            <Field label={t('platformSettings.defaultTimezone')}>
              <input className={inputCls} value={defaults.default_timezone}
                     onChange={(e) => setDefaults((p) => ({ ...p, default_timezone: e.target.value }))} />
            </Field>
            <Field label={t('platformSettings.trialDays')} hint="days">
              <input type="number" min={0} max={90} className={inputCls} value={defaults.trial_days}
                     onChange={(e) => setDefaults((p) => ({ ...p, trial_days: Number(e.target.value || 0) }))} />
            </Field>
          </div>
        </SectionCard>

        {/* ── Reminders ──────────────────────────────────────────── */}
        <SectionCard icon={<Bell size={18} />} title={t('platformSettings.remindersTitle')} hint={t('platformSettings.remindersHint')}>
          <Field label={t('platformSettings.beforeDueDays')} hint={t('platformSettings.beforeDueDaysHint')}>
            <input className={inputCls} value={reminders.before_due_days.join(', ')}
                   placeholder="3, 1, 0"
                   onChange={(e) => setReminders((p) => ({
                     ...p,
                     before_due_days: e.target.value.split(/[,\s]+/).map(Number).filter((x) => !isNaN(x)),
                   }))} />
          </Field>
          <Field label={t('platformSettings.afterOverdueDays')} hint={t('platformSettings.afterOverdueDaysHint')}>
            <input className={inputCls} value={reminders.after_overdue_days.join(', ')}
                   placeholder="1, 3, 7, 14"
                   onChange={(e) => setReminders((p) => ({
                     ...p,
                     after_overdue_days: e.target.value.split(/[,\s]+/).map(Number).filter((x) => !isNaN(x)),
                   }))} />
          </Field>
          <Field label={t('platformSettings.receiptSla')} hint="hours">
            <input type="number" min={1} className={inputCls} value={reminders.receipt_review_sla_hours}
                   onChange={(e) => setReminders((p) => ({ ...p, receipt_review_sla_hours: Number(e.target.value || 0) }))} />
          </Field>
        </SectionCard>

        {/* ── Support contact ───────────────────────────────────── */}
        <SectionCard icon={<Megaphone size={18} />} title={t('platformSettings.supportTitle')} hint={t('platformSettings.supportHint')}>
          <Field label={t('platformSettings.supportUsername')} hint="without @">
            <input className={inputCls} value={support.support_username}
                   onChange={(e) => setSupport((p) => ({ ...p, support_username: e.target.value.replace(/^@/, '') }))} />
          </Field>
          <Field label={t('platformSettings.contactChannelId')}>
            <input className={inputCls} value={support.contact_channel_id}
                   onChange={(e) => setSupport((p) => ({ ...p, contact_channel_id: e.target.value }))} />
          </Field>
          <Field label={t('platformSettings.companyEmail')}>
            <input type="email" className={inputCls} value={support.company_email}
                   onChange={(e) => setSupport((p) => ({ ...p, company_email: e.target.value }))} />
          </Field>
        </SectionCard>

        {/* ── Billing currency / fees ───────────────────────────── */}
        <SectionCard icon={<Coins size={18} />} title={t('platformSettings.billingTitle')} hint={t('platformSettings.billingHint')}>
          <KV k={t('platformSettings.baseCurrency')} v="UZS" />
          <KV k={t('platformSettings.priceModel')} v={t('platformSettings.priceModelValue')} />
          <KV k={t('platformSettings.taxIncluded')} v={t('platformSettings.yes')} />
          <p className="mt-3 text-[12px] text-muted">{t('platformSettings.billingNote')}</p>
        </SectionCard>
      </div>

      {/* Single save for the whole page — also sticky on mobile. */}
      <div className="mt-6 flex justify-end">
        <Button variant="primary" size="md" onClick={saveAll} disabled={put.isPending}>
          {put.isPending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
          {saved ? t('common.saved', 'Saqlandi') : t('common.save')}
        </Button>
      </div>
    </>
  );
}

function SectionCard({
  icon, title, hint, children,
}: { icon: React.ReactNode; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color:var(--c-accent-soft)] text-accent">{icon}</span>
        <div>
          <h3 className="text-base font-semibold">{title}</h3>
          {hint && <p className="text-[12px] text-muted">{hint}</p>}
        </div>
      </div>
      <div className="mt-5 space-y-3">{children}</div>
    </section>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="text-muted">{k}</dt>
      <dd className="truncate text-[13px] text-ink-soft">{v}</dd>
    </div>
  );
}

