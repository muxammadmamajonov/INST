import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, FileText } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { useTenantOverview, useTenantPayments, useLowStock, type TenantOverview } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { StatusBadge } from '@/components/ui/Badge';
import { InstallmentModal } from './_modals/InstallmentModal';

export default function TenantOverviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { locale } = useParams();
  const overview = useTenantOverview();
  const payments = useTenantPayments();
  const lowStock = useLowStock();
  const o = overview.data;
  const [open, setOpen] = useState(false);

  // Real income trend from the last 14 days of payments (sum by day) — beats
  // the old empty placeholder card. Falls back to a zero-state when no data.
  const incomeSeries = useMemo(() => {
    const items = payments.data?.items ?? [];
    const today = new Date();
    const buckets = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      buckets.set(d.toISOString().slice(0, 10), 0);
    }
    for (const p of items) {
      const key = (p.created_at ?? '').slice(0, 10);
      if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + (p.amount ?? 0));
    }
    return [...buckets.entries()].map(([k, v]) => ({ x: shortDate(k), y: v }));
  }, [payments.data]);
  const hasIncome = incomeSeries.some((p) => p.y > 0);

  const statusSlices = [
    { key: 'active',    label: t('status.active'),    value: o?.installments_by_status.active ?? 0,    color: '#2f8a5b' },
    { key: 'overdue',   label: t('status.overdue'),   value: o?.installments_by_status.overdue ?? 0,   color: '#e07347' },
    { key: 'completed', label: t('status.completed'), value: o?.installments_by_status.completed ?? 0, color: '#1c1f29' },
  ];
  const total = statusSlices.reduce((a, s) => a + s.value, 0);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${(o?.tenant.name ?? t('nav.overview')).toUpperCase()}`}
          title={t('nav.overview')}
          subtitle={t('tenantOverview.subtitle', { count: total })}
          actions={
            <DesktopActionBar>
              <Button variant="outline" size="md" onClick={() => navigate(`/${locale ?? 'uz'}/tenant/reports`)}>
                <FileText size={16} /> {t('common.report')}
              </Button>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> {t('common.newInstallment')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>

      {/* ── Mobile hero (mockup-style) ──────────────────────────────── */}
      <MobileOverview o={o} onAdd={() => setOpen(true)} />

      {/* Mobile-only actionable alerts: low stock (the owner's on-the-go nudge). */}
      {(lowStock.data?.length ?? 0) > 0 && (
        <button
          onClick={() => navigate(`/${locale ?? 'uz'}/tenant/products`)}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-card border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-left md:hidden"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-kicker text-danger/80">{t('stock.lowTitle', 'Past qoldiq')}</div>
            <div className="mt-0.5 truncate text-sm font-semibold text-danger">
              {t('stock.lowCount', { count: lowStock.data!.length, defaultValue: '{{count}} ta mahsulot kam qoldi' })}
            </div>
          </div>
          <span className="shrink-0 text-[12px] font-semibold text-danger">{t('platformOverview.review', 'Ko\'rib chiqish')} ›</span>
        </button>
      )}

      <section className="hidden grid-cols-1 gap-4 sm:grid-cols-2 md:grid xl:grid-cols-4">
        <KpiCard label={t('tenantOverview.kpiDebt')}    value={o?.debt_total_uzs ?? 0}  unit={t('billing.currency')} hint={t('tenantOverview.kpiDebtHint')} />
        <KpiCard label={t('tenantOverview.kpiOverdue')} value={o?.overdue_uzs ?? 0}     unit={t('billing.currency')} tone="danger" />
        <KpiCard label={t('tenantOverview.kpiDueToday')} value={o?.due_today_uzs ?? 0}  unit={t('billing.currency')} tone="warn" />
        <KpiCard label={t('tenantOverview.kpiPending')} value={o?.pending_receipts ?? 0}                              tone="accent" />
      </section>

      <section className="mt-6 hidden grid-cols-1 gap-4 md:grid xl:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-4 text-base font-semibold">{t('tenantOverview.incomeChart')}</h3>
          {hasIncome
            ? <Spark data={incomeSeries} />
            : <div className="grid h-[200px] place-items-center rounded-xl border border-dashed border-line text-center text-sm text-muted">
                {t('tenantOverview.incomeChartNote')}
              </div>}
        </div>
        <div className="card p-5">
          <h3 className="mb-4 text-base font-semibold">{t('tenantOverview.byStatus')}</h3>
          <Donut slices={statusSlices} total={total} totalLabel="total" />
        </div>
      </section>

      <section className="mt-6 hidden md:block card p-0 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <h3 className="text-base font-semibold">{t('tenantOverview.recentPayments')}</h3>
          <span className="text-[11px] uppercase tracking-wider text-muted">{t('tenantOverview.recentPaymentsHint')}</span>
        </div>
        {payments.isLoading && <div className="px-6 py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!payments.isLoading && (payments.data?.items.length ?? 0) === 0 && (
          <div className="px-6 py-10 text-center text-sm text-muted">{t('tenantOverview.noRecentPayments')}</div>
        )}
        <ul>
          {payments.data?.items.slice(0, 5).map((p) => (
            <li key={p.id} className="grid grid-cols-[1fr_120px_100px_80px] gap-4 border-b border-line px-5 py-3 last:border-0 text-sm">
              <span className="truncate"><span className="font-medium">{p.customer_name ?? '—'}</span> <span className="text-muted">· {p.method.toUpperCase()}</span></span>
              <span className="tabular-nums text-right">{money(p.amount)} {t('billing.currency')}</span>
              <StatusBadge status={p.status} />
              <span className="text-muted text-right tabular-nums">{shortDate(p.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>

      {(lowStock.data?.length ?? 0) > 0 && (
        <section className="mt-6 hidden md:block card p-0 overflow-hidden border-danger/30">
          <div className="flex items-center justify-between px-5 py-4 border-b border-line">
            <h3 className="text-base font-semibold text-danger">
              {t('stock.lowTitle', 'Past qoldiq')} · {lowStock.data!.length}
            </h3>
            <span className="text-[11px] uppercase tracking-wider text-muted">
              {t('stock.lowHint', 'Min chegaraga teng yoki past')}
            </span>
          </div>
          <ul>
            {lowStock.data!.slice(0, 6).map((p) => (
              <li key={p.id} className="grid grid-cols-[1fr_100px_100px] gap-4 border-b border-line px-5 py-3 last:border-0 text-sm">
                <span className="truncate">{p.name_uz}{p.sku ? ` · ${p.sku}` : ''}</span>
                <span className="text-right tabular-nums">{t('products.stockShort')}: {p.stock ?? 0}</span>
                <span className="text-muted text-right tabular-nums">min: {p.min_stock_level ?? 0}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <InstallmentModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Phone-width overview — dark outstanding hero + 2×2 stat grid (mockup-style). */
function MobileOverview({ o, onAdd }: { o?: TenantOverview; onAdd: () => void }) {
  const { t } = useTranslation();
  const byStatus = o?.installments_by_status ?? {};
  return (
    <div className="md:hidden">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-[12px] text-muted">{o?.tenant.name ?? '—'}</div>
          <div className="text-2xl font-semibold tracking-tight">{t('tenantOverview.today', 'Bugun')}</div>
        </div>
        <button
          onClick={onAdd}
          className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-white shadow-pop"
          aria-label={t('common.newInstallment')}
        >
          <Plus size={20} />
        </button>
      </div>

      <div className="rounded-card bg-ink p-6 text-white">
        <div className="text-[11px] font-medium uppercase tracking-kicker text-white/55">
          {t('tenantOverview.kpiDebt')}
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5 font-mono leading-none">
          <span className="text-[32px] font-semibold tabular-nums tracking-tight">{money(o?.debt_total_uzs ?? 0)}</span>
          <span className="text-[13px] text-white/55">{t('billing.currency')}</span>
        </div>
        <div className="mt-4 flex items-stretch gap-5 text-[11px]">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-white/45">{t('tenantOverview.kpiDueToday')}</div>
            <div className="mt-1 font-mono text-[14px] tabular-nums">{money(o?.due_today_uzs ?? 0)}</div>
          </div>
          <div className="w-px bg-white/12" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-white/45">{t('tenantOverview.kpiOverdue')}</div>
            <div className="mt-1 font-mono text-[14px] tabular-nums text-[color:var(--c-accent)]">{money(o?.overdue_uzs ?? 0)}</div>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <MStat dot="bg-danger"  label={t('tenantOverview.kpiOverdue')}  value={money(o?.overdue_uzs ?? 0)} />
        <MStat dot="bg-warn"    label={t('tenantOverview.kpiPending')}  value={String(o?.pending_receipts ?? 0)} sub={t('tenantOverview.kpiPendingHint', 'tekshirilmoqda')} />
        <MStat dot="bg-ink"     label={t('status.active')}             value={String(byStatus.active ?? 0)} />
        <MStat dot="bg-success" label={t('status.completed')}          value={String(byStatus.completed ?? 0)} />
      </div>
    </div>
  );
}

function MStat({ dot, label, value, sub }: { dot: string; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-center gap-1.5">
        <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />
        <span className="text-[11px] text-muted">{label}</span>
      </div>
      <div className="mt-1.5 font-mono text-[18px] font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-[10.5px] text-muted">{sub}</div>}
    </div>
  );
}
