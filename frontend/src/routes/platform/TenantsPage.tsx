import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SearchInput } from '@/components/ui/SearchInput';
import { SkeletonList } from '@/components/ui/Skeleton';
import {
  FilterButton, FilterDrawer, RadioGroup, DateRangeGroup,
  matchesDatePreset, type DatePreset,
} from '@/components/ui/FilterDrawer';
import { usePlatformOverview, usePlatformTenants, type TenantRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { CreateTenantModal } from './_modals/CreateTenantModal';
import { TenantDetailDrawer } from './_modals/TenantDetailDrawer';

const STATUS_TABS = ['all', 'active', 'demo', 'suspended', 'blocked'] as const;
type StatusTab = (typeof STATUS_TABS)[number];
const PLAN_OPTS = ['all', 'trial', 'lite', 'pro', 'custom'] as const;
type PlanOpt = (typeof PLAN_OPTS)[number];

export default function PlatformTenantsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<StatusTab>('all');
  const [plan, setPlan] = useState<PlanOpt>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [drawerRow, setDrawerRow] = useState<TenantRow | null>(null);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => { const id = setTimeout(() => setDebouncedQ(q.trim().toLowerCase()), 250); return () => clearTimeout(id); }, [q]);

  const query = usePlatformTenants({ status: tab === 'all' ? undefined : tab, limit: 200 });
  const allRows = useMemo(() => query.data?.items ?? [], [query.data]);
  const total = query.data?.total ?? 0;

  // Plan + date + search are refined client-side on top of the server status query.
  const rows = useMemo(() => allRows.filter((r) => {
    if (plan !== 'all' && r.plan_code !== plan) return false;
    if (!matchesDatePreset(r.created_at, datePreset)) return false;
    if (debouncedQ && !(`${r.name} ${r.slug} ${r.contact_phone ?? ''}`.toLowerCase().includes(debouncedQ))) return false;
    return true;
  }), [allRows, plan, datePreset, debouncedQ]);

  const activeFilters = (tab !== 'all' ? 1 : 0) + (plan !== 'all' ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);
  // (#480) TRUE per-status counts from the server aggregate — never derived from
  // the loaded (≤200) page, which silently undercounts once the list truncates.
  const ov = usePlatformOverview();
  const counts = useMemo<Record<StatusTab, number>>(() => {
    const b = ov.data?.tenants_by_status;
    if (b) return { all: ov.data!.tenants_total, active: b.active, demo: b.demo, suspended: b.suspended, blocked: b.blocked };
    // Aggregate not loaded yet → best-effort from loaded rows (may undercount).
    const acc: Record<StatusTab, number> = { all: total, active: 0, demo: 0, suspended: 0, blocked: 0 };
    for (const r of allRows) acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, [ov.data, allRows, total]);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.tenants').toUpperCase()}`}
          title={t('nav.tenants')}
          subtitle={t('platformTenants.subtitle', { count: total })}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.tenants')} onAdd={() => setCreateOpen(true)} addLabel={t('platformTenants.newTenant')} />
      </div>

      {/* #40: search + filter + New on one row (button no longer dangling below the title). */}
      <div className="mb-4 flex items-center gap-2">
        <SearchInput value={q} onChange={setQ} className="flex-1"
          placeholder={t('platformTenants.searchPh', { defaultValue: 'Nomi, slug yoki telefon…' })} />
        <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
        <Button variant="primary" size="md" onClick={() => setCreateOpen(true)} className="hidden md:inline-flex">
          <Plus size={16} /> {t('platformTenants.newTenant')}
        </Button>
      </div>

      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        onClear={() => { setTab('all'); setPlan('all'); setDatePreset('all'); }}>
        <RadioGroup<StatusTab>
          label={t('platformTenants.colStatus', 'Holat')}
          value={tab}
          onChange={setTab}
          options={STATUS_TABS.map((s) => ({ value: s, label: s === 'all' ? t('common.all') : t(`status.${s}`), count: counts[s] }))}
        />
        <RadioGroup<PlanOpt>
          label={t('platformTenants.colPlan', 'Tarif')}
          value={plan}
          onChange={setPlan}
          options={PLAN_OPTS.map((p) => ({ value: p, label: p === 'all' ? t('common.all') : p.toUpperCase() }))}
        />
        <DateRangeGroup value={datePreset} onChange={setDatePreset} />
      </FilterDrawer>

      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <div className="card px-6 py-12 text-center text-sm text-danger">{t('common.errorLoading')} · {(query.error as Error)?.message}</div>
      ) : rows.length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <div className="kicker">{t('platformTenants.emptyKicker')}</div>
          <h3 className="mt-2 text-lg font-semibold">{debouncedQ || activeFilters ? t('common.noResults', 'Topilmadi') : t('platformTenants.emptyTitle')}</h3>
          {!debouncedQ && !activeFilters && <p className="mt-2 text-sm text-muted max-w-md mx-auto">{t('platformTenants.emptyBody')}</p>}
          {(debouncedQ || activeFilters) && allRows.length < total && (
            <p className="mt-2 text-sm text-muted max-w-md mx-auto">
              {t('platformTenants.searchTruncatedHint', { shown: allRows.length, total, defaultValue: "Qidiruv faqat yuklangan {{shown}}/{{total}} tenantni qamraydi — topilmasa, holat bo'yicha filtrlang." })}
            </p>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {allRows.length < total && (
            <li>
              <div className="card px-4 py-3 text-center text-sm text-muted">
                {t('platformTenants.truncatedNote', { shown: allRows.length, total, defaultValue: 'Faqat {{total}} dan {{shown}} tasi yuklandi — filtr/qidiruv yuklangan ro\'yxatga ta\'sir qiladi.' })}
              </div>
            </li>
          )}
          {rows.map((r) => (
            <li key={r.id}>
              <RowCard
                initial={r.name}
                title={r.name}
                subtitle={`${r.slug} · ${r.plan_code.toUpperCase()} · ${r.locale.toUpperCase()}`}
                leftBadge={<StatusBadge status={r.status} />}
                trailing={<span className="hidden text-[12px] tabular-nums text-muted sm:block">{shortDate(r.created_at)}</span>}
                onClick={() => setDrawerRow(r)}
              />
            </li>
          ))}
        </ul>
      )}

      <CreateTenantModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <TenantDetailDrawer tenant={drawerRow} onClose={() => setDrawerRow(null)} />
    </>
  );
}
