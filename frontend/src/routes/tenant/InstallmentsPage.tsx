import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CreditCard, FileText, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { useTenantInstallments, type InstallmentRow } from '@/lib/queries';
import { useDeleteInstallment } from '@/lib/mutations';
import { api } from '@/lib/api';
import { money, shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { SegmentBar, FilterMenu } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { EmptyCard } from './CustomersPage';
import { InstallmentModal } from './_modals/InstallmentModal';

type StatusFilter = 'all' | 'active' | 'overdue' | 'completed';

export default function TenantInstallmentsPage() {
  const { t } = useTranslation();
  const query = useTenantInstallments();
  const rows = query.data?.items ?? [];
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const del = useDeleteInstallment();

  const counts: Record<StatusFilter, number> = {
    all: rows.length,
    active: rows.filter((r) => r.status === 'active').length,
    overdue: rows.filter((r) => r.status === 'overdue').length,
    completed: rows.filter((r) => r.status === 'completed').length,
  };
  const filteredRows = filter === 'all' ? rows : rows.filter((r) => r.status === filter);
  const filterOptions: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'all',       label: t('common.all', 'Hammasi'), count: counts.all },
    { key: 'active',    label: t('status.active'),         count: counts.active },
    { key: 'overdue',   label: t('status.overdue'),        count: counts.overdue },
    { key: 'completed', label: t('status.completed'),      count: counts.completed },
  ];

  const onDelete = async (i: InstallmentRow) => {
    if (!(await confirmDialog({ message: t('installments.deleteConfirm', { ref: i.contract_number ?? i.id.slice(0, 8) }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(i.id); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.installments').toUpperCase()}`}
          title={t('nav.installments')}
          subtitle={t('installments.subtitle', { count: query.data?.total ?? 0 })}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> {t('common.newInstallment')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>

      {/* ── Mobile: header + filter chips + card list (mockup-style) ─── */}
      <div className="md:hidden">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[12px] text-muted">
              {t('installments.mobileSub', { active: counts.active, overdue: counts.overdue, defaultValue: '{{active}} faol · {{overdue}} o\'tgan' })}
            </div>
            <div className="text-2xl font-semibold tracking-tight">{t('nav.installments')}</div>
          </div>
          <button
            onClick={() => setOpen(true)}
            className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-white shadow-pop"
            aria-label={t('common.newInstallment')}
          >
            <Plus size={20} />
          </button>
        </div>

        <FilterMenu value={filter} onChange={setFilter} label={t('common.filter')} options={filterOptions} />

        {query.isLoading && <div className="rounded-card border border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!query.isLoading && filteredRows.length === 0 && (
          <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">
            {t('installments.emptyTitle')}
          </div>
        )}
        <ul className="space-y-2.5">
          {filteredRows.map((i) => {
            const overdue = i.status === 'overdue';
            const remaining = Math.max(0, i.principal - i.paid_amount);
            return (
              <li key={i.id} className="rounded-card border border-line bg-surface p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold tracking-tight">
                      {i.contract_number ?? i.reference ?? i.id.slice(0, 8)}
                    </div>
                    <div className="font-mono text-[11px] text-muted">{money(i.principal)} {t('billing.currency')}</div>
                  </div>
                  <StatusBadge status={i.status} />
                </div>
                <div className="mt-3">
                  <SegmentBar paid={i.paid_count} total={i.months} tone={overdue ? 'danger' : 'ink'} />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[11.5px]">
                  <span className="tabular-nums text-muted">
                    {i.paid_count}/{i.months} · {t('installments.remainingShort', 'qoldi')} {money(remaining)} {t('billing.currency')}
                  </span>
                  <span className={cn('tabular-nums', overdue ? 'font-semibold text-danger' : 'text-muted')}>
                    {shortDate(i.next_due_date)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="hidden md:block">
        <FilterMenu value={filter} onChange={setFilter} label={t('common.filter')} options={filterOptions} />
      </div>

      <div className="hidden md:block card overflow-hidden p-0">
        <div className="hidden grid-cols-[180px_140px_120px_180px_140px_120px_64px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid">
          <span>{t('installments.colContract')}</span>
          <span>{t('installments.colPrincipal')}</span>
          <span>{t('installments.colStatus')}</span>
          <span>{t('installments.colSchedule')}</span>
          <span>{t('installments.colPaid')}</span>
          <span className="text-right">{t('installments.colNext')}</span>
          <span></span>
        </div>
        {query.isLoading && <div className="px-6 py-12 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!query.isLoading && filteredRows.length === 0 && (
          <EmptyCard
            icon={<CreditCard size={20} className="text-muted" />}
            title={t('installments.emptyTitle')}
            body={t('installments.emptyBody')}
          />
        )}
        <ul>
          {filteredRows.map((i) => (
            <li key={i.id}
                className="grid grid-cols-1 gap-2 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[180px_140px_120px_180px_140px_120px_64px] md:items-center md:gap-4">
              <span className="font-mono text-[13px]">{i.contract_number ?? i.reference ?? i.id.slice(0, 8)}</span>
              <span className="tabular-nums text-sm">{money(i.principal)} {t('billing.currency')}</span>
              <StatusBadge status={i.status} />
              <span className="text-sm text-ink-soft">{i.paid_count}/{i.months} · {money(i.monthly_amount)} {t('billing.currency')}/{t('installments.monthShort')}</span>
              <span className="tabular-nums text-sm">{money(i.paid_amount)} {t('billing.currency')}</span>
              <span className="text-sm text-muted md:text-right">{shortDate(i.next_due_date)}</span>
              <div className="hidden md:flex md:items-center md:justify-end md:gap-1">
                <button
                  onClick={() => openContractPdf(i.id)}
                  title="Shartnoma PDF"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:bg-cream"
                >
                  <FileText size={14} />
                </button>
                <button onClick={() => onDelete(i)} title={t('common.delete')}
                        disabled={del.isPending || i.status === 'active' || i.status === 'overdue'}
                        className="grid h-8 w-8 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-30 disabled:cursor-not-allowed">
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <InstallmentModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Fetches the contract PDF with the Bearer header (a plain <a href> would
 *  drop the JWT), wraps the result in a blob URL, and opens it in a new
 *  tab. The URL stays valid until the tab is closed; we revoke it from
 *  the parent only on full unmount (browser will GC otherwise).
 */
async function openContractPdf(installmentId: string): Promise<void> {
  try {
    const r = await api.get(`/tenant/installments/${installmentId}/contract.pdf`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(r.data as Blob);
    window.open(url, '_blank', 'noopener');
    // Revoke after a short delay — by then the browser has loaded the PDF
    // into its viewer and no longer needs the blob URL.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (err) {
    const e = err as { response?: { data?: { detail?: string } }; message?: string };
    toast.error(e.response?.data?.detail ?? e.message ?? 'PDF render failed');
  }
}
