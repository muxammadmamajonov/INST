import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCircle2, Coins, Megaphone, Plus, Settings as SettingsIcon, ShieldAlert } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Button } from '@/components/ui/Button';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { usePlatformSettings } from '@/lib/queries';
import { usePutSetting } from '@/lib/mutations';

/**
 * Platforma admin · Sozlamalar.
 *
 * Avval bu sahifa dev-info dump edi. Endi haqiqiy boshqaruv:
 *   - Default plan/locale/timezone
 *   - Trial period uzunligi
 *   - Reminder offsetlari (kun)
 *   - Aloqa kanali (support / channel ID)
 *   - Reklama kvotalari
 *   - Custom KV
 */
export default function PlatformSettingsPage() {
  const { t } = useTranslation();
  const q = usePlatformSettings();
  const put = usePutSetting();
  const [openKv, setOpenKv] = useState(false);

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

  const saveGroup = async (key: string, value: unknown) => {
    try { await put.mutateAsync({ key, value }); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      alert(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <>
      <PageHeader
        kicker={`PLATFORM · ${t('nav.settings').toUpperCase()}`}
        title={t('nav.settings')}
        subtitle={t('platformSettings.subtitle')}
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md" onClick={() => setOpenKv(true)}>
              <Plus size={16} /> {t('platformSettings.addCustomKv')}
            </Button>
          </DesktopActionBar>
        }
      />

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
          <SaveBar onSave={() => saveGroup('defaults', defaults)} pending={put.isPending} />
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
          <SaveBar onSave={() => saveGroup('reminders', reminders)} pending={put.isPending} />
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
          <SaveBar onSave={() => saveGroup('support', support)} pending={put.isPending} />
        </SectionCard>

        {/* ── Billing currency / fees ───────────────────────────── */}
        <SectionCard icon={<Coins size={18} />} title={t('platformSettings.billingTitle')} hint={t('platformSettings.billingHint')}>
          <KV k={t('platformSettings.baseCurrency')} v="UZS" />
          <KV k={t('platformSettings.priceModel')} v={t('platformSettings.priceModelValue')} />
          <KV k={t('platformSettings.taxIncluded')} v={t('platformSettings.yes')} />
          <p className="mt-3 text-[12px] text-muted">{t('platformSettings.billingNote')}</p>
        </SectionCard>

        {/* ── Custom KV store ───────────────────────────────────── */}
        <SectionCard icon={<ShieldAlert size={18} />} title={t('platformSettings.customKvTitle')} hint={t('platformSettings.customKvHint')}>
          {q.isLoading && <div className="text-sm text-muted">{t('common.loading')}</div>}
          {!q.isLoading && (q.data?.length ?? 0) === 0 && (
            <div className="text-sm text-muted">{t('platformSettings.noCustomKv')}</div>
          )}
          <ul className="space-y-1.5">
            {q.data?.map((s) => (
              <li key={s.key} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-mono text-[12px] text-ink-soft">{s.key}</span>
                <span className="truncate font-mono text-[12px] text-muted">{JSON.stringify(s.value).slice(0, 80)}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <CustomKvModal open={openKv} onClose={() => setOpenKv(false)} />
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

function SaveBar({ onSave, pending }: { onSave: () => void | Promise<void>; pending: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="mt-3 flex items-center justify-end gap-2">
      <Button variant="primary" size="sm" onClick={onSave} disabled={pending}>
        {pending ? '…' : <><CheckCircle2 size={14} /> {t('common.save')}</>}
      </Button>
    </div>
  );
}

function CustomKvModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const put = usePutSetting();
  const [k, setK] = useState('');
  const [v, setV] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!open) { setK(''); setV(''); setErr(null); } }, [open]);

  const submit = async () => {
    setErr(null);
    let parsed: unknown = v;
    try { parsed = JSON.parse(v); } catch { /* keep as string */ }
    try { await put.mutateAsync({ key: k.trim(), value: parsed }); onClose(); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('platformSettings.addCustomKv')}
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={put.isPending}>{t('common.save')}</Button>
             </>
           }>
      <div className="grid gap-3">
        <Field label={t('platformSettings.kvKey')} required hint="snake_case">
          <input className={inputCls} value={k} onChange={(e) => setK(e.target.value)} placeholder="ads_enabled" />
        </Field>
        <Field label={t('platformSettings.kvValue')} hint={t('platformSettings.kvValueHint')}>
          <textarea className={inputCls + ' min-h-[80px] resize-y py-2 font-mono text-xs'}
                    value={v} onChange={(e) => setV(e.target.value)} placeholder='true' />
        </Field>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}
