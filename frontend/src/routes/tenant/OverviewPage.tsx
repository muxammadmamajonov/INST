import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Plus, FileText } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { SkeletonKpis } from '@/components/ui/Skeleton';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { useTenantOverview, useTenantPayments, useTenantInstallments, type TenantOverview } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { StatusBadge } from '@/components/ui/Badge';
import { InstallmentModal } from './_modals/InstallmentModal';
import { InstallmentDetailModal } from './InstallmentsPage';

export default function TenantOverviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { locale } = useParams();
  const overview = useTenantOverview();
  const payments = useTenantPayments();
  const o = overview.data;
  const [open, setOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  // "Needs attention" queue: contracts due today or overdue, one tap to act.
  const installmentsQ = useTenantInstallments();
  const endOfToday = new Date(); endOfToday.setHours(23, 59, 59, 999);
  const needsAttention = (installmentsQ.data?.items ?? [])
    .filter((r) => r.status === 'overdue'
      || (r.status === 'active' && !!r.next_due_date && new Date(r.next_due_date) <= endOfToday))
    .sort((a, b) => {
      const ao = a.status === 'overdue' ? 0 : 1;
      const bo = b.status === 'overdue' ? 0 : 1;
      if (ao !== bo) return ao - bo;
      return (a.next_due_date ?? '9999').localeCompare(b.next_due_date ?? '9999');
    })
    .slice(0, 8);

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
      {overview.isError && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-card border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
          <span>{t('common.loadFailed')}</span>
          <button onClick={() => overview.refetch()} className="shrink-0 rounded-lg border border-danger/30 px-2.5 py-1 text-[13px] font-medium hover:bg-danger/10">{t('common.retry')}</button>
        </div>
      )}

      <MobileOverview o={o} loading={overview.isLoading} />

      {overview.isLoading ? (
        <div className="hidden md:block"><SkeletonKpis count={4} /></div>
      ) : (
      <section className={cn('hidden grid-cols-1 gap-4 sm:grid-cols-2 md:grid',
                             (o?.pending_receipts ?? 0) > 0 ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
        <KpiCard label={t('tenantOverview.kpiDebt')}    value={o?.debt_total_uzs ?? 0}  unit={t('billing.currency')} hint={t('tenantOverview.kpiDebtHint')} />
        <button type="button" onClick={() => navigate(`/${locale ?? 'uz'}/tenant/installments?status=overdue`)} className="text-left transition hover:opacity-80">
          <KpiCard label={t('tenantOverview.kpiOverdue')} value={o?.overdue_uzs ?? 0}     unit={t('billing.currency')} tone="danger" />
        </button>
        <button type="button" onClick={() => navigate(`/${locale ?? 'uz'}/tenant/installments?status=active`)} className="text-left transition hover:opacity-80">
          <KpiCard label={t('tenantOverview.kpiDueToday')} value={o?.due_today_uzs ?? 0}  unit={t('billing.currency')} tone="warn" />
        </button>
        {/* #26: hide the "waiting for confirmation" tile when nothing is pending. */}
        {(o?.pending_receipts ?? 0) > 0 && (
          <KpiCard label={t('tenantOverview.kpiPending')} value={o?.pending_receipts ?? 0} tone="accent" />
        )}
      </section>
      )}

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

      {/* ── Needs attention: due today + overdue — one tap to act ───── */}
      <section className="mt-6 hidden md:block card p-0 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <h3 className="text-base font-semibold">{t('tenantOverview.needsAttention', { defaultValue: "E'tibor talab qiladi" })}</h3>
          <button type="button" onClick={() => navigate(`/${locale ?? 'uz'}/tenant/installments?status=overdue`)}
                  className="text-[12px] font-medium text-accent hover:underline">{t('common.viewAll', { defaultValue: 'Hammasi' })}</button>
        </div>
        {installmentsQ.isLoading && <div className="px-6 py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!installmentsQ.isLoading && needsAttention.length === 0 && (
          <div className="px-6 py-10 text-center text-sm text-muted">{t('tenantOverview.allClear', { defaultValue: "Bugun muddati o'tgan to'lov yo'q" })}</div>
        )}
        <ul>
          {needsAttention.map((i) => {
            const od = i.status === 'overdue' && i.next_due_date
              ? Math.max(0, Math.floor((Date.now() - new Date(i.next_due_date).getTime()) / 86_400_000)) : 0;
            return (
              <li key={i.id}>
                <button type="button" onClick={() => setDetailId(i.id)}
                        className="flex w-full items-center gap-4 border-b border-line px-5 py-3 text-left text-sm transition last:border-0 hover:bg-cream">
                  <span className="min-w-0 flex-1 truncate font-medium">{i.customer_name ?? i.contract_number ?? i.id.slice(0, 8)}</span>
                  <span className="tabular-nums text-muted">{money(i.monthly_amount)} {t('billing.currency')}</span>
                  <StatusBadge status={i.status} />
                  <span className="w-[110px] text-right tabular-nums text-[12px] text-muted">
                    {shortDate(i.next_due_date)}
                    {od > 0 && <span className="block font-medium text-[color:var(--c-danger-strong)]">{t('installments.overdueDays', { n: od, defaultValue: `${od} kun` })}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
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

      <InstallmentModal open={open} onClose={() => setOpen(false)} />
      <InstallmentDetailModal id={detailId} onClose={() => setDetailId(null)} />
    </>
  );
}

/** Phone-width overview — dark outstanding hero + 2×2 stat grid (mockup-style). */
function MobileOverview({ o, loading }: { o?: TenantOverview; loading?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { locale } = useParams();
  const byStatus = o?.installments_by_status ?? {};
  if (loading) {
    return (
      <div className="md:hidden">
        <div className="mb-4">
          <div className="text-[12px] text-muted">—</div>
          <div className="text-2xl font-semibold tracking-tight">{t('tenantOverview.today', 'Bugun')}</div>
        </div>
        <SkeletonKpis count={2} />
      </div>
    );
  }
  return (
    <div className="md:hidden">
      <div className="mb-4">
        <div className="text-[12px] text-muted">{o?.tenant.name ?? '—'}</div>
        <div className="text-2xl font-semibold tracking-tight">{t('tenantOverview.today', 'Bugun')}</div>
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
        <button type="button" className="text-left" onClick={() => navigate(`/${locale ?? 'uz'}/tenant/installments?status=overdue`)}>
          <MStat dot="bg-danger"  label={t('tenantOverview.kpiOverdue')}  value={money(o?.overdue_uzs ?? 0)} />
        </button>
        {(o?.pending_receipts ?? 0) > 0 && (
          <MStat dot="bg-warn"    label={t('tenantOverview.kpiPending')}  value={String(o?.pending_receipts ?? 0)} sub={t('tenantOverview.kpiPendingHint', 'tekshirilmoqda')} />
        )}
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
