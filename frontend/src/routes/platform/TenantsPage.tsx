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

export default function PlatformTenantsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<StatusTab>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [drawerRow, setDrawerRow] = useState<TenantRow | null>(null);
  const query = usePlatformTenants({ status: tab === 'all' ? undefined : tab, limit: 100 });
  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  const counts = useMemo(() => {
    const acc: Record<StatusTab, number> = { all: total, active: 0, demo: 0, suspended: 0, blocked: 0 };
    for (const r of rows) acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, [rows, total]);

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
      <div className="relative mb-5 w-fit">
        <button
          onClick={() => setFilterOpen((v) => !v)}
          className={cn(
            'inline-flex h-10 items-center gap-2 rounded-pill border px-4 text-sm font-medium transition',
            tab !== 'all'
              ? 'border-ink bg-ink text-white'
              : 'border-line bg-surface text-ink-soft hover:text-ink',
          )}
        >
          <SlidersHorizontal size={15} />
          {t('common.filter')}
          {tab !== 'all' && (
            <span className="rounded-pill bg-white/20 px-2 py-0.5 text-[11px] font-semibold">
              {t(`status.${tab}`)}
            </span>
          )}
        </button>

        {filterOpen && (
          <>
            <button
              type="button"
              aria-hidden
              onClick={() => setFilterOpen(false)}
              className="fixed inset-0 z-20 cursor-default"
            />
            <div className="absolute left-0 z-30 mt-2 w-60 rounded-card border border-line bg-surface p-2 shadow-pop">
              <div className="px-2 py-1.5 text-[11px] uppercase tracking-wider text-muted">
                {t('platformTenants.colStatus')}
              </div>
              {STATUS_TABS.map((s) => (
                <button
                  key={s}
                  onClick={() => { setTab(s); setFilterOpen(false); }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition',
                    tab === s ? 'bg-ink text-white' : 'text-ink-soft hover:bg-ink/5',
                  )}
                >
                  <span>{s === 'all' ? t('common.all') : t(`status.${s}`)}</span>
                  <span className={cn('text-[11px] tabular-nums', tab === s ? 'text-white/70' : 'text-muted')}>
                    {counts[s] ?? 0}
                  </span>
                </button>
              ))}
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
