import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, CheckCheck, Loader2, Receipt, Wallet, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { MobileHeader, FilterMenu } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { useTenantPayments, type PaymentRow } from '@/lib/queries';
import { useApprovePayment, useRejectPayment } from '@/lib/mutations';
import { money, shortDate } from '@/lib/format';
import { EmptyCard } from './CustomersPage';

type StatusFilter = '' | 'pending' | 'approved' | 'rejected' | 'refunded';

/** Owner / manager — the payment approval queue + ledger. Staff submit payments
 *  as `pending`; the owner verifies the receipt and approves (which posts the
 *  amount to the contract) or rejects. The ledger is the source of truth for
 *  money received, so we keep it read-only beyond approve/reject. */
export default function TenantPaymentsPage() {
  const { t } = useTranslation();
  const query = useTenantPayments();
  const allRows = query.data?.items ?? [];
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [receipt, setReceipt] = useState<string | null>(null);

  const approve = useApprovePayment();
  const reject = useRejectPayment();

  const rows = useMemo(
    () => (statusFilter ? allRows.filter((p) => p.status === statusFilter) : allRows),
    [allRows, statusFilter],
  );
  const pendingCount = useMemo(() => allRows.filter((p) => p.status === 'pending').length, [allRows]);

  const onApprove = async (p: PaymentRow) => {
    try { await approve.mutateAsync(p.id); toast.success(t('tenantPayments.approved', { defaultValue: "To'lov tasdiqlandi" })); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };
  const [bulkBusy, setBulkBusy] = useState(false);
  const onApproveAll = async () => {
    const pend = allRows.filter((p) => p.status === 'pending');
    if (pend.length === 0) return;
    if (!(await confirmDialog({
      message: t('tenantPayments.approveAllConfirm', { count: pend.length, defaultValue: `{{count}} ta to'lovni tasdiqlaysizmi?` }),
      confirmLabel: t('tenantPayments.approve', { defaultValue: 'Tasdiqlash' }),
    }))) return;
    setBulkBusy(true);
    let ok = 0;
    for (const p of pend) {
      try { await approve.mutateAsync(p.id); ok += 1; } catch { /* keep going */ }
    }
    setBulkBusy(false);
    toast.success(t('tenantPayments.approvedN', { count: ok, defaultValue: `{{count}} ta tasdiqlandi` }));
  };

  const onReject = async (p: PaymentRow) => {
    if (!(await confirmDialog({
      message: t('tenantPayments.rejectConfirm', { name: p.customer_name ?? '', amount: money(p.amount), defaultValue: "Bu to'lovni rad etasizmi?" }),
      danger: true, confirmLabel: t('tenantPayments.reject', { defaultValue: 'Rad etish' }),
    }))) return;
    try { await reject.mutateAsync(p.id); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const subtitle = t('tenantPayments.subtitle', { count: query.data?.total ?? 0, defaultValue: "{{count}} ta to'lov" });

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.payments').toUpperCase()}`}
          title={t('nav.payments')}
          subtitle={subtitle}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.payments')} subtitle={subtitle} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <FilterMenu
          value={statusFilter}
          onChange={setStatusFilter}
          label={t('common.filter')}
          options={[
            { key: '',         label: t('tenantPayments.filterAll',      { defaultValue: 'Hammasi' }) },
            { key: 'pending',  label: t('tenantPayments.filterPending',  { defaultValue: 'Tasdiqlash kutilmoqda' }), count: pendingCount || undefined },
            { key: 'approved', label: t('tenantPayments.filterApproved', { defaultValue: 'Tasdiqlangan' }) },
            { key: 'rejected', label: t('tenantPayments.filterRejected', { defaultValue: 'Rad etilgan' }) },
            { key: 'refunded', label: t('tenantPayments.filterRefunded', { defaultValue: 'Qaytarilgan' }) },
          ]}
        />
        {pendingCount > 0 && (
          <button
            onClick={onApproveAll}
            disabled={bulkBusy}
            className="mb-4 inline-flex h-10 items-center gap-1.5 rounded-pill bg-success px-4 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            {bulkBusy ? <Loader2 size={15} className="animate-spin" /> : <CheckCheck size={15} />}
            {t('tenantPayments.approveAll', { count: pendingCount, defaultValue: `Hammasini tasdiqlash ({{count}})` })}
          </button>
        )}
      </div>

      {/* ── Mobile card list ─────────────────────────────────────────── */}
      <div className="md:hidden">
        {query.isLoading && <div className="rounded-card border border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!query.isLoading && rows.length === 0 && (
          <EmptyCard icon={<Wallet size={20} className="text-muted" />}
                     title={t('tenantPayments.emptyTitle', { defaultValue: "Hali to'lov yo'q" })}
                     body={t('tenantPayments.emptyBody', { defaultValue: "Xodimlar qabul qilgan to'lovlar shu yerda tasdiqlash uchun ko'rinadi." })} />
        )}
        <ul className="space-y-2.5">
          {rows.map((p) => (
            <li key={p.id} className="rounded-card border border-line bg-surface p-4">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{p.customer_name ?? '—'}</div>
                  <div className="truncate text-[11px] text-muted">{p.method.toUpperCase()} · {shortDate(p.created_at)}</div>
                </div>
                <span className="tabular-nums text-sm">{money(p.amount)} {t('billing.currency')}</span>
                <StatusBadge status={p.status} />
              </div>
              {(p.receipt_image_url || p.status === 'pending') && (
                <div className="mt-3 flex gap-2">
                  {p.receipt_image_url && (
                    <button onClick={() => setReceipt(p.receipt_image_url)}
                            className="flex items-center gap-1 rounded-pill border border-line px-3 py-2 text-[12px] font-semibold text-ink-soft">
                      <Receipt size={13} /> {t('tenantPayments.receipt', { defaultValue: 'Chek' })}
                    </button>
                  )}
                  {p.status === 'pending' && (
                    <>
                      <button onClick={() => onApprove(p)} disabled={approve.isPending}
                              className="flex-1 rounded-pill border border-success/30 bg-success/10 py-2 text-[12px] font-semibold text-success disabled:opacity-40">
                        <Check size={13} className="-mt-0.5 mr-1 inline" />{t('tenantPayments.approve', { defaultValue: 'Tasdiqlash' })}
                      </button>
                      <button onClick={() => onReject(p)} disabled={reject.isPending}
                              className="flex-1 rounded-pill border border-line py-2 text-[12px] font-semibold text-danger disabled:opacity-40">
                        {t('tenantPayments.reject', { defaultValue: 'Rad etish' })}
                      </button>
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* ── Desktop table ────────────────────────────────────────────── */}
      <div className="hidden md:block card overflow-hidden p-0">
        <div className="hidden grid-cols-[1.4fr_140px_120px_140px_120px_160px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid">
          <span>{t('tenantPayments.colCustomer', { defaultValue: 'Mijoz' })}</span>
          <span>{t('tenantPayments.colMethod', { defaultValue: 'Usul' })}</span>
          <span className="text-right">{t('tenantPayments.colAmount', { defaultValue: 'Summa' })}</span>
          <span className="text-right">{t('tenantPayments.colDate', { defaultValue: 'Sana' })}</span>
          <span>{t('tenantPayments.colStatus', { defaultValue: 'Holat' })}</span>
          <span className="text-right">{t('common.actions', { defaultValue: 'Amallar' })}</span>
        </div>

        {query.isLoading && <div className="px-6 py-12 text-center text-sm text-muted">{t('common.loading')}</div>}
        {query.isError && (
          <div className="px-6 py-12 text-center text-sm text-danger">
            {t('common.errorLoading')} · {(query.error as Error)?.message}
          </div>
        )}
        {!query.isLoading && !query.isError && rows.length === 0 && (
          <EmptyCard icon={<Wallet size={20} className="text-muted" />}
                     title={t('tenantPayments.emptyTitle', { defaultValue: "Hali to'lov yo'q" })}
                     body={t('tenantPayments.emptyBody', { defaultValue: "Xodimlar qabul qilgan to'lovlar shu yerda tasdiqlash uchun ko'rinadi." })} />
        )}

        <ul>
          {rows.map((p) => (
            <li key={p.id}
                className="grid grid-cols-[1.4fr_140px_120px_140px_120px_160px] items-center gap-4 border-b border-line px-5 py-4 last:border-0">
              <div className="min-w-0">
                <div className="truncate font-medium">{p.customer_name ?? '—'}</div>
                {p.receipt_image_url && (
                  <button onClick={() => setReceipt(p.receipt_image_url)}
                          className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
                    <Receipt size={12} /> {t('tenantPayments.receipt', { defaultValue: 'Chek' })}
                  </button>
                )}
              </div>
              <div className="text-sm text-ink-soft">{p.method.toUpperCase()}</div>
              <div className="text-right text-sm tabular-nums">{money(p.amount)} {t('billing.currency')}</div>
              <div className="text-right text-sm tabular-nums text-muted">{shortDate(p.created_at)}</div>
              <div><StatusBadge status={p.status} /></div>
              <div className="flex justify-end gap-1">
                {p.status === 'pending' && (
                  <>
                    <button onClick={() => onApprove(p)} title={t('tenantPayments.approve', { defaultValue: 'Tasdiqlash' })}
                            disabled={approve.isPending}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-success/30 bg-[color:var(--c-success-soft,#e6f4ec)] text-success hover:bg-success hover:text-white disabled:opacity-40">
                      <Check size={14} />
                    </button>
                    <button onClick={() => onReject(p)} title={t('tenantPayments.reject', { defaultValue: 'Rad etish' })}
                            disabled={reject.isPending}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40">
                      <X size={14} />
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <ReceiptModal url={receipt} onClose={() => setReceipt(null)} />
    </>
  );
}

function ReceiptModal({ url, onClose }: { url: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  if (!url) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-ink/50 backdrop-blur-sm" aria-label={t('common.close', 'Yopish')} onClick={onClose} />
      <div className="relative max-h-[85vh] w-full max-w-md overflow-hidden rounded-card border border-line bg-cream shadow-pop">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">{t('tenantPayments.receipt', { defaultValue: 'Chek' })}</h2>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:text-ink">
            <X size={15} />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-auto bg-ink/5 p-3">
          <img src={url} alt={t('tenantPayments.receipt', { defaultValue: 'Chek' })} className="mx-auto rounded-xl" />
        </div>
      </div>
    </div>
  );
}
