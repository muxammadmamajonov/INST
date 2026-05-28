import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, Building2, Calculator, CheckCircle2, CreditCard, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Button } from '@/components/ui/Button';
import { Field, inputCls } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { useTenantSettings, type TenantSettingsBundle } from '@/lib/queries';
import { usePatchTenantSettings } from '@/lib/mutations';

type TabKey = 'profile' | 'calc' | 'payments' | 'reminders';

/**
 * Tenant Settings — 4 sub-pages rendered via in-page tabs (not URL sub-routes,
 * so the user can flip between them without page-load).
 *
 *   Profile   — biznes profili (nomi, logo, manzil, ish vaqti, aloqa)
 *   Calc      — bo'lib to'lash standart formulasi + chegaralar
 *   Payments  — Click/Payme/Cash/Card sozlash
 *   Reminders — bot eslatma matnlari + offsetlari + qaerga yuborish
 */
export default function TenantSettingsPage() {
  const { t } = useTranslation();
  const q = useTenantSettings();
  const [tab, setTab] = useState<TabKey>('profile');

  const tabs: { key: TabKey; label: string; icon: typeof Building2 }[] = [
    { key: 'profile',   label: t('tenantSettings.tabProfile'),   icon: Building2 },
    { key: 'calc',      label: t('tenantSettings.tabCalc'),      icon: Calculator },
    { key: 'payments',  label: t('tenantSettings.tabPayments'),  icon: CreditCard },
    { key: 'reminders', label: t('tenantSettings.tabReminders'), icon: Bell },
  ];

  return (
    <>
      <PageHeader
        kicker={`BUSINESS · ${t('nav.businessSettings').toUpperCase()}`}
        title={t('nav.businessSettings')}
        subtitle={t('tenantSettings.subtitle')}
        actions={<DesktopActionBar />}
      />

      {/* Tab strip */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {tabs.map((tt) => (
          <button
            key={tt.key}
            onClick={() => setTab(tt.key)}
            className={cn(
              'inline-flex h-10 items-center gap-2 rounded-pill border px-4 text-sm font-medium transition',
              tab === tt.key
                ? 'border-ink bg-ink text-white'
                : 'border-line bg-surface text-ink-soft hover:text-ink',
            )}
          >
            <tt.icon size={14} /> {tt.label}
          </button>
        ))}
      </div>

      {q.isLoading && (
        <div className="card p-12 text-center text-sm text-muted">{t('common.loading')}</div>
      )}

      {q.data && tab === 'profile'   && <ProfileTab data={q.data} />}
      {q.data && tab === 'calc'      && <CalcTab data={q.data} />}
      {q.data && tab === 'payments'  && <PaymentsTab data={q.data} />}
      {q.data && tab === 'reminders' && <RemindersTab data={q.data} />}
    </>
  );
}

// ── ProfileTab ────────────────────────────────────────────────────────

function ProfileTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const patch = usePatchTenantSettings();
  const [f, setF] = useState(data.profile);
  const [ok, setOk] = useState(false);

  const save = async () => {
    setOk(false);
    await patch.mutateAsync({ profile: f });
    setOk(true); setTimeout(() => setOk(false), 2500);
  };

  return (
    <SectionLayout title={t('tenantSettings.profileTitle')} hint={t('tenantSettings.profileHint')}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('tenantSettings.fldBusinessName')} required>
          <input className={inputCls} value={f.business_name ?? ''} onChange={(e) => setF({ ...f, business_name: e.target.value })} placeholder="iPhone Plaza" />
        </Field>
        <Field label={t('tenantSettings.fldLogoUrl')} hint={t('tenantSettings.fldLogoUrlHint')}>
          <input className={inputCls} value={f.logo_url ?? ''} onChange={(e) => setF({ ...f, logo_url: e.target.value })} placeholder="https://…" />
        </Field>
        <div className="md:col-span-2">
          <Field label={t('tenantSettings.fldAddress')}>
            <input className={inputCls} value={f.address ?? ''} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="Toshkent sh., Yunusobod tum., …" />
          </Field>
        </div>
        <Field label={t('tenantSettings.fldContactPhone')}>
          <input className={inputCls} value={f.contact_phone ?? ''} onChange={(e) => setF({ ...f, contact_phone: e.target.value })} placeholder="+998901234567" />
        </Field>
        <Field label={t('tenantSettings.fldContactEmail')}>
          <input type="email" className={inputCls} value={f.contact_email ?? ''} onChange={(e) => setF({ ...f, contact_email: e.target.value })} placeholder="info@…" />
        </Field>
        <Field label={t('tenantSettings.fldContactTelegram')} hint="@username">
          <input className={inputCls} value={f.contact_telegram ?? ''} onChange={(e) => setF({ ...f, contact_telegram: e.target.value.replace(/^@/, '') })} placeholder="manager" />
        </Field>
        <Field label={t('tenantSettings.fldCurrency')}>
          <select className={inputCls} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
            <option value="UZS">UZS — O'zbekiston so'm</option>
            <option value="USD">USD — US Dollar</option>
          </select>
        </Field>
        <Field label={t('tenantSettings.fldBizHoursStart')}>
          <input type="time" className={inputCls} value={f.business_hours.start ?? '09:00'} onChange={(e) => setF({ ...f, business_hours: { ...f.business_hours, start: e.target.value } })} />
        </Field>
        <Field label={t('tenantSettings.fldBizHoursEnd')}>
          <input type="time" className={inputCls} value={f.business_hours.end ?? '21:00'} onChange={(e) => setF({ ...f, business_hours: { ...f.business_hours, end: e.target.value } })} />
        </Field>
        <div className="md:col-span-2">
          <Field label={t('tenantSettings.fldReceiptFooter')} hint={t('tenantSettings.fldReceiptFooterHint')}>
            <textarea className={inputCls + ' min-h-[70px] resize-y py-2'} value={f.receipt_footer ?? ''} onChange={(e) => setF({ ...f, receipt_footer: e.target.value })} placeholder="Rahmat! Bizni tanlaganingiz uchun. +998901234567" />
          </Field>
        </div>
      </div>
      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />
    </SectionLayout>
  );
}

// ── CalcTab ───────────────────────────────────────────────────────────

const FORMULA_DESCS: Record<TenantSettingsBundle['calc']['default_calc_formula'], string> = {
  none:           'tenantSettings.fxNoneDesc',
  annuity:        'tenantSettings.fxAnnuityDesc',
  differentiated: 'tenantSettings.fxDiffDesc',
  markup:         'tenantSettings.fxMarkupDesc',
};

function CalcTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const patch = usePatchTenantSettings();
  const [f, setF] = useState(data.calc);
  const [ok, setOk] = useState(false);

  const save = async () => {
    setOk(false);
    await patch.mutateAsync({ calc: f });
    setOk(true); setTimeout(() => setOk(false), 2500);
  };

  return (
    <SectionLayout title={t('tenantSettings.calcTitle')} hint={t('tenantSettings.calcHint')}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label={t('tenantSettings.fldDefaultFormula')} hint={t('tenantSettings.fldDefaultFormulaHint')}>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {(['none', 'annuity', 'differentiated', 'markup'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setF({ ...f, default_calc_formula: k })}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition',
                    f.default_calc_formula === k
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-cream hover:border-ink/30',
                  )}
                >
                  <span className="text-[13px] font-semibold">{t(`tenantSettings.fx_${k}`)}</span>
                  <span className={cn('text-[11px]', f.default_calc_formula === k ? 'text-white/70' : 'text-muted')}>
                    {t(FORMULA_DESCS[k])}
                  </span>
                </button>
              ))}
            </div>
          </Field>
        </div>

        {(f.default_calc_formula === 'markup' || f.default_calc_formula === 'annuity') && (
          <Field
            label={f.default_calc_formula === 'markup' ? t('tenantSettings.fldMarkupPct') : t('tenantSettings.fldInterestPct')}
            hint="%"
          >
            <input type="number" min={0} step="0.1" className={inputCls}
                   value={f.default_markup_pct}
                   onChange={(e) => setF({ ...f, default_markup_pct: Number(e.target.value || 0) })} />
          </Field>
        )}

        <Field label={t('tenantSettings.fldMaxMonths')}>
          <input type="number" min={1} max={120} className={inputCls}
                 value={f.default_max_months}
                 onChange={(e) => setF({ ...f, default_max_months: Number(e.target.value || 12) })} />
        </Field>

        <Field label={t('tenantSettings.fldMinDownPct')} hint="%">
          <input type="number" min={0} max={100} step="1" className={inputCls}
                 value={f.default_min_down_pct}
                 onChange={(e) => setF({ ...f, default_min_down_pct: Number(e.target.value || 0) })} />
        </Field>

        <Field label={t('tenantSettings.fldLateFeePct')} hint={t('tenantSettings.fldLateFeePctHint')}>
          <input type="number" min={0} step="0.01" className={inputCls}
                 value={f.default_late_fee_pct_per_day}
                 onChange={(e) => setF({ ...f, default_late_fee_pct_per_day: Number(e.target.value || 0) })} />
        </Field>
      </div>

      <div className="mt-5 rounded-xl bg-cream p-4 text-[12px] text-muted">
        <span className="font-semibold text-ink">{t('tenantSettings.calcNoteTitle')}</span>{' '}
        {t('tenantSettings.calcNoteBody')}
      </div>

      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />
    </SectionLayout>
  );
}

// ── PaymentsTab ───────────────────────────────────────────────────────

function PaymentsTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const patch = usePatchTenantSettings();
  const [f, setF] = useState(data.payments);
  const [ok, setOk] = useState(false);

  const save = async () => {
    setOk(false);
    await patch.mutateAsync({ payments: f });
    setOk(true); setTimeout(() => setOk(false), 2500);
  };

  const toggle = (k: keyof TenantSettingsBundle['payments']['payment_methods']) =>
    setF({ ...f, payment_methods: { ...f.payment_methods, [k]: !f.payment_methods[k] } });

  return (
    <SectionLayout title={t('tenantSettings.paymentsTitle')} hint={t('tenantSettings.paymentsHint')}>
      <div className="mb-4 grid gap-2 md:grid-cols-3 lg:grid-cols-5">
        {(['cash', 'card', 'transfer', 'click', 'payme'] as const).map((k) => (
          <label key={k} className={cn(
            'flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm transition',
            f.payment_methods[k]
              ? 'border-accent bg-[color:var(--c-accent-soft)] text-ink'
              : 'border-line bg-cream text-ink-soft hover:border-ink/20',
          )}>
            <span className="font-medium">{t(`tenantSettings.pm_${k}`)}</span>
            <input type="checkbox" checked={!!f.payment_methods[k]} onChange={() => toggle(k)} />
          </label>
        ))}
      </div>

      {f.payment_methods.click && (
        <div className="mt-4 rounded-xl border border-line bg-cream p-4">
          <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">Click.uz</div>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Merchant ID">
              <input className={inputCls} value={f.click_merchant_id ?? ''} onChange={(e) => setF({ ...f, click_merchant_id: e.target.value })} />
            </Field>
            <Field label="Service ID">
              <input className={inputCls} value={f.click_service_id ?? ''} onChange={(e) => setF({ ...f, click_service_id: e.target.value })} />
            </Field>
            <Field label="Secret key" hint={t('tenantSettings.secretMasked')}>
              <input type="password" className={inputCls} value={f.click_secret_key ?? ''} onChange={(e) => setF({ ...f, click_secret_key: e.target.value })} placeholder="••••" />
            </Field>
          </div>
        </div>
      )}

      {f.payment_methods.payme && (
        <div className="mt-4 rounded-xl border border-line bg-cream p-4">
          <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">Payme.uz</div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Merchant ID">
              <input className={inputCls} value={f.payme_merchant_id ?? ''} onChange={(e) => setF({ ...f, payme_merchant_id: e.target.value })} />
            </Field>
            <Field label="Secret key" hint={t('tenantSettings.secretMasked')}>
              <input type="password" className={inputCls} value={f.payme_secret_key ?? ''} onChange={(e) => setF({ ...f, payme_secret_key: e.target.value })} placeholder="••••" />
            </Field>
          </div>
        </div>
      )}

      {(f.payment_methods.card || f.payment_methods.transfer) && (
        <Field label={t('tenantSettings.cardInstructions')} hint={t('tenantSettings.cardInstructionsHint')}>
          <textarea className={inputCls + ' mt-2 min-h-[90px] resize-y py-2'}
                    value={f.card_payment_instructions ?? ''}
                    onChange={(e) => setF({ ...f, card_payment_instructions: e.target.value })}
                    placeholder="Karta raqami: 8600 1234 5678 9012 (Aliyeva G.)" />
        </Field>
      )}

      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />
    </SectionLayout>
  );
}

// ── RemindersTab ──────────────────────────────────────────────────────

function RemindersTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const patch = usePatchTenantSettings();
  const [f, setF] = useState(data.reminders);
  const [ok, setOk] = useState(false);

  const tpl = (key: string) => f.reminder_templates[key] ?? '';
  const setTpl = (key: string, v: string) =>
    setF({ ...f, reminder_templates: { ...f.reminder_templates, [key]: v } });

  const save = async () => {
    setOk(false);
    await patch.mutateAsync({ reminders: f });
    setOk(true); setTimeout(() => setOk(false), 2500);
  };

  return (
    <SectionLayout title={t('tenantSettings.remindersTitle')} hint={t('tenantSettings.remindersHint')}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('tenantSettings.fldReminderTarget')} hint={t('tenantSettings.fldReminderTargetHint')}>
          <select className={inputCls} value={f.reminder_target}
                  onChange={(e) => setF({ ...f, reminder_target: e.target.value as 'owner' | 'channel' | 'both' })}>
            <option value="owner">{t('tenantSettings.tgt_owner')}</option>
            <option value="channel">{t('tenantSettings.tgt_channel')}</option>
            <option value="both">{t('tenantSettings.tgt_both')}</option>
          </select>
        </Field>
        <Field label={t('tenantSettings.fldChannelId')} hint="-100…">
          <input className={inputCls} value={f.reminder_channel_id ?? ''}
                 onChange={(e) => setF({ ...f, reminder_channel_id: e.target.value })}
                 placeholder="-1001234567890" />
        </Field>

        <Field label={t('tenantSettings.fldBeforeDueOffsets')} hint={t('tenantSettings.fldBeforeDueOffsetsHint')}>
          <input className={inputCls} value={(f.reminder_offsets_days ?? []).join(', ')}
                 onChange={(e) => setF({
                   ...f,
                   reminder_offsets_days: e.target.value.split(/[,\s]+/).map(Number).filter((x) => !isNaN(x)),
                 })} placeholder="3, 1, 0" />
        </Field>
        <Field label={t('tenantSettings.fldOverdueEvery')} hint={t('tenantSettings.fldOverdueEveryHint')}>
          <input type="number" min={1} max={30} className={inputCls}
                 value={f.reminder_overdue_every_days}
                 onChange={(e) => setF({ ...f, reminder_overdue_every_days: Number(e.target.value || 3) })} />
        </Field>
      </div>

      <div className="mt-6 space-y-4">
        <div className="text-[11px] uppercase tracking-wider text-muted">{t('tenantSettings.templatesTitle')}</div>
        <p className="text-[12px] text-muted">{t('tenantSettings.templatesHint')}</p>
        <TplField label={t('tenantSettings.tpl_before_due')}  value={tpl('before_due')}  onChange={(v) => setTpl('before_due', v)} />
        <TplField label={t('tenantSettings.tpl_due_today')}   value={tpl('due_today')}   onChange={(v) => setTpl('due_today', v)} />
        <TplField label={t('tenantSettings.tpl_overdue')}     value={tpl('overdue')}     onChange={(v) => setTpl('overdue', v)} />
        <TplField label={t('tenantSettings.tpl_owner_alert')} value={tpl('owner_overdue_alert')} onChange={(v) => setTpl('owner_overdue_alert', v)} />
      </div>

      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />
    </SectionLayout>
  );
}

function TplField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <textarea className={inputCls + ' min-h-[60px] resize-y py-2 font-mono text-[12px]'}
                value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

// ── shared chrome ─────────────────────────────────────────────────────

function SectionLayout({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-6">
      <div className="mb-5">
        <h3 className="text-base font-semibold">{title}</h3>
        {hint && <p className="mt-1 text-[12px] text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function SaveBar({ onSave, pending, ok }: { onSave: () => void; pending: boolean; ok: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="mt-6 flex items-center justify-end gap-3">
      {ok && (
        <span className="inline-flex items-center gap-1.5 text-[13px] text-success">
          <CheckCircle2 size={14} /> {t('tenantSettings.saved')}
        </span>
      )}
      <Button variant="primary" size="md" onClick={onSave} disabled={pending}>
        {pending && <Loader2 size={14} className="animate-spin" />}
        {t('common.save')}
      </Button>
    </div>
  );
}
