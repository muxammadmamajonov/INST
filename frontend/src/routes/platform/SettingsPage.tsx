import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bell, CheckCircle2, Coins, ListChecks, Loader2, Megaphone, Plus,
  Settings as SettingsIcon, Trash2,
} from 'lucide-react';
import { SettingsShell, type SettingsTab } from '@/components/layout/SettingsShell';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { Field, inputCls } from '@/components/ui/Modal';
import { NumberChips } from '@/components/ui/NumberChips';
import { Select } from '@/components/ui/Select';
import { CardManager, type PayoutCard } from '@/components/ui/CardManager';
import { TelegramInput } from '@/components/ui/FormFields';
import { toast } from '@/lib/feedback';
import { usePlatformSettings, useOnboardingOptions, type BizType, type HowFoundOption } from '@/lib/queries';
import { usePutSetting } from '@/lib/mutations';
import { slugify } from '@/lib/catalogSchema';

type TabKey = 'defaults' | 'reminders' | 'support' | 'billing' | 'onboarding';

/**
 * Platforma admin · Sozlamalar — URL-addressable master/detail via SettingsShell
 * (`?tab=`): deep-linkable, refresh-safe, Back-aware. Each sub-page saves its
 * own group; billing is read-only.
 */
export default function PlatformSettingsPage() {
  const { t } = useTranslation();
  const q = usePlatformSettings();
  const put = usePutSetting();
  const [saved, setSaved] = useState(false);

  const get = (key: string, fallback: unknown = '') => {
    const row = q.data?.find((s) => s.key === key);
    return row?.value ?? fallback;
  };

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
  // (#486) Persisted-state snapshots (JSON) per group — back the dirty flags
  // and the SaveBar Reset, so a half-typed edit can be reverted without a
  // reload and a clean group shows no Reset at all.
  const [baseline, setBaseline] = useState<{ d: string; r: string; s: string } | null>(null);

  useEffect(() => {
    if (!q.data) return;
    const d = {
      default_plan:     (get('default_plan', 'lite') as 'trial' | 'lite' | 'pro' | 'custom'),
      default_locale:   (get('default_locale', 'uz') as 'uz' | 'ru'),
      default_timezone: String(get('default_timezone', 'Asia/Tashkent')),
      trial_days:       Number(get('trial_days', 7)),
    };
    const r0 = get('reminders', {}) as Record<string, unknown>;
    const r = (r0 && typeof r0 === 'object') ? {
      before_due_days: Array.isArray(r0.before_due_days) ? r0.before_due_days as number[] : reminders.before_due_days,
      after_overdue_days: Array.isArray(r0.after_overdue_days) ? r0.after_overdue_days as number[] : reminders.after_overdue_days,
      receipt_review_sla_hours: typeof r0.receipt_review_sla_hours === 'number' ? r0.receipt_review_sla_hours : reminders.receipt_review_sla_hours,
    } : reminders;
    const s0 = get('support', {}) as Record<string, unknown>;
    const s = (s0 && typeof s0 === 'object') ? {
      support_username: String(s0.support_username ?? support.support_username),
      contact_channel_id: String(s0.contact_channel_id ?? support.contact_channel_id),
      company_email: String(s0.company_email ?? support.company_email),
    } : support;
    setDefaults(d); setReminders(r); setSupport(s);
    setBaseline({ d: JSON.stringify(d), r: JSON.stringify(r), s: JSON.stringify(s) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  // Which baseline slot a saved settings key refreshes (onboarding keys: none).
  const BASELINE_SLOT: Record<string, 'd' | 'r' | 's'> = { defaults: 'd', reminders: 'r', support: 's' };

  const saveGroup = async (key: string, value: unknown) => {
    try {
      await put.mutateAsync({ key, value });
      const slot = BASELINE_SLOT[key];
      if (slot) setBaseline((b) => (b ? { ...b, [slot]: JSON.stringify(value) } : b));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  const dirtyDefaults  = !!baseline && JSON.stringify(defaults)  !== baseline.d;
  const dirtyReminders = !!baseline && JSON.stringify(reminders) !== baseline.r;
  const dirtySupport   = !!baseline && JSON.stringify(support)   !== baseline.s;

  const tabs: SettingsTab[] = [
    { key: 'defaults',  label: t('platformSettings.defaultsTitle'),  sub: t('platformSettings.defaultsHint'),  icon: SettingsIcon },
    { key: 'reminders', label: t('platformSettings.remindersTitle'), sub: t('platformSettings.remindersHint'), icon: Bell },
    { key: 'support',   label: t('platformSettings.supportTitle'),   sub: t('platformSettings.supportHint'),   icon: Megaphone },
    { key: 'onboarding',label: t('platformSettings.onboardingTitle', 'Onboarding'), sub: t('platformSettings.onboardingHint', 'Biznes turlari va manbalar'), icon: ListChecks },
    { key: 'billing',   label: t('platformSettings.billingTitle'),   sub: t('platformSettings.billingHint'),   icon: Coins },
  ];

  return (
    <SettingsShell
      title={t('nav.settings')}
      tabs={tabs}
      loading={q.isLoading || (!q.data && !q.isError)}
      error={q.isError}
      onRetry={() => q.refetch()}
    >
      {(key) => {
        switch (key as TabKey) {
          case 'defaults': return (
            <SectionCard icon={<SettingsIcon size={18} />} title={t('platformSettings.defaultsTitle')} hint={t('platformSettings.defaultsHint')}>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t('platformSettings.defaultPlan')}>
                  <Select
                    value={defaults.default_plan}
                    onChange={(v) => setDefaults((p) => ({ ...p, default_plan: v as 'trial' | 'lite' | 'pro' | 'custom' }))}
                    options={[
                      { value: 'trial', label: 'Trial' },
                      { value: 'lite', label: 'Lite' },
                      { value: 'pro', label: 'Pro' },
                      { value: 'custom', label: 'Custom' },
                    ]}
                  />
                </Field>
                <Field label={t('platformSettings.defaultLocale')}>
                  <Select
                    value={defaults.default_locale}
                    onChange={(v) => setDefaults((p) => ({ ...p, default_locale: v as 'uz' | 'ru' }))}
                    options={[
                      { value: 'uz', label: "O'zbekcha" },
                      { value: 'ru', label: 'Русский' },
                    ]}
                  />
                </Field>
                <Field label={t('platformSettings.defaultTimezone')}>
                  <Select
                    value={defaults.default_timezone}
                    onChange={(v) => setDefaults((p) => ({ ...p, default_timezone: v }))}
                    options={['Asia/Tashkent', 'Asia/Samarkand', 'Asia/Almaty', 'Asia/Bishkek', 'Asia/Dushanbe', 'Asia/Ashgabat', 'Asia/Baku', 'Asia/Tbilisi', 'Asia/Yerevan', 'Asia/Dubai', 'Europe/Moscow', 'UTC'].map((z) => ({ value: z, label: z }))}
                  />
                </Field>
                <Field label={t('platformSettings.trialDays')} hint="days">
                  <input type="number" min={0} max={90} className={inputCls} value={defaults.trial_days}
                         onChange={(e) => setDefaults((p) => ({ ...p, trial_days: Number(e.target.value || 0) }))} />
                </Field>
              </div>
              <SaveBar onSave={() => saveGroup('defaults', defaults)} pending={put.isPending} ok={saved}
                       dirty={dirtyDefaults} onReset={() => baseline && setDefaults(JSON.parse(baseline.d))} />
            </SectionCard>
          );

          case 'reminders': return (
            <SectionCard icon={<Bell size={18} />} title={t('platformSettings.remindersTitle')} hint={t('platformSettings.remindersHint')}>
              {/* (#492) Chip editor instead of a free-text comma list: each
                  offset is a discrete, validated, removable token — a stray
                  letter or "3, , 1" can no longer silently drop a reminder day. */}
              <Field label={t('platformSettings.beforeDueDays')} hint={t('platformSettings.beforeDueDaysHint')}>
                <NumberChips values={reminders.before_due_days.map(String)}
                             unit={t('platformSettings.daysUnit', 'kun')}
                             placeholder={t('platformSettings.addDayOffset', '3, 1, 0 — Enter')}
                             onChange={(vals) => setReminders((p) => ({
                               ...p,
                               before_due_days: vals.map(Number).filter((x) => !isNaN(x)),
                             }))} />
              </Field>
              <Field label={t('platformSettings.afterOverdueDays')} hint={t('platformSettings.afterOverdueDaysHint')}>
                <NumberChips values={reminders.after_overdue_days.map(String)}
                             unit={t('platformSettings.daysUnit', 'kun')}
                             placeholder={t('platformSettings.addDayOffset', '1, 3, 7 — Enter')}
                             onChange={(vals) => setReminders((p) => ({
                               ...p,
                               after_overdue_days: vals.map(Number).filter((x) => !isNaN(x)),
                             }))} />
              </Field>
              <Field label={t('platformSettings.receiptSla')} hint="hours">
                <input type="number" min={1} className={inputCls} value={reminders.receipt_review_sla_hours}
                       onChange={(e) => setReminders((p) => ({ ...p, receipt_review_sla_hours: Number(e.target.value || 0) }))} />
              </Field>
              <SaveBar onSave={() => saveGroup('reminders', reminders)} pending={put.isPending} ok={saved}
                       dirty={dirtyReminders} onReset={() => baseline && setReminders(JSON.parse(baseline.r))} />
            </SectionCard>
          );

          case 'support': return (
            <SectionCard icon={<Megaphone size={18} />} title={t('platformSettings.supportTitle')} hint={t('platformSettings.supportHint')}>
              <Field label={t('platformSettings.supportUsername')}>
                <TelegramInput value={support.support_username}
                               onChange={(v) => setSupport((p) => ({ ...p, support_username: v }))} />
              </Field>
              <Field label={t('platformSettings.contactChannelId')}>
                <input className={inputCls} value={support.contact_channel_id}
                       onChange={(e) => setSupport((p) => ({ ...p, contact_channel_id: e.target.value }))} />
              </Field>
              <Field label={t('platformSettings.companyEmail')}>
                <input type="email" className={inputCls} value={support.company_email}
                       onChange={(e) => setSupport((p) => ({ ...p, company_email: e.target.value }))} />
              </Field>
              <SaveBar onSave={() => saveGroup('support', support)} pending={put.isPending} ok={saved}
                       dirty={dirtySupport} onReset={() => baseline && setSupport(JSON.parse(baseline.s))} />
            </SectionCard>
          );

          case 'onboarding': return <OnboardingTab />;

          case 'billing': return (
            <div className="space-y-4">
              <BillingCardsTab />
              <BillingProvidersTab />
            </div>
          );

          default: return null;
        }
      }}
    </SettingsShell>
  );
}

// ── Platform receiving cards (tenants transfer subscription fees here) ────────

function BillingCardsTab() {
  const { t } = useTranslation();
  const q = usePlatformSettings();
  const put = usePutSetting();
  const [cards, setCards] = useState<PayoutCard[]>([]);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const row = q.data?.find((s) => s.key === 'billing_cards');
    const v = (row?.value ?? {}) as { items?: PayoutCard[] };
    setCards(Array.isArray(v.items) ? v.items : []);
  }, [q.data]);

  const save = async () => {
    setOk(false);
    try {
      await put.mutateAsync({ key: 'billing_cards', value: { items: cards } });
      setOk(true); setTimeout(() => setOk(false), 2500);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <SectionCard icon={<Coins size={18} />}
                 title={t('platformSettings.cardsTitle', 'Qabul qiluvchi kartalar')}
                 hint={t('platformSettings.cardsHint', 'Bizneslar obuna to‘lovini shu kartalarga o‘tkazadi.')}>
      <CardManager cards={cards} onChange={setCards} />
      <SaveBar onSave={save} pending={put.isPending} ok={ok} />
    </SectionCard>
  );
}

// ── Online payment providers (Payme / Click merchant credentials) ────────────

interface ProviderCfg { merchant_id?: string; service_id?: string; secret_key?: string; enabled?: boolean }

function BillingProvidersTab() {
  const { t } = useTranslation();
  const q = usePlatformSettings();
  const put = usePutSetting();
  const [payme, setPayme] = useState<ProviderCfg>({});
  const [click, setClick] = useState<ProviderCfg>({});
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const row = q.data?.find((s) => s.key === 'billing_providers');
    const v = (row?.value ?? {}) as { payme?: ProviderCfg; click?: ProviderCfg };
    setPayme(v.payme ?? {});
    setClick(v.click ?? {});
  }, [q.data]);

  const save = async () => {
    setOk(false);
    try {
      await put.mutateAsync({ key: 'billing_providers', value: { payme, click } });
      setOk(true); setTimeout(() => setOk(false), 2500);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  const toggleRow = (label: string, cfg: ProviderCfg, set: (c: ProviderCfg) => void, withService: boolean) => (
    <div className="rounded-card border border-line p-4">
      <label className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold">{label}</span>
        <Switch checked={!!cfg.enabled} onChange={(v) => set({ ...cfg, enabled: v })} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Merchant ID">
          <input className={inputCls} value={cfg.merchant_id ?? ''} onChange={(e) => set({ ...cfg, merchant_id: e.target.value })} />
        </Field>
        {withService && (
          <Field label="Service ID">
            <input className={inputCls} value={cfg.service_id ?? ''} onChange={(e) => set({ ...cfg, service_id: e.target.value })} />
          </Field>
        )}
        <Field label={t('platformSettings.secretKey', 'Maxfiy kalit')} hint={t('platformSettings.secretMasked', 'Yashirilgan')}>
          <input type="password" className={inputCls} value={cfg.secret_key ?? ''} onChange={(e) => set({ ...cfg, secret_key: e.target.value })} placeholder="••••" />
        </Field>
      </div>
    </div>
  );

  return (
    <SectionCard icon={<Coins size={18} />}
                 title={t('platformSettings.providersTitle', 'Onlayn to‘lov (Payme / Click)')}
                 hint={t('platformSettings.providersHint', 'Merchant ma‘lumotlarini kiriting. Yoqilmaguncha bizneslarga ko‘rinmaydi.')}>
      <div className="space-y-3">
        {toggleRow('Payme', payme, setPayme, false)}
        {toggleRow('Click', click, setClick, true)}
      </div>
      <SaveBar onSave={save} pending={put.isPending} ok={ok} />
    </SectionCard>
  );
}

// ── Onboarding taxonomies (business types + acquisition channels) ─────────────

function OnboardingTab() {
  const { t } = useTranslation();
  const options = useOnboardingOptions();
  const put = usePutSetting();
  const [types, setTypes] = useState<BizType[]>([]);
  const [channels, setChannels] = useState<HowFoundOption[]>([]);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (options.data) {
      setTypes(options.data.business_types);
      setChannels(options.data.how_found_options);
    }
  }, [options.data]);

  const save = async () => {
    setOk(false);
    // Normalise: derive a slug/value from the name when missing; drop blanks.
    const cleanTypes = types
      .filter((x) => x.name_uz.trim() || x.name_ru.trim())
      .map((x) => ({ ...x, slug: x.slug || slugify(x.name_uz || x.name_ru) }));
    const cleanChannels = channels
      .filter((x) => x.label_uz.trim() || x.label_ru.trim())
      .map((x) => ({ ...x, value: x.value || slugify(x.label_uz || x.label_ru).replace(/-/g, '_') }));
    try {
      await put.mutateAsync({ key: 'business_types', value: cleanTypes });
      await put.mutateAsync({ key: 'how_found_options', value: cleanChannels });
      setTypes(cleanTypes); setChannels(cleanChannels);
      setOk(true); setTimeout(() => setOk(false), 2500);
      options.refetch();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  const setType = (i: number, p: Partial<BizType>) => setTypes((a) => a.map((x, idx) => idx === i ? { ...x, ...p } : x));
  const setChan = (i: number, p: Partial<HowFoundOption>) => setChannels((a) => a.map((x, idx) => idx === i ? { ...x, ...p } : x));

  return (
    <div className="space-y-5">
      <SectionCard icon={<ListChecks size={18} />} title={t('platformSettings.bizTypesTitle', 'Biznes turlari')}
                   hint={t('platformSettings.bizTypesHint', 'Onboarding sehrgarida ko‘rsatiladi. Emoji + ikki tildagi nom.')}>
        <ul className="space-y-2">
          {types.map((bt, i) => (
            <li key={i} className="flex items-center gap-2">
              <input className={inputCls + ' w-14 text-center'} value={bt.emoji ?? ''} maxLength={4}
                     onChange={(e) => setType(i, { emoji: e.target.value })} placeholder="📦" />
              <input className={inputCls} value={bt.name_uz} onChange={(e) => setType(i, { name_uz: e.target.value })} placeholder="UZ" />
              <input className={inputCls} value={bt.name_ru} onChange={(e) => setType(i, { name_ru: e.target.value })} placeholder="RU" />
              <button type="button" onClick={() => setTypes((a) => a.filter((_, idx) => idx !== i))}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line text-danger hover:bg-[color:var(--c-danger-soft)]">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
        <Button variant="outline" size="sm" className="mt-3"
                onClick={() => setTypes((a) => [...a, { slug: '', name_uz: '', name_ru: '', emoji: '' }])}>
          <Plus size={14} /> {t('common.add', 'Qo‘shish')}
        </Button>
      </SectionCard>

      <SectionCard icon={<Megaphone size={18} />} title={t('platformSettings.howFoundTitle', 'Bizni qanday topdingiz?')}
                   hint={t('platformSettings.howFoundHint', 'Onboardingdagi javob variantlari.')}>
        <ul className="space-y-2">
          {channels.map((c, i) => (
            <li key={i} className="flex items-center gap-2">
              <input className={inputCls} value={c.label_uz} onChange={(e) => setChan(i, { label_uz: e.target.value })} placeholder="UZ" />
              <input className={inputCls} value={c.label_ru} onChange={(e) => setChan(i, { label_ru: e.target.value })} placeholder="RU" />
              <button type="button" onClick={() => setChannels((a) => a.filter((_, idx) => idx !== i))}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line text-danger hover:bg-[color:var(--c-danger-soft)]">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
        <Button variant="outline" size="sm" className="mt-3"
                onClick={() => setChannels((a) => [...a, { value: '', label_uz: '', label_ru: '' }])}>
          <Plus size={14} /> {t('common.add', 'Qo‘shish')}
        </Button>
      </SectionCard>

      <SaveBar onSave={save} pending={put.isPending} ok={ok} />
    </div>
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

function SaveBar({ onSave, pending, ok, dirty, onReset }: {
  onSave: () => void; pending: boolean; ok: boolean;
  /** (#486) When provided, a secondary Revert button appears while dirty and
   *  restores the last persisted values without a reload. */
  dirty?: boolean; onReset?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="mt-6 flex items-center justify-end gap-3">
      {ok && (
        <span className="inline-flex items-center gap-1.5 text-[13px] text-success">
          <CheckCircle2 size={14} /> {t('common.saved', 'Saqlandi')}
        </span>
      )}
      {onReset && dirty && (
        <Button variant="outline" size="md" onClick={onReset} disabled={pending}>
          {t('common.revert', 'Qaytarish')}
        </Button>
      )}
      <Button variant="primary" size="md" onClick={onSave} disabled={pending}>
        {pending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
        {t('common.save')}
      </Button>
    </div>
  );
}
