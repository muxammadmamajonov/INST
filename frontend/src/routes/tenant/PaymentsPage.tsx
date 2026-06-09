import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, CheckCheck, Wallet, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { SearchInput } from '@/components/ui/SearchInput';
import { MobileHeader } from '@/components/mobile/primitives';
import {
  FilterButton, FilterDrawer, RadioGroup, DateRangeGroup,
  matchesDatePreset, type DatePreset,
} from '@/components/ui/FilterDrawer';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { confirmDialog, toast } from '@/lib/feedback';
import { useTenantPayments, type PaymentRow } from '@/lib/queries';
import { useApprovePayment, useRejectPayment } from '@/lib/mutations';
import { apiErrorMessage } from '@/lib/errors';
import { money, shortDate } from '@/lib/format';
import { useSubmitGuard } from '@/hooks/useSubmitGuard';
import { EmptyCard } from './CustomersPage';

type StatusFilter = '' | 'pending' | 'approved' | 'rejected' | 'refunded';

/** Owner / manager — the payment approval queue + ledger. Staff submit payments
 *  as `pending`; the owner verifies the receipt and approves or rejects. The
 *  ledger is the source of truth, so it's read-only beyond approve/reject. */
export default function TenantPaymentsPage() {
  const { t } = useTranslation();
  const query = useTenantPayments();
  const allRows = useMemo(() => query.data?.items ?? [], [query.data]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [detail, setDetail] = useState<PaymentRow | null>(null);
  // (#432) Debounced client-side search over the loaded rows, consistent with
  // Customers/Installments/Products.
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => { const id = setTimeout(() => setDebouncedQ(q.trim().toLowerCase()), 250); return () => clearTimeout(id); }, [q]);

  const approve = useApprovePayment();
  const reject = useRejectPayment();
  // Synchronous one-shot guard so a double-tap on Approve/Reject can't fire two
  // mutations before react-query's isPending flips (it only flips post-async).
  const approveGuard = useSubmitGuard();
  const rejectGuard = useSubmitGuard();

  const rows = useMemo(
    () => allRows
      .filter((p) => (statusFilter ? p.status === statusFilter : true))
      .filter((p) => matchesDatePreset(p.created_at, datePreset))
      .filter((p) => (debouncedQ
        ? `${p.customer_name ?? ''} ${p.method} ${p.amount}`.toLowerCase().includes(debouncedQ)
        : true)),
    [allRows, statusFilter, datePreset, debouncedQ],
  );
  const pendingCount = useMemo(() => allRows.filter((p) => p.status === 'pending').length, [allRows]);
  const activeFilters = (statusFilter ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);

  const onApprove = (p: PaymentRow) => approveGuard.run(async () => {
    try { await approve.mutateAsync(p.id); setDetail(null); toast.success(t('tenantPayments.approved', { defaultValue: "To'lov tasdiqlandi" })); }
    catch (ex) { toast.error(apiErrorMessage(ex)); }
  });
  const onReject = async (p: PaymentRow) => {
    if (!(await confirmDialog({
      message: t('tenantPayments.rejectConfirm', { name: p.customer_name ?? '', amount: money(p.amount), defaultValue: "Bu to'lovni rad etasizmi?" }),
      danger: true, confirmLabel: t('tenantPayments.reject', { defaultValue: 'Rad etish' }),
    }))) return;
    await rejectGuard.run(async () => {
      try { await reject.mutateAsync(p.id); setDetail(null); }
      catch (ex) { toast.error(apiErrorMessage(ex)); }
    });
  };

  const { pending: bulkBusy, run: runBulk } = useSubmitGuard();
  const onApproveAll = async () => {
    const pend = allRows.filter((p) => p.status === 'pending');
    if (pend.length === 0) return;
    if (!(await confirmDialog({
      message: t('tenantPayments.approveAllConfirm', { count: pend.length, defaultValue: `{{count}} ta to'lovni tasdiqlaysizmi?` }),
      confirmLabel: t('tenantPayments.approve', { defaultValue: 'Tasdiqlash' }),
    }))) return;
    await runBulk(async () => {
      let ok = 0;
      for (const p of pend) {
        try { await approve.mutateAsync(p.id); ok += 1; } catch { /* keep going */ }
      }
      toast.success(t('tenantPayments.approvedN', { count: ok, defaultValue: `{{count}} ta tasdiqlandi` }));
    });
  };

  const subtitle = t('tenantPayments.subtitle', { count: query.data?.total ?? 0, defaultValue: "{{count}} ta to'lov" });

  return (
    <>
      <div className="hidden md:block">
        <PageHeader kicker={`BUSINESS · ${t('nav.payments').toUpperCase()}`} title={t('nav.payments')} subtitle={subtitle} />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.payments')} subtitle={subtitle} />
      </div>

      <div className="mb-4 flex items-center gap-2">
        <SearchInput value={q} onChange={setQ} className="flex-1"
          placeholder={t('tenantPayments.searchPh', { defaultValue: 'Mijoz, usul yoki summa…' })} />
        <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
        {pendingCount > 0 && (
          <Button variant="primary" size="md" onClick={onApproveAll} loading={bulkBusy}
            className="bg-success text-white hover:brightness-110">
            {!bulkBusy && <CheckCheck size={15} />}
            {t('tenantPayments.approveAll', { count: pendingCount, defaultValue: `Hammasini tasdiqlash ({{count}})` })}
          </Button>
        )}
      </div>

      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        onClear={() => { setStatusFilter(''); setDatePreset('all'); }}>
        <RadioGroup<StatusFilter>
          label={t('tenantPayments.colStatus', 'Holat')}
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: '', label: t('common.all', 'Hammasi') },
            { value: 'pending', label: t('status.pending', 'Kutilmoqda'), count: pendingCount },
            { value: 'approved', label: t('status.approved', 'Tasdiqlangan') },
            { value: 'rejected', label: t('status.rejected', 'Rad etilgan') },
            { value: 'refunded', label: t('status.refunded', 'Qaytarilgan') },
          ]}
        />
        <DateRangeGroup value={datePreset} onChange={setDatePreset} />
      </FilterDrawer>

      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <div className="card px-6 py-12 text-center text-sm text-danger">{t('common.errorLoading')} · {(query.error as Error)?.message}</div>
      ) : rows.length === 0 ? (
        <EmptyCard icon={<Wallet size={20} className="text-muted" />}
          title={activeFilters ? t('common.noResults', 'Topilmadi') : t('tenantPayments.emptyTitle', { defaultValue: "Hali to'lov yo'q" })}
          body={activeFilters ? '' : t('tenantPayments.emptyBody', { defaultValue: "Xodimlar qabul qilgan to'lovlar shu yerda tasdiqlash uchun ko'rinadi." })} />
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

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.customer_name ?? t('nav.payments')}
        subtitle={detail ? <StatusBadge status={detail.status} /> : undefined}
        actions={detail?.status === 'pending' ? (
          <>
            <Button variant="outline" size="md" onClick={() => onReject(detail)} loading={reject.isPending || rejectGuard.pending}
              className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]">
              <X size={15} /> {t('tenantPayments.reject', { defaultValue: 'Rad etish' })}
            </Button>
            <Button variant="primary" size="md" onClick={() => onApprove(detail)} loading={approve.isPending || approveGuard.pending}>
              <Check size={15} /> {t('tenantPayments.approve', { defaultValue: 'Tasdiqlash' })}
            </Button>
          </>
        ) : undefined}
      >
        {detail && (
          <div className="space-y-4">
            <DefList>
              <DefRow label={t('tenantPayments.colCustomer', 'Mijoz')}>{detail.customer_name}</DefRow>
              <DefRow label={t('tenantPayments.colAmount', 'Summa')}>{money(detail.amount)} {t('billing.currency', "so'm")}</DefRow>
              <DefRow label={t('tenantPayments.colMethod', 'Usul')}>{detail.method.toUpperCase()}</DefRow>
              <DefRow label={t('tenantPayments.colDate', 'Sana')}>{shortDate(detail.created_at)}</DefRow>
              <DefRow label={t('tenantPayments.paidAt', "To'langan sana")}>{detail.paid_at ? shortDate(detail.paid_at) : null}</DefRow>
            </DefList>
            {detail.receipt_image_url && (
              <div>
                <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{t('tenantPayments.receipt', { defaultValue: 'Chek' })}</div>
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
    </>
  );
}
