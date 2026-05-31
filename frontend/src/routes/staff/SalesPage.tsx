import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { MobileHeader, SegmentBar, FilterMenu } from '@/components/mobile/primitives';
import { useTenantInstallments, type InstallmentRow } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { InstallmentModal } from '../tenant/_modals/InstallmentModal';

type StatusFilter = 'all' | 'active' | 'overdue' | 'completed';

/** Staff (sales) — view installments + create new sales. No delete (owner-only). */
export default function StaffSalesPage() {
  const { t } = useTranslation();
  const query = useTenantInstallments();
  const rows = query.data?.items ?? [];
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [q, setQ] = useState('');

  const counts: Record<StatusFilter, number> = {
    all: rows.length,
    active: rows.filter((r) => r.status === 'active').length,
    overdue: rows.filter((r) => r.status === 'overdue').length,
    completed: rows.filter((r) => r.status === 'completed').length,
  };
  const ql = q.trim().toLowerCase();
  const shown = rows
    .filter((r) => filter === 'all' || r.status === filter)
    .filter((r) => !ql
      || (r.customer_name ?? '').toLowerCase().includes(ql)
      || (r.contract_number ?? '').toLowerCase().includes(ql)
      || (r.reference ?? '').toLowerCase().includes(ql));
  const options: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'all',       label: t('common.all', 'Hammasi'), count: counts.all },
    { key: 'active',    label: t('status.active'),         count: counts.active },
    { key: 'overdue',   label: t('status.overdue'),        count: counts.overdue },
    { key: 'completed', label: t('status.completed'),      count: counts.completed },
  ];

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
                <Plus size={16} /> {t('common.newSale')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.installments')} subtitle={t('installments.subtitle', { count: query.data?.total ?? 0 })} onAdd={() => setOpen(true)} addLabel={t('common.newSale')} />
      </div>

      <div className="mb-3">
        <SearchInput value={q} onChange={setQ} placeholder={t('installments.searchPh', { defaultValue: 'Mijoz yoki shartnoma…' })} />
      </div>

      <FilterMenu value={filter} onChange={setFilter} label={t('common.filter')} options={options} />

      {query.isLoading && <div className="card p-10 text-center text-sm text-muted">{t('common.loading')}</div>}
      {!query.isLoading && shown.length === 0 && (
        <div className="card px-6 py-12 text-center text-sm text-muted">{t('installments.emptyTitle')}</div>
      )}
      <ul className="space-y-2.5">
        {shown.map((i: InstallmentRow) => {
          const overdue = i.status === 'overdue';
          const remaining = Math.max(0, i.principal - i.paid_amount);
          return (
            <li key={i.id} className="rounded-card border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold tracking-tight">{i.customer_name ?? i.contract_number ?? i.reference ?? i.id.slice(0, 8)}</div>
                  <div className="truncate font-mono text-[11px] text-muted">{i.contract_number ?? i.reference ?? '—'} · {money(i.principal)} {t('billing.currency')}</div>
                </div>
                <StatusBadge status={i.status} />
              </div>
              <div className="mt-3"><SegmentBar paid={i.paid_count} total={i.months} tone={overdue ? 'danger' : 'ink'} /></div>
              <div className="mt-2.5 flex items-center justify-between text-[11.5px]">
                <span className="tabular-nums text-muted">{i.paid_count}/{i.months} · {t('installments.remainingShort', 'qoldi')} {money(remaining)} {t('billing.currency')}</span>
                <span className={cn('tabular-nums', overdue ? 'font-semibold text-danger' : 'text-muted')}>{shortDate(i.next_due_date)}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <InstallmentModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
