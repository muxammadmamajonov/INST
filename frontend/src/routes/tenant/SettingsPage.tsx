import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, Bell, Bot, Building2, Calculator, CalendarDays, CheckCircle2, ChevronRight, CreditCard,
  ExternalLink, FileText, Loader2, MessageSquare, Package, Plus, Send, ShieldCheck, Trash2, UserPlus,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { MobileHeader } from '@/components/mobile/primitives';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Button } from '@/components/ui/Button';
import { Field, inputCls } from '@/components/ui/Modal';
import { PhoneInput, EmailInput, TelegramInput } from '@/components/ui/FormFields';
import { Select } from '@/components/ui/Select';
import { TimePicker } from '@/components/ui/TimePicker';
import { CardManager } from '@/components/ui/CardManager';
import { cn } from '@/lib/cn';
import { confirmDialog } from '@/lib/feedback';
import { api } from '@/lib/api';
import { money, shortDate } from '@/lib/format';
import {
  useTenantSettings, useSmsUsage, useSmsHistory, useOnboardingOptions,
  type TenantSettingsBundle, type CustomFieldDef,
} from '@/lib/queries';
import {
  usePatchTenantSettings, useActivateTenantBot, useDeactivateTenantBot,
} from '@/lib/mutations';

type TabKey = 'profile' | 'calc' | 'payments' | 'reminders' | 'bot' | 'customerForm' | 'productForm' | 'contract' | 'risk' | 'sms';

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
  // null = the menu list; a key = that sub-page (with a back button).
  const [tab, setTab] = useState<TabKey | null>(null);

  const tabs: { key: TabKey; label: string; sub: string; icon: typeof Building2 }[] = [
    { key: 'profile',      label: t('tenantSettings.tabProfile'),      sub: t('tenantSettings.subProfile', 'Nom, logo, aloqa'), icon: Building2 },
    { key: 'bot',          label: t('tenantSettings.tabBot'),          sub: t('tenantSettings.subBot', 'Telegram bot'), icon: Bot },
    { key: 'customerForm', label: t('tenantSettings.tabCustomerForm'), sub: t('tenantSettings.subCustomerForm', 'Mijoz formasi maydonlari'), icon: UserPlus },
    { key: 'productForm',  label: t('tenantSettings.tabProductForm', 'Katalog maydonlari'), sub: t('tenantSettings.subProductForm', 'Mahsulot maydonlari'), icon: Package },
    { key: 'calc',         label: t('tenantSettings.tabCalc'),         sub: t('tenantSettings.subCalc', "Bo'lib to'lash sozlamalari"), icon: Calculator },
    { key: 'payments',     label: t('tenantSettings.tabPayments'),     sub: t('tenantSettings.subPayments', "To'lov usullari"), icon: CreditCard },
    { key: 'reminders',    label: t('tenantSettings.tabReminders'),    sub: t('tenantSettings.subReminders', 'Eslatma jadvali'), icon: Bell },
    { key: 'sms',          label: t('tenantSettings.tabSms', 'SMS'),    sub: t('tenantSettings.subSms', 'SMS byudjeti'), icon: MessageSquare },
    { key: 'contract',     label: t('tenantSettings.tabContract', 'Shartnoma'), sub: t('tenantSettings.subContract', 'Shartnoma shabloni'), icon: FileText },
    { key: 'risk',         label: t('tenantSettings.tabRisk', 'Risk tarmog\'i'), sub: t('tenantSettings.subRisk', 'Risk tarmog\'i'), icon: ShieldCheck },
  ];
  const current = tabs.find((tt) => tt.key === tab);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.businessSettings').toUpperCase()}`}
          title={current ? current.label : t('nav.businessSettings')}
          subtitle={current ? current.sub : t('tenantSettings.subtitle')}
          actions={<DesktopActionBar />}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={current ? current.label : t('nav.businessSettings')} />
      </div>

      {/* Menu list (no sub-page selected) — static, always rendered so the page
          is never blank even if the settings fetch is slow or fails. */}
      {!tab && (
        <section className="mx-auto w-full max-w-lg card overflow-hidden p-0">
          <ul className="divide-y divide-line">
            {tabs.map((tt) => (
              <li key={tt.key}>
                <button onClick={() => setTab(tt.key)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-ink/5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color:var(--c-accent-soft)] text-accent"><tt.icon size={17} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{tt.label}</span>
                    <span className="block truncate text-[12px] text-muted">{tt.sub}</span>
                  </span>
                  <ChevronRight size={16} className="text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sub-page with a back button */}
      {tab && (
        <div className="mx-auto w-full max-w-3xl">
          <button onClick={() => setTab(null)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink">
            <ArrowLeft size={16} /> {t('common.back', 'Orqaga')}
          </button>
          {q.isLoading && <div className="card p-12 text-center text-sm text-muted">{t('common.loading')}</div>}
          {q.data && (<>
          {tab === 'profile'      && <ProfileTab data={q.data} />}
          {tab === 'bot'          && <BotTab data={q.data} />}
          {tab === 'customerForm' && <CustomerFormTab data={q.data} />}
          {tab === 'productForm'  && <ProductFormTab data={q.data} />}
          {tab === 'calc'         && <CalcTab data={q.data} />}
          {tab === 'payments'     && <PaymentsTab data={q.data} />}
          {tab === 'reminders'    && <RemindersTab data={q.data} />}
          {tab === 'sms'          && <SmsTab data={q.data} />}
          {tab === 'contract'     && <ContractTab data={q.data} />}
          {tab === 'risk'         && <RiskTab data={q.data} />}
          </>)}
        </div>
      )}
    </>
  );
}

// ── RiskTab — cross-tenant risk network opt-in (Round 23) ─────────────

function RiskTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const patch = usePatchTenantSettings();
  const [optIn, setOptIn] = useState<boolean>(data.risk?.risk_network_opt_in ?? false);
  const [ok, setOk] = useState(false);

  const save = async () => {
    setOk(false);
    await patch.mutateAsync({ risk: { risk_network_opt_in: optIn } });
    setOk(true); setTimeout(() => setOk(false), 2500);
  };

  return (
    <SectionLayout
      title={t('tenantSettings.riskTitle', 'Risk tarmog\'i')}
      hint={t('tenantSettings.riskHint', 'Boshqa do\'konlar bilan birgalikda firibgar va kechikuvchi mijozlardan himoyalaning.')}
    >
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-4">
        <input type="checkbox" className="mt-0.5" checked={optIn}
               onChange={(e) => setOptIn(e.target.checked)} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">
            {t('tenantSettings.riskOptInLabel', 'Risk tarmog\'iga qo\'shilish')}
          </div>
          <div className="text-[12px] text-muted">
            {t('tenantSettings.riskOptInHint', 'Yoqilganda: 60+ kun kechikkan mijozlaringiz (14 kunlik apellatsiyadan keyin) tarmoqqa qo\'shiladi va siz boshqa do\'konlardagi belgilarni ko\'rasiz. O\'chirilganda hech narsa baham ko\'rilmaydi.')}
          </div>
        </div>
      </label>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <div className="rounded-xl bg-cream p-4">
          <div className="text-[11px] uppercase tracking-wider text-muted">
            {t('risk.privacy1Title', 'Maxfiylik')}
          </div>
          <div className="mt-1 text-[12px] text-ink-soft">
            {t('risk.privacy1', 'JSHSHIR hech qachon ochiq ko\'rinishda chiqmaydi — faqat shifrlangan hash.')}
          </div>
        </div>
        <div className="rounded-xl bg-cream p-4">
          <div className="text-[11px] uppercase tracking-wider text-muted">
            {t('risk.privacy2Title', 'Anonimlik')}
          </div>
          <div className="mt-1 text-[12px] text-ink-soft">
            {t('risk.privacy2', 'Siz faqat belgilar soni va darajasini ko\'rasiz — qaysi do\'kon ekanini emas.')}
          </div>
        </div>
        <div className="rounded-xl bg-cream p-4">
          <div className="text-[11px] uppercase tracking-wider text-muted">
            {t('risk.privacy3Title', 'Adolat')}
          </div>
          <div className="mt-1 text-[12px] text-ink-soft">
            {t('risk.privacy3', 'Qarzni to\'lagan mijozning belgisi avtomatik olib tashlanadi.')}
          </div>
        </div>
      </div>

      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />
    </SectionLayout>
  );
}

// ── SmsTab — Eskiz SMS fallback budget + usage + history (Round 25) ───

function SmsTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const patch = usePatchTenantSettings();
  const usage = useSmsUsage();
  const history = useSmsHistory(30);

  const [budget, setBudget] = useState<number>(data.sms?.sms_budget_uzs_per_month ?? 0);
  const [sender, setSender] = useState<string>(data.sms?.sms_sender_alpha ?? '');
  const [ok, setOk] = useState(false);

  const save = async () => {
    setOk(false);
    await patch.mutateAsync({
      sms: {
        sms_budget_uzs_per_month: budget,
        sms_sender_alpha: sender.trim() || null,
      },
    });
    setOk(true); setTimeout(() => setOk(false), 2500);
    usage.refetch();
  };

  const u = usage.data;
  const spent = u?.spent_this_month ?? 0;
  const budgetActive = u?.budget_uzs_per_month ?? budget;
  const usedPct = budgetActive > 0 ? Math.min(100, Math.round((spent / budgetActive) * 100)) : 0;

  return (
    <SectionLayout
      title={t('tenantSettings.smsTitle', 'SMS eslatma (zaxira kanal)')}
      hint={t('tenantSettings.smsHint', 'Telegram\'i yo\'q mijozlarga to\'lov eslatmalari SMS orqali yuboriladi. Oylik byudjet belgilang — limitdan oshmaydi.')}
    >
      {/* Provider state */}
      {u && !u.configured && (
        <div className="mb-5 rounded-xl border border-warn/30 bg-[color:var(--c-warn-soft,#fff7e6)] px-4 py-3 text-[12px] text-ink-soft">
          {t('tenantSettings.smsNotConfigured', 'SMS provayderi hali ulanmagan. Byudjet va sender saqlansa ham, integratsiya yoqilgunga qadar SMS yuborilmaydi.')}
        </div>
      )}

      {/* Usage gauge */}
      {u && (
        <div className="mb-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl bg-cream p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted">
              {t('tenantSettings.smsSpent', 'Shu oy sarflandi')}
            </div>
            <div className="mt-1 text-lg font-semibold">{money(spent)}</div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
              <div
                className={cn('h-full rounded-full', usedPct >= 90 ? 'bg-danger' : usedPct >= 70 ? 'bg-warn' : 'bg-accent')}
                style={{ width: `${usedPct}%` }}
              />
            </div>
            <div className="mt-1 text-[11px] text-muted">{usedPct}% · {money(u.remaining)} {t('tenantSettings.smsRemaining', 'qoldi')}</div>
          </div>
          <div className="rounded-xl bg-cream p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted">
              {t('tenantSettings.smsSent', 'Yuborilgan')}
            </div>
            <div className="mt-1 text-lg font-semibold">{u.sent_count}</div>
          </div>
          <div className="rounded-xl bg-cream p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted">
              {t('tenantSettings.smsFailed', 'Xatolik')}
            </div>
            <div className={cn('mt-1 text-lg font-semibold', u.failed_count > 0 && 'text-danger')}>{u.failed_count}</div>
          </div>
        </div>
      )}

      {/* Config */}
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label={t('tenantSettings.smsBudget', 'Oylik byudjet (so\'m)')}
          hint={t('tenantSettings.smsBudgetHint', '0 = SMS o\'chirilgan')}
        >
          <input type="number" min={0} step="1000" className={inputCls}
                 value={budget}
                 onChange={(e) => setBudget(Number(e.target.value || 0))}
                 placeholder="100000" />
        </Field>
        <Field
          label={t('tenantSettings.smsSender', 'Sender (alpha-name)')}
          hint={t('tenantSettings.smsSenderHint', 'Pro+ ro\'yxatdan o\'tgan nom. Bo\'sh = standart raqam.')}
        >
          <input className={inputCls} value={sender} maxLength={16}
                 onChange={(e) => setSender(e.target.value)}
                 placeholder="MUDDATO" />
        </Field>
      </div>

      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />

      {/* History */}
      <div className="mt-8">
        <div className="mb-3 text-[11px] uppercase tracking-wider text-muted">
          {t('tenantSettings.smsHistoryTitle', 'Oxirgi SMS\'lar')}
        </div>
        {history.isLoading && <div className="text-[12px] text-muted">{t('common.loading')}</div>}
        {history.data && history.data.length === 0 && (
          <div className="rounded-xl border border-dashed border-line bg-cream p-6 text-center text-sm text-muted">
            {t('tenantSettings.smsHistoryEmpty', 'Hali SMS yuborilmagan.')}
          </div>
        )}
        {history.data && history.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[12px]">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="py-2 pr-3 font-medium">{t('tenantSettings.smsColDate', 'Sana')}</th>
                  <th className="py-2 pr-3 font-medium">{t('tenantSettings.smsColPhone', 'Telefon')}</th>
                  <th className="py-2 pr-3 font-medium">{t('tenantSettings.smsColText', 'Matn')}</th>
                  <th className="py-2 pr-3 font-medium">{t('tenantSettings.smsColParts', 'Qism')}</th>
                  <th className="py-2 pr-3 font-medium">{t('tenantSettings.smsColCost', 'Narx')}</th>
                  <th className="py-2 font-medium">{t('tenantSettings.smsColStatus', 'Holat')}</th>
                </tr>
              </thead>
              <tbody>
                {history.data.map((m) => (
                  <tr key={m.id} className="border-b border-line/50 last:border-0">
                    <td className="py-2 pr-3 font-mono text-ink-soft">{shortDate(m.created_at)}</td>
                    <td className="py-2 pr-3 font-mono">{m.phone}</td>
                    <td className="py-2 pr-3 max-w-[260px] truncate" title={m.error ?? m.text}>{m.text}</td>
                    <td className="py-2 pr-3">{m.parts}</td>
                    <td className="py-2 pr-3">{money(m.cost_uzs)}</td>
                    <td className="py-2">
                      <span className={cn(
                        'rounded-pill px-2 py-0.5 text-[11px]',
                        m.status === 'sent' ? 'bg-[color:var(--c-success-soft,#e6f4ec)] text-success'
                          : m.status === 'failed' ? 'bg-[color:var(--c-danger-soft)] text-danger'
                          : 'bg-cream text-muted',
                      )}>
                        {t(`tenantSettings.smsStatus_${m.status}`, m.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SectionLayout>
  );
}

// ── ContractTab — Pro+ contract HTML editor + preview ─────────────────

function ContractTab({ data }: { data: TenantSettingsBundle }) {
  // The plan code isn't reliably surfaced on TenantSettingsBundle, so we
  // gate access by relying on the server's 402 response instead of
  // pre-blocking the UI based on a (possibly stale) client-side flag.
  void data;

  const [html, setHtml] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Preview PDF: keep a stable blob URL for the iframe; refresh on demand.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      const r = await api.put<{ ok: boolean; length: number }>(
        '/tenant/settings/contract-template',
        { html },
      );
      setMsg({ ok: true, text: `Saqlandi (${r.data.length} ta belgi)` });
    } catch (err) {
      const e = err as { response?: { status?: number; data?: { detail?: string } }; message?: string };
      const detail = e.response?.data?.detail ?? e.message ?? 'failed';
      if (e.response?.status === 402) {
        setMsg({ ok: false, text: 'Bu funksiya faqat Pro+ tarifda mavjud' });
      } else {
        setMsg({ ok: false, text: `Xato: ${detail}` });
      }
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setSaving(true); setMsg(null);
    try {
      await api.delete('/tenant/settings/contract-template');
      setHtml('');
      setMsg({ ok: true, text: 'Default shablonga qaytarildi' });
    } catch (err) {
      const e = err as { message?: string };
      setMsg({ ok: false, text: e.message ?? 'failed' });
    } finally {
      setSaving(false);
    }
  };

  const previewPdf = async () => {
    setPreviewing(true);
    try {
      const r = await api.get('/tenant/settings/contract-template/preview.pdf', {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data as Blob);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(url);
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setMsg({ ok: false, text: e.response?.data?.detail ?? e.message ?? 'failed' });
    } finally {
      setPreviewing(false);
    }
  };

  return (
    <SectionLayout
      title="Shartnoma shabloni"
      hint="Tayyor, professional shartnoma shabloni ishlatiladi — HTML yozish shart emas. (Pro+ tarifda o'z shablonni ham yuklash mumkin.)"
    >
      <div className="grid gap-4">
        {/* Ready, professional default template — no HTML required. */}
        <div className="rounded-xl border border-line bg-cream p-4">
          <div className="text-sm font-semibold">Tayyor shablon</div>
          <p className="mt-0.5 text-[12px] text-muted">Har bir shartnoma uchun professional PDF avtomatik tayyorlanadi — do'kon nomi, mijoz va to'lov jadvali bilan. HTML yozish shart emas.</p>
          <div className="mt-3">
            <Button variant="primary" size="md" onClick={previewPdf} disabled={previewing}>
              {previewing ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
              PDF ko'rish
            </Button>
          </div>
        </div>
        {previewUrl && (
          <iframe src={previewUrl} className="h-[560px] w-full rounded-xl border border-line" title="Shartnoma preview" />
        )}

        {/* Advanced (Pro+): bring-your-own HTML template. */}
        <details className="rounded-xl border border-line">
          <summary className="cursor-pointer select-none px-4 py-3 text-[13px] font-medium text-ink-soft">Ilg'or: o'z HTML shablonim (Pro+)</summary>
          <div className="grid gap-3 border-t border-line p-4">
        <div className="rounded-xl border border-warn/30 bg-[color:var(--c-warn-soft,#fff7e6)] px-3 py-2 text-[12px]">
          <b>Placeholder'lar:</b>{' '}
          <code className="font-mono">{'{{ tenant.name }}'}</code>,{' '}
          <code className="font-mono">{'{{ customer.full_name }}'}</code>,{' '}
          <code className="font-mono">{'{{ installment.contract_number }}'}</code>,{' '}
          <code className="font-mono">{'{{ totals.monthly }}'}</code>,{' '}
          <code className="font-mono">{'{% for it in items %}'}</code>,{' '}
          <code className="font-mono">{'{% for row in schedule %}'}</code>…
          <br />
          Taqiqlangan: <code>config</code>, <code>request</code>,{' '}
          <code>include</code>, <code>extends</code>, <code>__*__</code>.
        </div>

        <Field label="Shablon HTML">
          <textarea
            className={inputCls + ' min-h-[320px] resize-y py-2 font-mono text-[11px]'}
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            placeholder="<!doctype html><html><body><h1>{{ tenant.name }}</h1>…</body></html>"
          />
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="md" onClick={save} disabled={saving || !html.trim()}>
            {saving && <Loader2 size={14} className="animate-spin" />}
            Saqlash
          </Button>
          <Button variant="outline" size="md" onClick={previewPdf} disabled={previewing}>
            {previewing ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
            PDF preview
          </Button>
          <Button variant="ghost" size="md" onClick={reset} disabled={saving}>
            Defaultga qaytarish
          </Button>
          {msg && (
            <span className={cn('text-[12px]', msg.ok ? 'text-success' : 'text-danger')}>
              {msg.text}
            </span>
          )}
        </div>

          </div>
        </details>
      </div>
    </SectionLayout>
  );
}

// ── BotTab ────────────────────────────────────────────────────────────

function BotTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const activate   = useActivateTenantBot();
  const deactivate = useDeactivateTenantBot();
  const [token, setToken] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const isActivated = !!data.bot?.bot_activated_at;
  const mode = data.bot?.bot_mode ?? 'shared';

  const activateClick = async () => {
    setErr(null); setOk(null);
    if (!token || token.split(':').length !== 2) {
      setErr(t('tenantSettings.bot_invalidToken'));
      return;
    }
    try {
      const r = await activate.mutateAsync({ bot_token: token });
      setOk(`@${r.bot_username} ${t('tenantSettings.bot_activated')}`);
      setToken('');
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  const deactivateClick = async () => {
    if (!(await confirmDialog({ message: t('tenantSettings.bot_deactivateConfirm'), danger: true }))) return;
    try { await deactivate.mutateAsync(); setOk(t('tenantSettings.bot_deactivated')); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <SectionLayout title={t('tenantSettings.botTitle')} hint={t('tenantSettings.botHint')}>
      {/* Current state banner */}
      <div className={cn(
        'mb-6 flex items-center gap-3 rounded-xl border p-4 text-sm',
        mode === 'tenant' && isActivated
          ? 'border-success/30 bg-[color:var(--c-success-soft,#e6f4ec)]'
          : 'border-line bg-cream',
      )}>
        <Bot size={20} className={mode === 'tenant' && isActivated ? 'text-success' : 'text-muted'} />
        <div className="min-w-0 flex-1">
          {mode === 'tenant' && isActivated ? (
            <>
              <div className="font-medium">@{data.bot?.bot_username}</div>
              <div className="text-[12px] text-muted">{t('tenantSettings.bot_modeTenantActive')}</div>
            </>
          ) : (
            <>
              <div className="font-medium">@MuddatoBot</div>
              <div className="text-[12px] text-muted">{t('tenantSettings.bot_modeShared')}</div>
            </>
          )}
        </div>
        {mode === 'tenant' && isActivated && (
          <Button variant="outline" size="sm" onClick={deactivateClick} disabled={deactivate.isPending}>
            {t('tenantSettings.bot_deactivate')}
          </Button>
        )}
      </div>

      {/* 3-step wizard for activating own bot */}
      <div className="space-y-5">
        <WizardStep n={1} title={t('tenantSettings.bot_step1Title')} body={t('tenantSettings.bot_step1Body')}>
          <a href="https://t.me/BotFather" target="_blank" rel="noreferrer"
             className="mt-2 inline-flex h-9 items-center gap-2 rounded-pill bg-[#27A6E5] px-4 text-[13px] font-medium text-white hover:brightness-110">
            <ExternalLink size={14} /> @BotFather
          </a>
        </WizardStep>

        <WizardStep n={2} title={t('tenantSettings.bot_step2Title')} body={t('tenantSettings.bot_step2Body')}>
          <div className="mt-2 rounded-xl bg-ink p-3 font-mono text-[12px] text-white">/newbot</div>
        </WizardStep>

        <WizardStep n={3} title={t('tenantSettings.bot_step3Title')} body={t('tenantSettings.bot_step3Body')}>
          <div className="mt-3 flex gap-2">
            <input
              type="password"
              className={inputCls + ' font-mono'}
              placeholder="123456789:AAEhBOweik6ad6PsXxa0F39mLn..."
              value={token}
              onChange={(e) => setToken(e.target.value.trim())}
            />
            <Button variant="primary" size="md" onClick={activateClick}
                    disabled={activate.isPending || !token}>
              {activate.isPending && <Loader2 size={14} className="animate-spin" />}
              {t('tenantSettings.bot_activate')}
            </Button>
          </div>
        </WizardStep>
      </div>

      {ok && (
        <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-success/30 bg-[color:var(--c-success-soft,#e6f4ec)] px-4 py-3 text-sm text-success">
          <CheckCircle2 size={16} /> {ok}
        </div>
      )}
      {err && (
        <div className="mt-5 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
          {err}
        </div>
      )}
    </SectionLayout>
  );
}

function WizardStep({ n, title, body, children }: {
  n: number; title: string; body: string; children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-4 rounded-xl border border-line bg-cream p-4">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-white text-[13px] font-semibold">
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{title}</div>
        <p className="mt-1 text-[12px] text-ink-soft">{body}</p>
        {children}
      </div>
    </div>
  );
}

// ── CustomerFormTab ───────────────────────────────────────────────────

function CustomerFormTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const patch = usePatchTenantSettings();
  const [fields, setFields]       = useState<CustomFieldDef[]>(data.customer_form?.fields ?? []);
  const [autoApprove, setAutoApprove] = useState<boolean>(data.customer_form?.auto_approve ?? false);
  const [ok, setOk] = useState(false);

  const save = async () => {
    setOk(false);
    await patch.mutateAsync({ customer_form: { fields, auto_approve: autoApprove } });
    setOk(true); setTimeout(() => setOk(false), 2500);
  };

  const addField = () => {
    const idx = fields.length + 1;
    setFields([...fields, {
      key: `custom_${idx}`,
      label: t('tenantSettings.cf_defaultLabel', { n: idx }),
      type: 'text',
      required: false,
      order: idx,
    }]);
  };

  const update = (i: number, patch: Partial<CustomFieldDef>) =>
    setFields(fields.map((f, idx) => idx === i ? { ...f, ...patch } : f));

  const remove = (i: number) => setFields(fields.filter((_, idx) => idx !== i));

  return (
    <SectionLayout title={t('tenantSettings.cfTitle')} hint={t('tenantSettings.cfHint')}>
      {/* Built-in fields (always-on, can't be removed) */}
      <div className="mb-5 rounded-xl bg-cream p-4">
        <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">
          {t('tenantSettings.cf_builtinTitle')}
        </div>
        <div className="flex flex-wrap gap-1.5 text-[12px]">
          {['fullName', 'phone', 'passport', 'jshshir', 'birthdate', 'address'].map((k) => (
            <span key={k} className="rounded-pill border border-line bg-white px-3 py-1">
              {t(`join.${k === 'passport' ? 'passSeries' : k}`)}
            </span>
          ))}
        </div>
      </div>

      {/* Auto-approve toggle */}
      <label className="mb-5 flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-4">
        <input type="checkbox" className="mt-0.5" checked={autoApprove}
               onChange={(e) => setAutoApprove(e.target.checked)} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{t('tenantSettings.cf_autoApproveLabel')}</div>
          <div className="text-[12px] text-muted">{t('tenantSettings.cf_autoApproveHint')}</div>
        </div>
      </label>

      {/* Custom fields list */}
      <div className="flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-wider text-muted">{t('tenantSettings.cf_customTitle')}</div>
        <Button variant="outline" size="sm" onClick={addField}>
          <Plus size={14} /> {t('tenantSettings.cf_addField')}
        </Button>
      </div>

      {fields.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-line bg-cream p-6 text-center text-sm text-muted">
          {t('tenantSettings.cf_noCustom')}
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {fields.map((f, i) => (
            <li key={i} className="rounded-xl border border-line bg-cream p-3">
              <div className="grid gap-2 md:grid-cols-[1.5fr_120px_1fr_auto] md:items-end">
                <Field label={t('tenantSettings.cf_label')}>
                  <input className={inputCls} value={f.label}
                         onChange={(e) => update(i, { label: e.target.value })} />
                </Field>
                <Field label={t('tenantSettings.cf_type')}>
                  <Select
                    value={f.type}
                    onChange={(v) => update(i, { type: v as CustomFieldDef['type'] })}
                    options={[
                      { value: 'text', label: 'Matn' },
                      { value: 'number', label: 'Raqam' },
                      { value: 'phone', label: 'Telefon' },
                      { value: 'date', label: 'Sana' },
                      { value: 'file', label: 'Fayl' },
                      { value: 'select', label: 'Tanlov' },
                    ]}
                  />
                </Field>
                {f.type === 'select' ? (
                  <Field label={t('tenantSettings.cf_options')} hint="vergul bilan">
                    <input className={inputCls}
                           value={(f.options ?? []).join(', ')}
                           onChange={(e) => update(i, {
                             options: e.target.value.split(/,\s*/).filter(Boolean),
                           })} />
                  </Field>
                ) : (
                  <Field label={t('tenantSettings.cf_key')} hint="snake_case">
                    <input className={inputCls + ' font-mono'} value={f.key}
                           onChange={(e) => update(i, { key: e.target.value.replace(/\s+/g, '_') })} />
                  </Field>
                )}
                <button type="button" onClick={() => remove(i)}
                        className="grid h-11 w-11 place-items-center rounded-xl border border-line text-danger hover:bg-[color:var(--c-danger-soft)]">
                  <Trash2 size={14} />
                </button>
              </div>
              <label className="mt-2 inline-flex items-center gap-2 text-[12px]">
                <input type="checkbox" checked={f.required}
                       onChange={(e) => update(i, { required: e.target.checked })} />
                {t('tenantSettings.cf_required')}
              </label>
            </li>
          ))}
        </ul>
      )}

      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />
    </SectionLayout>
  );
}

// ── ProductFormTab ────────────────────────────────────────────────────
// Named, typed catalog attributes (brand, model, storage, colour, IMEI 1/2…)
// with per-field rules. Stored on TenantSettings.product_form_fields and
// rendered as inputs in the product create/edit modal.

function ProductFormTab({ data }: { data: TenantSettingsBundle }) {
  const { t } = useTranslation();
  const patch = usePatchTenantSettings();
  const [fields, setFields] = useState<CustomFieldDef[]>(data.product_form?.fields ?? []);
  const [ok, setOk]   = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setOk(false); setErr(null);
    // Drop fields with an empty key/label so we never persist junk rows.
    const clean = fields
      .filter((f) => f.key.trim() && f.label.trim())
      .map((f, i) => ({ ...f, order: i }));
    try {
      await patch.mutateAsync({ product_form: { fields: clean } });
      setFields(clean);
      setOk(true); setTimeout(() => setOk(false), 2500);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      const detail = e.response?.data?.detail ?? e.message ?? 'failed';
      // 402 plan_custom_fields_limit:<cap>
      if (detail.startsWith('plan_custom_fields_limit:')) {
        const cap = detail.split(':')[1];
        setErr(t('tenantSettings.pf_planLimit', { cap, defaultValue: `Tarifingiz {{cap}} ta maydonga ruxsat beradi. Ko'proq uchun tarifni yangilang.` }));
      } else {
        setErr(detail);
      }
    }
  };

  const addField = () => {
    const idx = fields.length + 1;
    setFields([...fields, {
      key: `attr_${idx}`,
      label: t('tenantSettings.pf_defaultLabel', { n: idx, defaultValue: `Maydon ${idx}` }),
      type: 'text',
      required: false,
      order: idx,
    }]);
  };

  const update = (i: number, p: Partial<CustomFieldDef>) =>
    setFields(fields.map((f, idx) => idx === i ? { ...f, ...p } : f));

  const remove = (i: number) => setFields(fields.filter((_, idx) => idx !== i));

  return (
    <SectionLayout
      title={t('tenantSettings.pfTitle', 'Katalog maydonlari')}
      hint={t('tenantSettings.pfHint', 'Mahsulot kartochkasidagi maydonlar — brend, model, xotira, rang, IMEI. Har bir maydonni majburiy yoki ixtiyoriy qilib belgilang.')}
    >
      <div className="flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-wider text-muted">
          {t('tenantSettings.pf_customTitle', 'Maydonlar')}
        </div>
        <Button variant="outline" size="sm" onClick={addField}>
          <Plus size={14} /> {t('tenantSettings.pf_addField', 'Maydon qo\'shish')}
        </Button>
      </div>

      {fields.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-line bg-cream p-6 text-center text-sm text-muted">
          {t('tenantSettings.pf_noFields', 'Hali maydon yo\'q. Standart maydonlardan boshlang yoki o\'zingiznikini qo\'shing.')}
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {fields.map((f, i) => (
            <li key={i} className="rounded-xl border border-line bg-cream p-3">
              <div className="grid gap-2 md:grid-cols-[1.5fr_120px_1fr_auto] md:items-end">
                <Field label={t('tenantSettings.cf_label')}>
                  <input className={inputCls} value={f.label}
                         onChange={(e) => update(i, { label: e.target.value })} />
                </Field>
                <Field label={t('tenantSettings.cf_type')}>
                  <Select
                    value={f.type}
                    onChange={(v) => update(i, { type: v as CustomFieldDef['type'] })}
                    options={[
                      { value: 'text', label: 'Matn' },
                      { value: 'number', label: 'Raqam' },
                      { value: 'imei', label: 'IMEI' },
                      { value: 'date', label: 'Sana' },
                      { value: 'select', label: 'Tanlov' },
                    ]}
                  />
                </Field>
                {f.type === 'select' ? (
                  <Field label={t('tenantSettings.cf_options')} hint="vergul bilan">
                    <input className={inputCls}
                           value={(f.options ?? []).join(', ')}
                           onChange={(e) => update(i, {
                             options: e.target.value.split(/,\s*/).filter(Boolean),
                           })} />
                  </Field>
                ) : (
                  <Field label={t('tenantSettings.cf_key')} hint="snake_case">
                    <input className={inputCls + ' font-mono'} value={f.key}
                           onChange={(e) => update(i, { key: e.target.value.replace(/\s+/g, '_') })} />
                  </Field>
                )}
                <button type="button" onClick={() => remove(i)}
                        className="grid h-11 w-11 place-items-center rounded-xl border border-line text-danger hover:bg-[color:var(--c-danger-soft)]">
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-[12px]">
                  <input type="checkbox" checked={f.required}
                         onChange={(e) => update(i, { required: e.target.checked })} />
                  {t('tenantSettings.cf_required')}
                </label>
                {f.type === 'imei' && (
                  <span className="text-[11px] text-muted">
                    {t('tenantSettings.pf_imeiHint', 'Faqat raqam, maksimal 14 ta belgi')}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {err && (
        <div className="mt-3 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
          {err}
        </div>
      )}

      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />
    </SectionLayout>
  );
}

// ── ProfileTab ────────────────────────────────────────────────────────

function ProfileTab({ data }: { data: TenantSettingsBundle }) {
  const { t, i18n } = useTranslation();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const patch = usePatchTenantSettings();
  const options = useOnboardingOptions();
  const [f, setF] = useState(data.profile);
  const [ok, setOk] = useState(false);

  const bizTypeOptions = [
    ...(options.data?.business_types ?? []).map((bt) => ({
      value: bt.slug, label: `${bt.emoji ?? '📦'} ${lng === 'ru' ? bt.name_ru : bt.name_uz}`,
    })),
    { value: 'general', label: `📦 ${t('welcome.wiz.typeGeneral', 'Umumiy (hammasi)')}` },
    { value: 'other', label: `✍️ ${t('welcome.wiz.typeOther', 'Boshqa')}` },
  ];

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
          <PhoneInput value={f.contact_phone ?? ''} onChange={(v) => setF({ ...f, contact_phone: v })} />
        </Field>
        <Field label={t('tenantSettings.fldContactEmail')}>
          <EmailInput value={f.contact_email ?? ''} onChange={(v) => setF({ ...f, contact_email: v })} placeholder="info@gmail.com" />
        </Field>
        <Field label={t('tenantSettings.fldContactTelegram')} hint="@username">
          <TelegramInput value={f.contact_telegram ?? ''} onChange={(v) => setF({ ...f, contact_telegram: v })} placeholder="manager" />
        </Field>
        <Field label={t('tenantSettings.fldCurrency')}>
          <Select
            value={f.currency}
            onChange={(v) => setF({ ...f, currency: v })}
            options={[
              { value: 'UZS', label: "UZS — O'zbekiston so'm" },
              { value: 'USD', label: 'USD — US Dollar' },
            ]}
          />
        </Field>
        <Field label={t('tenantSettings.fldBusinessType', 'Biznes turi')} hint={t('tenantSettings.fldBusinessTypeHint', 'Katalog shu turga moslab ko‘rsatiladi')}>
          <Select
            value={f.business_type ?? ''}
            onChange={(v) => setF({ ...f, business_type: v })}
            placeholder="—"
            options={bizTypeOptions}
          />
        </Field>
        {f.business_type === 'other' && (
          <Field label={t('welcome.wiz.typeOther', 'Boshqa')}>
            <input className={inputCls} value={f.business_type_other ?? ''} maxLength={120}
                   onChange={(e) => setF({ ...f, business_type_other: e.target.value })}
                   placeholder={t('welcome.wiz.typeOtherPh', 'Soha nomini yozing')} />
          </Field>
        )}
        <Field label={t('tenantSettings.fldBizHoursStart')}>
          <TimePicker value={f.business_hours.start ?? '09:00'} onChange={(v) => setF({ ...f, business_hours: { ...f.business_hours, start: v } })} />
        </Field>
        <Field label={t('tenantSettings.fldBizHoursEnd')}>
          <TimePicker value={f.business_hours.end ?? '21:00'} onChange={(v) => setF({ ...f, business_hours: { ...f.business_hours, end: v } })} />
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

        <Field
          label={t('tenantSettings.fldEarlyPayoffPct', 'Erta yopish chegirmasi (%)')}
          hint={t('tenantSettings.fldEarlyPayoffPctHint',
                  'Mijoz qoldiqni hozir to\'lashga rozi bo\'lsa, qarz qoldig\'idan necha %, chegirma berasiz. 0 = chegirma yo\'q.')}
        >
          <input type="number" min={0} max={50} step="0.5" className={inputCls}
                 value={f.early_payoff_discount_pct ?? 0}
                 onChange={(e) => setF({ ...f, early_payoff_discount_pct: Number(e.target.value || 0) })} />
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
        <>
          <div className="mt-4">
            <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">
              {t('tenantSettings.payoutCards', 'Qabul qiluvchi kartalar')}
            </div>
            <CardManager
              cards={f.payment_methods.cards ?? []}
              onChange={(cards) => setF({ ...f, payment_methods: { ...f.payment_methods, cards } })}
            />
          </div>
          <Field label={t('tenantSettings.cardInstructions')} hint={t('tenantSettings.cardInstructionsHint')}>
            <textarea className={inputCls + ' mt-2 min-h-[90px] resize-y py-2'}
                      value={f.card_payment_instructions ?? ''}
                      onChange={(e) => setF({ ...f, card_payment_instructions: e.target.value })}
                      placeholder="Qo‘shimcha izoh (ixtiyoriy)" />
          </Field>
        </>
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
          <Select
            value={f.reminder_target}
            onChange={(v) => setF({ ...f, reminder_target: v as 'owner' | 'channel' | 'both' })}
            options={[
              { value: 'owner', label: t('tenantSettings.tgt_owner') },
              { value: 'channel', label: t('tenantSettings.tgt_channel') },
              { value: 'both', label: t('tenantSettings.tgt_both') },
            ]}
          />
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
        <PlaceholderHint />
        <TplField tplKey="before_due"          label={t('tenantSettings.tpl_before_due')}  value={tpl('before_due')}          override={f.reminder_templates['before_due']}          onChange={(v) => setTpl('before_due', v)} />
        <TplField tplKey="due_today"           label={t('tenantSettings.tpl_due_today')}   value={tpl('due_today')}           override={f.reminder_templates['due_today']}           onChange={(v) => setTpl('due_today', v)} />
        <TplField tplKey="overdue"             label={t('tenantSettings.tpl_overdue')}     value={tpl('overdue')}             override={f.reminder_templates['overdue']}             onChange={(v) => setTpl('overdue', v)} />
        <TplField tplKey="owner_overdue_alert" label={t('tenantSettings.tpl_owner_alert')} value={tpl('owner_overdue_alert')} override={f.reminder_templates['owner_overdue_alert']} onChange={(v) => setTpl('owner_overdue_alert', v)} />
      </div>

      <HolidaysList />

      <SaveBar onSave={save} pending={patch.isPending} ok={ok} />
    </SectionLayout>
  );
}

function PlaceholderHint() {
  return (
    <div className="rounded-xl border border-line bg-cream/60 px-3 py-2 text-[11px] text-ink-soft">
      <div className="font-medium text-ink">Placeholder'lar:</div>
      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono">
        <span>{'{customer_name}'}</span>
        <span>{'{amount}'}</span>
        <span>{'{due_date}'}</span>
        <span>{'{contract_number}'}</span>
        <span>{'{remaining}'}</span>
        <span>{'{days_overdue}'}</span>
      </div>
    </div>
  );
}

function TplField({
  tplKey, label, value, override, onChange,
}: {
  tplKey: 'before_due' | 'due_today' | 'overdue' | 'owner_overdue_alert';
  label: string; value: string; override: string | undefined;
  onChange: (v: string) => void;
}) {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const onTest = async () => {
    setSending(true);
    setResult(null);
    try {
      const { data } = await api.post<{ sent: boolean; rendered: string }>(
        '/tenant/settings/reminders/test',
        { template_key: tplKey, template_override: override },
      );
      setResult({
        ok: data.sent,
        msg: data.sent ? 'Telegram\'ga yuborildi' : 'Yuborilmadi (Telegram ID yo\'q yoki xato)',
      });
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setResult({ ok: false, msg: e.response?.data?.detail ?? e.message ?? 'failed' });
    } finally {
      setSending(false);
      if (result?.ok !== false) setTimeout(() => setResult(null), 4000);
    }
  };

  return (
    <Field label={label}>
      <textarea className={inputCls + ' min-h-[60px] resize-y py-2 font-mono text-[12px]'}
                value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="mt-1.5 flex items-center justify-between">
        <button
          type="button"
          onClick={onTest}
          disabled={sending}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-accent hover:underline disabled:opacity-50"
        >
          {sending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
          Telegram'ga test yuborish
        </button>
        {result && (
          <span className={cn(
            'text-[11px]',
            result.ok ? 'text-success' : 'text-danger',
          )}>{result.msg}</span>
        )}
      </div>
    </Field>
  );
}

function HolidaysList() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(new Date().getFullYear());
  const q = useQuery({
    queryKey: ['holidays', year],
    queryFn: async () =>
      (await api.get<Array<{ date: string; name_uz: string; name_ru: string; kind: string }>>(
        `/tenant/settings/holidays?year=${year}`,
      )).data,
    enabled: open,
  });

  return (
    <div className="mt-6 rounded-xl border border-line p-4">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="inline-flex items-center gap-2 text-sm font-medium">
          <CalendarDays size={14} className="text-accent" />
          {t('tenantSettings.holidaysTitle', 'Bayram kunlari (eslatma yuborilmaydi)')}
        </span>
        <span className="text-[11px] text-muted">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="mt-3">
          <div className="mb-2 flex items-center gap-2 text-[12px]">
            <button onClick={() => setYear(year - 1)} className="rounded-pill border border-line px-2 py-0.5 hover:bg-cream">←</button>
            <span className="font-mono">{year}</span>
            <button onClick={() => setYear(year + 1)} className="rounded-pill border border-line px-2 py-0.5 hover:bg-cream">→</button>
          </div>
          {q.isLoading && <div className="text-[12px] text-muted">Yuklanmoqda…</div>}
          {q.data && (
            <ul className="space-y-1 text-[12px]">
              {q.data.length === 0 && (
                <li className="text-muted">Bu yil uchun bayramlar yo'q.</li>
              )}
              {q.data.map((h) => (
                <li key={h.date} className="flex items-center justify-between border-b border-line/50 py-1 last:border-0">
                  <span className="font-mono text-ink-soft">{h.date}</span>
                  <span>{h.name_uz}</span>
                  <span className="text-[10px] uppercase tracking-wider text-muted">{h.kind}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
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
