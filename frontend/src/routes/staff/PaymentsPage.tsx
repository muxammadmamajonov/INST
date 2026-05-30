import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { ImageUploadField } from '@/components/ui/ImageUploadField';
import { Select } from '@/components/ui/Select';
import { MobileHeader } from '@/components/mobile/primitives';
import { useTenantPayments, useTenantInstallments } from '@/lib/queries';
import { api } from '@/lib/api';
import { toast } from '@/lib/feedback';
import { money, shortDate } from '@/lib/format';

const METHODS = ['cash', 'card', 'click', 'payme', 'transfer'] as const;

/** Staff (sales) — record a payment at the counter (submitted as pending for
 *  owner approval) + see recent payments. Approve/reject is owner/manager-only. */
export default function StaffPaymentsPage() {
  const { t } = useTranslation();
  const query = useTenantPayments();
  const rows = query.data?.items ?? [];
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.payments').toUpperCase()}`}
          title={t('nav.payments')}
          subtitle={t('staffPayments.subtitle', { count: query.data?.total ?? 0, defaultValue: "{{count}} ta to'lov" })}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> {t('staffPayments.record', "To'lov qabul qilish")}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.payments')} onAdd={() => setOpen(true)} addLabel={t('staffPayments.record', "To'lov qabul qilish")} />
      </div>

      {query.isLoading && <div className="card p-10 text-center text-sm text-muted">{t('common.loading')}</div>}
      {!query.isLoading && rows.length === 0 && (
        <div className="card px-6 py-12 text-center text-sm text-muted">{t('staffPayments.empty', "Hali to'lov yo'q.")}</div>
      )}
      <ul className="space-y-2.5 md:card md:space-y-0 md:overflow-hidden md:p-0">
        {rows.map((p) => (
          <li key={p.id}
              className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 md:rounded-none md:border-x-0 md:border-t-0 md:bg-transparent md:px-5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{p.customer_name ?? '—'}</div>
              <div className="truncate text-[12px] text-muted">{p.method.toUpperCase()} · {shortDate(p.created_at)}</div>
            </div>
            <span className="tabular-nums text-sm">{money(p.amount)} {t('billing.currency')}</span>
            <StatusBadge status={p.status} />
          </li>
        ))}
      </ul>

      <RecordPaymentModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function RecordPaymentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const insQuery = useTenantInstallments();
  // Only open contracts can take a payment.
  const installments = (insQuery.data?.items ?? []).filter((i) => i.status === 'active' || i.status === 'overdue');
  const [insId, setInsId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('cash');
  const [receipt, setReceipt] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) { setInsId(''); setAmount(''); setMethod('cash'); setReceipt(''); setErr(null); }
  }, [open]);

  // Default the amount to the selected contract's monthly payment.
  useEffect(() => {
    const sel = installments.find((i) => i.id === insId);
    if (sel && !amount) setAmount(String(sel.monthly_amount ?? ''));
  }, [insId]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!insId || !amount) { setErr(t('staffPayments.needFields', "Shartnoma va summani tanlang.")); return; }
    setBusy(true); setErr(null);
    try {
      await api.post('/tenant/payments', {
        installment_id: insId, amount: Number(amount), method,
        receipt_image_url: receipt.trim() || null,
      });
      await qc.invalidateQueries({ queryKey: ['tenant', 'payments'] });
      await qc.invalidateQueries({ queryKey: ['tenant', 'installments'] });
      toast.success(t('staffPayments.recorded', "To'lov qabul qilindi — tasdiqlash kutilmoqda."));
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? t('common.errorLoading'));
    } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('staffPayments.record', "To'lov qabul qilish")}
           subtitle={t('staffPayments.recordSub', "To'lov tasdiqlash uchun egaga yuboriladi.")}
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={busy || !insId || !amount}>
                 {busy && <Loader2 size={14} className="animate-spin" />} {t('staffPayments.record', "To'lov qabul qilish")}
               </Button>
             </>
           }>
      <div className="grid gap-3">
        <Field label={t('staffPayments.contract', 'Shartnoma')} required>
          <Select
            value={insId}
            onChange={(v) => setInsId(v)}
            placeholder="—"
            options={installments.map((i) => ({
              value: i.id,
              label: `${(i.contract_number ?? i.reference ?? i.id.slice(0, 8))} · ${money(Math.max(0, i.principal - i.paid_amount))} ${t('billing.currency')}`,
            }))}
          />
        </Field>
        <Field label={t('staffPayments.amount', 'Summa')} required hint={t('billing.currency')}>
          <input className={inputCls} value={amount} inputMode="numeric"
                 onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} placeholder="500000" />
        </Field>
        <Field label={t('staffPayments.method', "To'lov usuli")}>
          <Select
            value={method}
            onChange={(v) => setMethod(v as (typeof METHODS)[number])}
            options={METHODS.map((m) => ({ value: m, label: m.toUpperCase() }))}
          />
        </Field>
        <Field label={t('staffPayments.receipt', 'Chek surati (ixtiyoriy)')}
               hint={t('staffPayments.receiptHint', 'Naqd/karta to‘lov uchun chek rasmini biriktiring — ega ko‘r-ko‘rona tasdiqlamasin')}>
          <ImageUploadField value={receipt} onChange={setReceipt} />
        </Field>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}
