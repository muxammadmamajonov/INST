import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Filter, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { usePlatformTenants, type TenantRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { CreateTenantModal } from './_modals/CreateTenantModal';
import { TenantDetailDrawer } from './_modals/TenantDetailDrawer';

const STATUS_TABS = ['all', 'active', 'demo', 'suspended', 'blocked'] as const;
type StatusTab = (typeof STATUS_TABS)[number];

export default function PlatformTenantsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<StatusTab>('all');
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
      <PageHeader
        kicker={`PLATFORM · ${t('nav.tenants').toUpperCase()}`}
        title={t('nav.tenants')}
        subtitle={t('platformTenants.subtitle', { count: total })}
        actions={
          <DesktopActionBar>
            <Button variant="outline" size="md"><Download size={16} /> {t('common.export')}</Button>
            <Button variant="primary" size="md" onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> {t('platformTenants.newTenant')}
            </Button>
          </DesktopActionBar>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {STATUS_TABS.map((s) => (
          <button
            key={s}
            onClick={() => setTab(s)}
            className={cn(
              'h-9 rounded-pill border px-4 text-sm font-medium transition',
              tab === s ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-soft hover:text-ink',
            )}
          >
            {s === 'all' ? t('common.all') : t(`status.${s}`)}
            <span className="ml-2 text-[11px] tabular-nums opacity-70">{counts[s] ?? 0}</span>
          </button>
        ))}
        <button className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-pill border border-line bg-surface px-3 text-sm text-ink-soft hover:text-ink">
          <Filter size={14} /> {t('platformTenants.filter')}
        </button>
      </div>

      <div className="card overflow-hidden p-0">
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
