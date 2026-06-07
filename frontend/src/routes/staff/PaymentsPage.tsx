import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ListError } from '@/components/ui/ListError';
import { Modal, Field } from '@/components/ui/Modal';
import { ImageUploadField } from '@/components/ui/ImageUploadField';
import { MoneyInput } from '@/components/ui/FormFields';
import { Select } from '@/components/ui/Select';
import {
  FilterButton, FilterDrawer, RadioGroup, DateRangeGroup,
  matchesDatePreset, type DatePreset,
} from '@/components/ui/FilterDrawer';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { MobileHeader } from '@/components/mobile/primitives';
import { useTenantPayments, useTenantInstallments, type PaymentRow } from '@/lib/queries';
import { api } from '@/lib/api';
import { apiErrorMessage } from '@/lib/errors';
import { toast } from '@/lib/feedback';
import { money, shortDate } from '@/lib/format';
import { useSubmitGuard } from '@/hooks/useSubmitGuard';

const METHODS = ['cash', 'card', 'click', 'payme', 'transfer'] as const;
type StatusFilter = '' | 'pending' | 'approved' | 'rejected' | 'refunded';

/** Staff (sales) — record a payment at the counter (submitted as pending for
 *  owner approval) + see recent payments. Approve/reject is owner/manager-only,
 *  so the detail popup is view-only here. */
export default function StaffPaymentsPage() {
  const { t } = useTranslation();
  const query = useTenantPayments();
  const allRows = useMemo(() => query.data?.items ?? [], [query.data]);
  const [open, setOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [detail, setDetail] = useState<PaymentRow | null>(null);

  const rows = useMemo(() => allRows
    .filter((p) => (statusFilter ? p.status === statusFilter : true))
    .filter((p) => matchesDatePreset(p.created_at, datePreset)), [allRows, statusFilter, datePreset]);
  const activeFilters = (statusFilter ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);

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

      <div className="mb-4 flex items-center gap-2">
        <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
      </div>

      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        onClear={() => { setStatusFilter(''); setDatePreset('all'); }}>
        <RadioGroup<StatusFilter>
          label={t('tenantPayments.colStatus', 'Holat')}
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: '', label: t('common.all', 'Hammasi') },
            { value: 'pending', label: t('status.pending', 'Kutilmoqda') },
            { value: 'approved', label: t('status.approved', 'Tasdiqlangan') },
            { value: 'rejected', label: t('status.rejected', 'Rad etilgan') },
          ]}
        />
        <DateRangeGroup value={datePreset} onChange={setDatePreset} />
      </FilterDrawer>

      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <ListError onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <div className="card px-6 py-12 text-center text-sm text-muted">{activeFilters ? t('common.noResults', 'Topilmadi') : t('staffPayments.empty', "Hali to'lov yo'q.")}</div>
      ) : (
        <ul className="space-y-2">
          {rows.map((p) => (
            <li key={p.id}>
              <RowCard
                initial={p.customer_name ?? '#'}
                title={p.customer_name ?? '—'}
                subtitle={`${p.method.toUpperCase()} · ${shortDate(p.created_at)}`}
                leftBadge={<StatusBadge status={p.status} />}
                trailing={<span className="text-sm font-semibold tabular-nums">{money(p.amount)}</span>}
                onClick={() => setDetail(p)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal open={!!detail} onClose={() => setDetail(null)}
        title={detail?.customer_name ?? t('nav.payments')}
        subtitle={detail ? <StatusBadge status={detail.status} /> : undefined}>
        {detail && (
          <div className="space-y-4">
            <DefList>
              <DefRow label={t('tenantPayments.colAmount', 'Summa')}>{money(detail.amount)} {t('billing.currency', "so'm")}</DefRow>
              <DefRow label={t('tenantPayments.colMethod', 'Usul')}>{detail.method.toUpperCase()}</DefRow>
              <DefRow label={t('tenantPayments.colDate', 'Sana')}>{shortDate(detail.created_at)}</DefRow>
            </DefList>
            {detail.receipt_image_url && (
              <div>
                <div className="overflow-hidden rounded-xl border border-line bg-ink/5">
                  <img src={detail.receipt_image_url} alt={t('tenantPayments.receipt', { defaultValue: 'Chek' })} className="mx-auto max-h-[50vh]" />
                </div>
                <a href={detail.receipt_image_url} target="_blank" rel="noopener" className="mt-2 inline-block text-[12px] font-medium text-accent underline">
                  {t('common.open', { defaultValue: 'Ochish' })}
                </a>
              </div>
            )}
          </div>
        )}
      </DetailModal>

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
  const { pending: busy, run: runSubmit } = useSubmitGuard();
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) { setInsId(''); setAmount(''); setMethod('cash'); setReceipt(''); setErr(null); }
  }, [open]);

  // Default the amount to the selected contract's monthly payment.
  useEffect(() => {
    const sel = installments.find((i) => i.id === insId);
    if (sel && !amount) setAmount(String(sel.monthly_amount ?? ''));
  }, [insId]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    if (!insId || !amount) { setErr(t('staffPayments.needFields', "Shartnoma va summani tanlang.")); return; }
    setErr(null);
    // Synchronous one-shot guard — a double-tap can't record two payments.
    void runSubmit(async () => {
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
        setErr(apiErrorMessage(ex));
      }
    });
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
          <MoneyInput value={Number(amount) || 0} onChange={(n) => setAmount(n ? String(n) : '')} />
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
