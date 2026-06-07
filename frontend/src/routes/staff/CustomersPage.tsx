import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SearchInput } from '@/components/ui/SearchInput';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ListError } from '@/components/ui/ListError';
import {
  FilterButton, FilterDrawer, RadioGroup, DateRangeGroup,
  matchesDatePreset, type DatePreset,
} from '@/components/ui/FilterDrawer';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { MobileHeader } from '@/components/mobile/primitives';
import { useTenantCustomers, type CustomerRow } from '@/lib/queries';
import { shortDate, money } from '@/lib/format';

type StatusFilter = '' | 'pending' | 'active' | 'blocked';

/** Staff (sales) — read-only customer lookup. Creating/approving/deleting is
 *  owner/manager-only on the backend, so the detail popup is view-only. */
export default function StaffCustomersPage() {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [detail, setDetail] = useState<CustomerRow | null>(null);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => { const id = setTimeout(() => setDebouncedQ(q.trim()), 250); return () => clearTimeout(id); }, [q]);

  const query = useTenantCustomers({
    ...(statusFilter ? { status_filter: statusFilter } : {}),
    ...(debouncedQ ? { q: debouncedQ } : {}),
  });
  const serverRows = useMemo(() => query.data?.items ?? [], [query.data]);
  const rows = useMemo(() => serverRows.filter((c) => matchesDatePreset(c.created_at, datePreset)), [serverRows, datePreset]);
  const activeFilters = (statusFilter ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);
  const passport = (c: CustomerRow) => [c.passport_series, c.passport_number].filter(Boolean).join(' ') || c.passport_id || null;

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.customers').toUpperCase()}`}
          title={t('nav.customers')}
          subtitle={t('customers.subtitle', { count: query.data?.total ?? 0 })}
          actions={<DesktopActionBar />}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.customers')} subtitle={t('customers.subtitle', { count: query.data?.total ?? 0 })} />
      </div>

      <div className="mb-4 flex items-center gap-2">
        <SearchInput value={q} onChange={setQ} className="flex-1"
          placeholder={t('customers.searchPh', { defaultValue: 'Ism, telefon, passport yoki JSHSHIR…' })} />
        <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
      </div>

      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        onClear={() => { setStatusFilter(''); setDatePreset('all'); }}>
        <RadioGroup<StatusFilter>
          label={t('customers.colStatus', 'Holat')}
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: '', label: t('common.all', 'Hammasi') },
            { value: 'pending', label: t('status.pending', 'Kutilmoqda') },
            { value: 'active', label: t('status.active', 'Faol') },
            { value: 'blocked', label: t('status.blocked', 'Bloklangan') },
          ]}
        />
        <DateRangeGroup value={datePreset} onChange={setDatePreset} />
      </FilterDrawer>

      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <ListError onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <div className="card px-6 py-12 text-center text-sm text-muted">{debouncedQ || activeFilters ? t('common.noResults', 'Topilmadi') : t('customers.emptyTitle')}</div>
      ) : (
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id}>
              <RowCard
                initial={c.full_name}
                title={c.full_name}
                subtitle={[c.phone, passport(c), c.jshshir].filter(Boolean).join(' · ') || '—'}
                leftBadge={<StatusBadge status={c.status} />}
                trailing={<span className="hidden text-[12px] tabular-nums text-muted sm:block">{shortDate(c.created_at)}</span>}
                onClick={() => setDetail(c)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.full_name ?? ''}
        subtitle={detail ? <StatusBadge status={detail.status} /> : undefined}
      >
        {detail && (
          <DefList>
            <DefRow label={<span className="inline-flex items-center gap-2"><Avatar name={detail.full_name} size="sm" /> {t('customers.fullName', 'F.I.Sh.')}</span>}>{detail.full_name}</DefRow>
            <DefRow label={t('customers.phone', 'Telefon')}><a href={`tel:${detail.phone}`} className="text-accent hover:underline">{detail.phone}</a></DefRow>
            <DefRow label={t('customers.secondaryPhone', "Qo'shimcha telefon")}>{detail.secondary_phone}</DefRow>
            <DefRow label={t('customers.passport', 'Passport')}>{passport(detail)}</DefRow>
            <DefRow label="JSHSHIR">{detail.jshshir}</DefRow>
            <DefRow label={t('customers.address', 'Manzil')}>{detail.address}</DefRow>
            <DefRow label={t('customers.employmentPlace', 'Ish joyi')}>{detail.employment_place}</DefRow>
            <DefRow label={t('customers.monthlyIncome', 'Oylik daromad')}>{detail.monthly_income ? money(detail.monthly_income) : null}</DefRow>
            <DefRow label={t('customers.colJoined', 'Qo‘shildi')}>{shortDate(detail.created_at)}</DefRow>
          </DefList>
        )}
      </DetailModal>
    </>
  );
}
