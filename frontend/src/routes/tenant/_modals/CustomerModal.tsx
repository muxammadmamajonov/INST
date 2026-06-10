import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Send } from 'lucide-react';
import { shareViaTelegram } from '@/lib/telegram';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Switch } from '@/components/ui/Switch';
import { Button } from '@/components/ui/Button';
import { PhoneInput, PassportInput, MoneyInput, joinPassport } from '@/components/ui/FormFields';
import { DatePicker } from '@/components/ui/DatePicker';
import { localToday } from '@/lib/format';
import { phoneOrEmpty } from '@/lib/phone';
import { RiskBadge } from '@/components/RiskBadge';
import { api } from '@/lib/api';
import {
  useCreateCustomer, useUpdateCustomer, type CustomerWrite, type CustomerInvite,
} from '@/lib/mutations';
import {
  useCustomerChannels, type CustomerRow, type ChannelType, type CustomerChannel,
} from '@/lib/queries';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';
import { toast } from '@/lib/feedback';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Pass an existing customer to switch into "edit" mode. */
  existing?: CustomerRow | null;
}

const EMPTY: CustomerWrite = {
  full_name: '',
  phone: '',
  secondary_phone: '',
  passport_series: '',
  passport_number: '',
  jshshir: '',
  birthdate: '',
  address: '',
  notes: '',
  employment_place: '',
  monthly_income: null,
};

/** Create or edit a customer — passport split fields + JSHSHIR (14-digit). */
export function CustomerModal({ open, onClose, existing }: Props) {
  const { t } = useTranslation();
  const create = useCreateCustomer();
  const update = useUpdateCustomer();
  const [form, setForm] = useState<CustomerWrite>(EMPTY);
  const [err, setErr] = useState<string | null>(null);
  // One-time join link surfaced after a successful CREATE (not edit).
  const [invite, setInvite] = useState<CustomerInvite | null>(null);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setForm({
        full_name:       existing.full_name,
        phone:           existing.phone,
        secondary_phone: existing.secondary_phone ?? '',
        passport_series: existing.passport_series ?? '',
        passport_number: existing.passport_number ?? '',
        jshshir:         existing.jshshir ?? '',
        birthdate:       existing.birthdate ?? '',
        address:         existing.address ?? '',
        notes:           existing.notes ?? '',
        telegram_id:     existing.telegram_id ?? null,
        employment_place: existing.employment_place ?? '',
        monthly_income:  existing.monthly_income ?? null,
      });
    } else {
      setForm(EMPTY);
    }
    setErr(null);
    setInvite(null);
  }, [open, existing]);

  const setF = <K extends keyof CustomerWrite>(k: K, v: CustomerWrite[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    // Normalize phones: a prefix-only "+998 " counts as empty.
    const normalized: CustomerWrite = {
      ...form,
      phone: phoneOrEmpty(form.phone),
      secondary_phone: phoneOrEmpty(form.secondary_phone ?? ''),
    };
    // strip empties so backend Pydantic doesn't reject ""
    const payload: CustomerWrite = Object.fromEntries(
      Object.entries(normalized).filter(([_, v]) => v !== '' && v !== null && v !== undefined),
    ) as CustomerWrite;
    try {
      if (existing) {
        await update.mutateAsync({ id: existing.id, body: payload });
        // (#533) Explicit success feedback — the modal closing alone doesn't
        // confirm the save (an Esc/cancel close looks identical).
        toast.success(t('customers.toastUpdated', 'Mijoz yangilandi'));
        onClose();
      } else {
        const created = await create.mutateAsync(payload);
        toast.success(t('customers.toastCreated', 'Mijoz yaratildi'));
        // Keep the modal open showing the one-time join link until the user closes it.
        if (created?.invite) setInvite(created.invite);
        else onClose();
      }
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      setErr(e.response?.data?.detail ?? e.message ?? 'failed');
    }
  };

  const busy = create.isPending || update.isPending;

  // (#532) Unsaved-changes guard — prompt before discarding edited fields on
  // Esc/backdrop/Cancel. After a successful create the invite link is shown and
  // the work is already saved, so that close bypasses the guard.
  const requestClose = useUnsavedGuard(open, JSON.stringify(form), onClose);
  const guardedClose = invite ? onClose : requestClose;

  return (
    <Modal
      open={open}
      onClose={guardedClose}
      title={existing ? t('customers.edit') : t('customers.create')}
      subtitle={existing ? existing.full_name : t('customers.modalSub')}
      size="lg"
      footer={
        invite ? (
          <Button variant="primary" size="md" onClick={onClose}>
            {t('common.close', { defaultValue: 'Yopish' })}
          </Button>
        ) : (
          <>
            <Button variant="outline" size="md" onClick={requestClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" size="md" type="submit" form="customer-form" loading={busy}>
              {t('common.save')}
            </Button>
          </>
        )
      }
    >
      <form id="customer-form" onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
        {invite && (
          <div className="md:col-span-2">
            <InviteLinkPanel url={invite.url} />
          </div>
        )}
        <div className="md:col-span-2">
          <Field label={t('customers.fullName')} required>
            <input className={inputCls} value={form.full_name} required
                   onChange={(e) => setF('full_name', e.target.value)} />
          </Field>
        </div>

        <Field label={t('customers.phone')} required>
          <PhoneInput value={form.phone} onChange={(v) => setF('phone', v)} />
        </Field>
        <Field label={t('customers.secondaryPhone')}>
          <PhoneInput value={form.secondary_phone ?? ''} onChange={(v) => setF('secondary_phone', v)} />
        </Field>

        <Field label={t('customers.passport', 'Pasport')} hint="AA1234567">
          <PassportInput
            value={joinPassport(form.passport_series, form.passport_number)}
            onChange={(v) => setForm((f) => ({ ...f, passport_series: v.slice(0, 2), passport_number: v.slice(2) }))}
          />
        </Field>

        <Field label={t('customers.jshshir')} hint="14 digit">
          <input className={inputCls} maxLength={14} value={form.jshshir ?? ''}
                 placeholder="12345678901234" inputMode="numeric"
                 onChange={(e) => setF('jshshir', e.target.value.replace(/\D/g, '').slice(0, 14))} />
          {existing && (form.jshshir ?? '').length === 14 && (
            <div className="mt-2">
              <RiskBadge customerId={existing.id} />
            </div>
          )}
        </Field>
        <Field label={t('customers.birthdate')}>
          <DatePicker value={form.birthdate ?? ''} max={localToday()}
                      onChange={(iso) => setF('birthdate', iso)} />
        </Field>

        <Field label={t('customers.employmentPlace', 'Ish joyi')}>
          <input className={inputCls} value={form.employment_place ?? ''}
                 placeholder={t('customers.employmentPlaceHint', 'Tashkilot nomi') ?? ''}
                 onChange={(e) => setF('employment_place', e.target.value)} />
        </Field>
        <Field label={t('customers.monthlyIncome', 'Oylik daromad (so\'m)')}>
          <MoneyInput value={form.monthly_income ?? 0}
                      onChange={(n) => setF('monthly_income', n === 0 ? null : n)} />
        </Field>

        <div className="md:col-span-2">
          <Field label={t('customers.address')}>
            <input className={inputCls} value={form.address ?? ''}
                   onChange={(e) => setF('address', e.target.value)} />
          </Field>
        </div>

        <div className="md:col-span-2">
          <Field label={t('customers.notes')}>
            <textarea
              className={inputCls + ' min-h-[80px] resize-y py-2'}
              value={form.notes ?? ''}
              onChange={(e) => setF('notes', e.target.value)}
            />
          </Field>
        </div>

        {existing && (
          <div className="md:col-span-2">
            <ChannelPrefs customerId={existing.id} />
          </div>
        )}

        {err && (
          <div className="md:col-span-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {err}
          </div>
        )}
      </form>
    </Modal>
  );
}

// ── InviteLinkPanel — one-time join link shown right after creating a customer ──
function InviteLinkPanel({ url }: { url: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable — user can select manually */ }
  };
  return (
    <div className="rounded-xl border border-success/30 bg-[color:var(--c-success-soft)] p-4">
      <div className="mb-1 text-sm font-semibold text-ink">
        {t('customers.inviteLinkTitle', { defaultValue: 'Qo‘shilish havolasi' })}
      </div>
      <p className="mb-3 text-[12px] text-muted">
        {t('customers.inviteLinkNote', { defaultValue: 'Bu havolani mijozga yuboring — u ochgach Telegram orqali ulanadi.' })}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={copy} title={t('common.copy', { defaultValue: 'Nusxalash' }) ?? ''}
                className={inputCls + ' flex-1 cursor-pointer truncate text-left font-mono text-[12px]'}>
          {copied
            ? <span className="inline-flex items-center gap-1 text-success"><Check size={13} /> {t('common.copied', { defaultValue: 'Nusxalandi' })}</span>
            : url}
        </button>
        <Button variant="primary" size="md" type="button"
                onClick={() => shareViaTelegram(url, t('customers.inviteShareText', { defaultValue: 'Muddato — bo‘lib to‘lashga qo‘shiling' }))}>
          <Send size={15} /> {t('common.share', { defaultValue: 'Ulashish' })}
        </Button>
      </div>
    </div>
  );
}

// ── ChannelPrefs — per-customer notification channel opt-in (Round 25) ──
// SMS fallback is allowed when a customer has no working Telegram link OR
// has explicitly opted in here. Opting OUT of SMS suppresses the fallback.

const CHANNELS: ChannelType[] = ['telegram', 'sms', 'email'];

function ChannelPrefs({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useCustomerChannels(customerId);
  const [rows, setRows] = useState<CustomerChannel[]>([]);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!q.data) return;
    const byChannel = new Map(q.data.map((r) => [r.channel, r]));
    setRows(CHANNELS.map((ch) => byChannel.get(ch) ?? {
      channel: ch, is_primary: false, opted_in: false, opted_in_at: null,
    }));
  }, [q.data]);

  const toggleOptIn = (ch: ChannelType) =>
    setRows((p) => p.map((r) => r.channel === ch ? { ...r, opted_in: !r.opted_in } : r));
  const setPrimary = (ch: ChannelType) =>
    setRows((p) => p.map((r) => ({ ...r, is_primary: r.channel === ch })));

  const save = async () => {
    setBusy(true); setOk(false);
    try {
      await api.put(`/tenant/customers/${customerId}/channels`, {
        channels: rows.map((r) => ({
          channel: r.channel, is_primary: r.is_primary, opted_in: r.opted_in,
        })),
      });
      qc.invalidateQueries({ queryKey: ['tenant', 'customer', customerId, 'channels'] });
      setOk(true); setTimeout(() => setOk(false), 2500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-line bg-cream p-4">
      <div className="mb-1 text-sm font-semibold">
        {t('customers.channelsTitle', 'Aloqa kanallari')}
      </div>
      <p className="mb-3 text-[12px] text-muted">
        {t('customers.channelsHint', 'Eslatmalar avval Telegram\'ga yuboriladi. Telegram\'i bo\'lmasa SMS zaxira sifatida ishlaydi. SMS\'ni bu yerdan o\'chirib qo\'yish mumkin.')}
      </p>
      {q.isLoading ? (
        <div className="text-[12px] text-muted">{t('common.loading')}</div>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.channel} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2">
              <span className="text-[13px] font-medium capitalize">
                {t(`customers.channel_${r.channel}`, r.channel)}
              </span>
              <div className="flex items-center gap-4 text-[12px]">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input type="radio" name={`primary-${customerId}`} checked={r.is_primary}
                         onChange={() => setPrimary(r.channel)} />
                  {t('customers.channelPrimary', 'Asosiy')}
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <Switch size="sm" checked={r.opted_in} onChange={() => toggleOptIn(r.channel)} />
                  {t('customers.channelOptIn', 'Yoqilgan')}
                </label>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex items-center justify-end gap-2">
        {ok && <span className="text-[12px] text-success">{t('tenantSettings.saved', 'Saqlandi')}</span>}
        <Button variant="outline" size="sm" onClick={save} disabled={busy || q.isLoading}>
          {busy && <Loader2 size={13} className="animate-spin" />}
          {t('customers.channelsSave', 'Kanallarni saqlash')}
        </Button>
      </div>
    </div>
  );
}
