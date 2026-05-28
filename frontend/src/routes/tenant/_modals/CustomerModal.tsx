import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { RiskBadge } from '@/components/RiskBadge';
import {
  useCreateCustomer, useUpdateCustomer, type CustomerWrite,
} from '@/lib/mutations';
import type { CustomerRow } from '@/lib/queries';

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
  mehnat_daftarchasi_photo_urls: [],
};

/** Create or edit a customer — passport split fields + JSHSHIR (14-digit). */
export function CustomerModal({ open, onClose, existing }: Props) {
  const { t } = useTranslation();
  const create = useCreateCustomer();
  const update = useUpdateCustomer();
  const [form, setForm] = useState<CustomerWrite>(EMPTY);
  const [err, setErr] = useState<string | null>(null);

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
        mehnat_daftarchasi_photo_urls: existing.mehnat_daftarchasi_photo_urls ?? [],
      });
    } else {
      setForm(EMPTY);
    }
    setErr(null);
  }, [open, existing]);

  const setF = <K extends keyof CustomerWrite>(k: K, v: CustomerWrite[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    // strip empties so backend Pydantic doesn't reject ""
    const payload: CustomerWrite = Object.fromEntries(
      Object.entries(form).filter(([_, v]) => v !== '' && v !== null && v !== undefined),
    ) as CustomerWrite;
    try {
      if (existing) await update.mutateAsync({ id: existing.id, body: payload });
      else await create.mutateAsync(payload);
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      setErr(e.response?.data?.detail ?? e.message ?? 'failed');
    }
  };

  const busy = create.isPending || update.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? t('customers.edit') : t('customers.create')}
      subtitle={existing ? existing.full_name : t('customers.modalSub')}
      size="lg"
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" size="md" onClick={onSubmit} disabled={busy}>
            {busy && <Loader2 size={14} className="animate-spin" />}
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label={t('customers.fullName')} required>
            <input className={inputCls} value={form.full_name} required
                   onChange={(e) => setF('full_name', e.target.value)} />
          </Field>
        </div>

        <Field label={t('customers.phone')} required hint="+998901234567">
          <input className={inputCls} value={form.phone} required
                 onChange={(e) => setF('phone', e.target.value)} />
        </Field>
        <Field label={t('customers.secondaryPhone')}>
          <input className={inputCls} value={form.secondary_phone ?? ''}
                 onChange={(e) => setF('secondary_phone', e.target.value)} />
        </Field>

        <Field label={t('customers.passportSeries')} hint="AA">
          <input className={inputCls} maxLength={3} value={form.passport_series ?? ''}
                 placeholder="AA"
                 onChange={(e) => setF('passport_series', e.target.value.toUpperCase())} />
        </Field>
        <Field label={t('customers.passportNumber')} hint="7 digit">
          <input className={inputCls} maxLength={9} value={form.passport_number ?? ''}
                 placeholder="1234567" inputMode="numeric"
                 onChange={(e) => setF('passport_number', e.target.value.replace(/\D/g, ''))} />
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
          <input type="date" className={inputCls} value={form.birthdate ?? ''}
                 onChange={(e) => setF('birthdate', e.target.value)} />
        </Field>

        <Field label={t('customers.employmentPlace', 'Ish joyi')}>
          <input className={inputCls} value={form.employment_place ?? ''}
                 placeholder={t('customers.employmentPlaceHint', 'Tashkilot nomi') ?? ''}
                 onChange={(e) => setF('employment_place', e.target.value)} />
        </Field>
        <Field label={t('customers.monthlyIncome', 'Oylik daromad (so\'m)')}>
          <input className={inputCls} inputMode="numeric"
                 value={form.monthly_income == null ? '' : String(form.monthly_income)}
                 placeholder="5000000"
                 onChange={(e) => {
                   const digits = e.target.value.replace(/\D/g, '');
                   setF('monthly_income', digits === '' ? null : Number(digits));
                 }} />
        </Field>

        <div className="md:col-span-2">
          <Field label={t('customers.mehnatDaftarchasi', 'Mehnat daftarchasi (rasm URL, har biri yangi qatordan)')}>
            <textarea
              className={inputCls + ' min-h-[60px] resize-y py-2'}
              value={(form.mehnat_daftarchasi_photo_urls ?? []).join('\n')}
              placeholder="https://..."
              onChange={(e) =>
                setF(
                  'mehnat_daftarchasi_photo_urls',
                  e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                )
              }
            />
          </Field>
        </div>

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

        {err && (
          <div className="md:col-span-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {err}
          </div>
        )}
      </form>
    </Modal>
  );
}
