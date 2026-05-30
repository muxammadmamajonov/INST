import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { usePlatformTenants, type TenantRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { MobileHeader } from '@/components/mobile/primitives';
import { CreateTenantModal } from './_modals/CreateTenantModal';
import { TenantDetailDrawer } from './_modals/TenantDetailDrawer';

const STATUS_TABS = ['all', 'active', 'demo', 'suspended', 'blocked'] as const;
type StatusTab = (typeof STATUS_TABS)[number];
const PLAN_OPTS = ['all', 'trial', 'lite', 'pro', 'custom'] as const;
type PlanOpt = (typeof PLAN_OPTS)[number];
const DATE_OPTS = ['all', '7', '30', '90'] as const;
type DateOpt = (typeof DATE_OPTS)[number];

export default function PlatformTenantsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<StatusTab>('all');
  const [plan, setPlan] = useState<PlanOpt>('all');
  const [dateRange, setDateRange] = useState<DateOpt>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [drawerRow, setDrawerRow] = useState<TenantRow | null>(null);
  const query = usePlatformTenants({ status: tab === 'all' ? undefined : tab, limit: 100 });
  const allRows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  // Plan + date are filtered client-side on top of the server-side status query.
  const rows = useMemo(() => {
    const cutoff = dateRange === 'all' ? 0 : Date.now() - Number(dateRange) * 86400_000;
    return allRows.filter((r) => {
      if (plan !== 'all' && r.plan_code !== plan) return false;
      if (cutoff && new Date(r.created_at).getTime() < cutoff) return false;
      return true;
    });
  }, [allRows, plan, dateRange]);

  const activeFilters = (tab !== 'all' ? 1 : 0) + (plan !== 'all' ? 1 : 0) + (dateRange !== 'all' ? 1 : 0);

  const counts = useMemo(() => {
    const acc: Record<StatusTab, number> = { all: total, active: 0, demo: 0, suspended: 0, blocked: 0 };
    for (const r of allRows) acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, [allRows, total]);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.tenants').toUpperCase()}`}
          title={t('nav.tenants')}
          subtitle={t('platformTenants.subtitle', { count: total })}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setCreateOpen(true)}>
                <Plus size={16} /> {t('platformTenants.newTenant')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>

      <div className="md:hidden">
        <MobileHeader
          title={t('nav.tenants')}
          onAdd={() => setCreateOpen(true)}
          addLabel={t('platformTenants.newTenant')}
        />
      </div>

      {/* Status filter — collapsed behind a button so the list isn't crowded
          by an always-open chip row. Opens an advanced status panel. */}
      <div className="relative mb-5 flex items-center gap-2">
        <button
          onClick={() => setFilterOpen((v) => !v)}
          className={cn(
            'inline-flex h-10 items-center gap-2 rounded-pill border px-4 text-sm font-medium transition',
            activeFilters > 0
              ? 'border-ink bg-ink text-white'
              : 'border-line bg-surface text-ink-soft hover:text-ink',
          )}
        >
          <SlidersHorizontal size={15} />
          {t('common.filter')}
          {activeFilters > 0 && (
            <span className="rounded-pill bg-white/20 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
              {activeFilters}
            </span>
          )}
        </button>
        {activeFilters > 0 && (
          <button
            onClick={() => { setTab('all'); setPlan('all'); setDateRange('all'); }}
            className="text-[13px] font-medium text-muted hover:text-ink"
          >
            {t('common.reset', 'Tozalash')}
          </button>
        )}

        {filterOpen && (
          <>
            <button
              type="button"
              aria-hidden
              onClick={() => setFilterOpen(false)}
              className="fixed inset-0 z-20 cursor-default"
            />
            <div className="absolute left-0 top-12 z-30 w-72 space-y-3 rounded-card border border-line bg-surface p-3 shadow-pop">
              {/* Status */}
              <div>
                <div className="mb-1.5 px-1 text-[11px] uppercase tracking-wider text-muted">{t('platformTenants.colStatus')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_TABS.map((s) => (
                    <button key={s} onClick={() => setTab(s)}
                            className={cn('rounded-pill border px-3 py-1.5 text-[12px] transition',
                              tab === s ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-ink/5')}>
                      {s === 'all' ? t('common.all') : t(`status.${s}`)}
                      <span className={cn('ml-1.5 tabular-nums', tab === s ? 'text-white/60' : 'text-muted')}>{counts[s] ?? 0}</span>
                    </button>
                  ))}
                </div>
              </div>
              {/* Plan */}
              <div>
                <div className="mb-1.5 px-1 text-[11px] uppercase tracking-wider text-muted">{t('platformTenants.colPlan')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {PLAN_OPTS.map((p) => (
                    <button key={p} onClick={() => setPlan(p)}
                            className={cn('rounded-pill border px-3 py-1.5 text-[12px] transition',
                              plan === p ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-ink/5')}>
                      {p === 'all' ? t('common.all') : p.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              {/* Date */}
              <div>
                <div className="mb-1.5 px-1 text-[11px] uppercase tracking-wider text-muted">{t('platformTenants.filterDate', 'Qo‘shilgan sana')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {DATE_OPTS.map((d) => (
                    <button key={d} onClick={() => setDateRange(d)}
                            className={cn('rounded-pill border px-3 py-1.5 text-[12px] transition',
                              dateRange === d ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-ink/5')}>
                      {d === 'all' ? t('common.all') : t('platformTenants.lastDays', { count: Number(d), defaultValue: `${d} kun` })}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Mobile card list ─────────────────────────────────────────── */}
      <div className="md:hidden">
        {query.isLoading && <div className="rounded-card border border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!query.isLoading && rows.length === 0 && (
          <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('platformTenants.emptyTitle')}</div>
        )}
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.id}>
              <button onClick={() => setDrawerRow(r)} className="flex w-full items-center gap-3 rounded-card border border-line bg-surface p-4 text-left">
                <Avatar name={r.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{r.name}</div>
                  <div className="truncate text-[11px] text-muted">{r.slug} · {r.plan_code.toUpperCase()}</div>
                </div>
                <StatusBadge status={r.status} />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="hidden md:block card overflow-hidden p-0">
        <div className="hidden grid-cols-[1.4fr_120px_100px_140px_140px_140px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid">
          <span>{t('platformTenants.colBusiness')}</span>
          <span>{t('platformTenants.colStatus')}</span>
          <span>{t('platformTenants.colPlan')}</span>
          <span>{t('platformTenants.colLocale')}</span>
          <span>{t('platformTenants.colPhone')}</span>
          <span>{t('platformTenants.colCreated')}</span>
        </div>

        {query.isLoading && (
          <div className="px-6 py-12 text-center text-sm text-muted">{t('common.loading')}</div>
        )}

        {query.isError && (
          <div className="px-6 py-12 text-center text-sm text-danger">
            {t('common.errorLoading')} · {(query.error as Error)?.message}
          </div>
        )}

        {!query.isLoading && rows.length === 0 && (
          <div className="px-6 py-16 text-center">
            <div className="kicker">{t('platformTenants.emptyKicker')}</div>
            <h3 className="mt-2 text-lg font-semibold">{t('platformTenants.emptyTitle')}</h3>
            <p className="mt-2 text-sm text-muted max-w-md mx-auto">{t('platformTenants.emptyBody')}</p>
          </div>
        )}

        <ul>
          {rows.map((r) => (
            <li key={r.id}>
              <button
                onClick={() => setDrawerRow(r)}
                className="w-full text-left grid grid-cols-[1fr_auto] gap-4 border-b border-line px-5 py-4 last:border-0 hover:bg-cream md:grid-cols-[1.4fr_120px_100px_140px_140px_140px] md:items-center"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={r.name} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{r.name}</div>
                    <div className="truncate text-[12px] text-muted">{r.slug}</div>
                  </div>
                </div>
                <div className="text-right md:text-left"><StatusBadge status={r.status} /></div>
                <div className="hidden text-sm text-ink-soft md:block">{r.plan_code.toUpperCase()}</div>
                <div className="hidden text-sm text-ink-soft md:block">{r.locale.toUpperCase()}</div>
                <div className="hidden text-sm text-ink-soft md:block">{r.contact_phone ?? '—'}</div>
                <div className="hidden text-sm tabular-nums text-muted md:block">{shortDate(r.created_at)}</div>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <CreateTenantModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <TenantDetailDrawer tenant={drawerRow} onClose={() => setDrawerRow(null)} />
    </>
  );
}
