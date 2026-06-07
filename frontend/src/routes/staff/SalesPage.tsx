import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ListError } from '@/components/ui/ListError';
import { SearchInput } from '@/components/ui/SearchInput';
import {
  FilterButton, FilterDrawer, RadioGroup, DateRangeGroup,
  matchesDatePreset, type DatePreset,
} from '@/components/ui/FilterDrawer';
import { MobileHeader } from '@/components/mobile/primitives';
import { useTenantInstallments } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { InstallmentModal } from '../tenant/_modals/InstallmentModal';
import { InstallmentDetailModal } from '../tenant/InstallmentsPage';

type StatusFilter = 'all' | 'active' | 'overdue' | 'completed';

/** Staff (sales) — view installments + create new sales. Row → detail popup
 *  (record-payment is enabled for sales; lifecycle/delete stays owner-only). */
export default function StaffSalesPage() {
  const { t } = useTranslation();
  const query = useTenantInstallments();
  const rows = useMemo(() => query.data?.items ?? [], [query.data]);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => { const id = setTimeout(() => setDebouncedQ(q.trim()), 250); return () => clearTimeout(id); }, [q]);

  const counts: Record<StatusFilter, number> = {
    all: rows.length,
    active: rows.filter((r) => r.status === 'active').length,
    overdue: rows.filter((r) => r.status === 'overdue').length,
    completed: rows.filter((r) => r.status === 'completed').length,
  };
  const ql = debouncedQ.toLowerCase();
  const shown = useMemo(() => rows
    .filter((r) => filter === 'all' || r.status === filter)
    .filter((r) => matchesDatePreset(r.start_date, datePreset))
    .filter((r) => !ql
      || (r.customer_name ?? '').toLowerCase().includes(ql)
      || (r.contract_number ?? '').toLowerCase().includes(ql)
      || (r.reference ?? '').toLowerCase().includes(ql)), [rows, filter, datePreset, ql]);
  const activeFilters = (filter !== 'all' ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);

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

      <div className="mb-4 flex items-center gap-2">
        <SearchInput value={q} onChange={setQ} className="flex-1" placeholder={t('installments.searchPh', { defaultValue: 'Mijoz yoki shartnoma…' })} />
        <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
      </div>

      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        onClear={() => { setFilter('all'); setDatePreset('all'); }}>
        <RadioGroup<StatusFilter>
          label={t('installments.colStatus', 'Holat')}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('common.all', 'Hammasi'), count: counts.all },
            { value: 'active', label: t('status.active'), count: counts.active },
            { value: 'overdue', label: t('status.overdue'), count: counts.overdue },
            { value: 'completed', label: t('status.completed'), count: counts.completed },
          ]}
        />
        <DateRangeGroup value={datePreset} onChange={setDatePreset} />
      </FilterDrawer>

      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <ListError onRetry={() => query.refetch()} />
      ) : shown.length === 0 ? (
        <div className="card px-6 py-12 text-center text-sm text-muted">{debouncedQ || activeFilters ? t('common.noResults', 'Topilmadi') : t('installments.emptyTitle')}</div>
      ) : (
        <ul className="space-y-2">
          {shown.map((i) => {
            const remaining = Math.max(0, i.principal - i.paid_amount);
            return (
              <li key={i.id}>
                <RowCard
                  initial={i.customer_name ?? i.contract_number ?? '#'}
                  title={i.customer_name ?? (i.contract_number ?? i.reference ?? i.id.slice(0, 8))}
                  subtitle={`${i.contract_number ?? i.reference ?? i.id.slice(0, 8)} · ${i.paid_count}/${i.months} · ${t('installments.remainingShort', 'qoldi')} ${money(remaining)}`}
                  leftBadge={<StatusBadge status={i.status} />}
                  trailing={<span className="hidden text-[12px] tabular-nums text-muted sm:block">{shortDate(i.next_due_date)}</span>}
                  onClick={() => setDetailId(i.id)}
                />
              </li>
            );
          })}
        </ul>
      )}

      <InstallmentModal open={open} onClose={() => setOpen(false)} />
      <InstallmentDetailModal id={detailId} onClose={() => setDetailId(null)} />
    </>
  );
}
