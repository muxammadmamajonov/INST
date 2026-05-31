import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { MobileHeader, FilterMenu } from '@/components/mobile/primitives';
import { useTenantCustomers } from '@/lib/queries';
import { shortDate } from '@/lib/format';

type StatusFilter = '' | 'pending' | 'active' | 'blocked';

/** Staff (sales) — read-only customer lookup. Creating/approving/deleting
 *  customers is owner/manager-only on the backend, so this is view + search. */
export default function StaffCustomersPage() {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => clearTimeout(id);
  }, [q]);
  const query = useTenantCustomers({
    ...(statusFilter ? { status_filter: statusFilter } : {}),
    ...(debouncedQ ? { q: debouncedQ } : {}),
  });
  const rows = query.data?.items ?? [];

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

      <div className="mb-3">
        <SearchInput value={q} onChange={setQ} placeholder={t('customers.searchPh', { defaultValue: 'Ism yoki telefon…' })} />
      </div>

      <FilterMenu
        value={statusFilter}
        onChange={setStatusFilter}
        label={t('common.filter')}
        options={[
          { key: '',        label: t('customers.filterAll',     { defaultValue: 'Hammasi' }) },
          { key: 'pending', label: t('customers.filterPending', { defaultValue: 'Tasdiqlash kutilmoqda' }) },
          { key: 'active',  label: t('customers.filterActive',  { defaultValue: 'Faol' }) },
          { key: 'blocked', label: t('customers.filterBlocked', { defaultValue: 'Bloklangan' }) },
        ]}
      />

      {query.isLoading && <div className="card p-10 text-center text-sm text-muted">{t('common.loading')}</div>}
      {!query.isLoading && rows.length === 0 && (
        <div className="card px-6 py-12 text-center text-sm text-muted">{t('customers.emptyTitle')}</div>
      )}

      <ul className="space-y-2.5 md:card md:space-y-0 md:overflow-hidden md:p-0">
        {rows.map((c) => (
          <li key={c.id}
              className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 md:rounded-none md:border-x-0 md:border-t-0 md:bg-transparent md:px-5">
            <Avatar name={c.full_name} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{c.full_name}</div>
              <div className="truncate text-[12px] text-muted">
                <a href={`tel:${c.phone}`} className="text-accent hover:underline">{c.phone}</a>{c.address ? ` · ${c.address}` : ''}
              </div>
            </div>
            <div className="hidden text-sm tabular-nums text-muted md:block">{shortDate(c.created_at)}</div>
            <StatusBadge status={c.status} />
          </li>
        ))}
      </ul>
    </>
  );
}
