import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { Button } from '@/components/ui/Button';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { usePlatformOverview, usePlatformRiskStats } from '@/lib/queries';
import { money } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';

/** Platforma admin · Overview. All visible strings go through t(). */
export default function PlatformOverviewPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { locale } = useParams();
  const goReview = () => navigate(`/${locale ?? 'uz'}/platform/payments`);
  const overview = usePlatformOverview();
  const o = overview.data;
  const riskStats = usePlatformRiskStats();
  const rs = riskStats.data;

  // Real monthly approved-payment volume (GMV processed) from the API; month
  // abbreviations come from i18n so the chart ticks localize.
  const monthKey = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const revenueSeries = (o?.revenue_series ?? []).map((p) => ({
    x: t(`months.${monthKey[p.month - 1]}`),
    y: p.amount,
  }));

  const statusSlices = [
    { key: 'active',    label: t('status.active'),    value: o?.tenants_by_status?.active    ?? 0, color: '#2f8a5b' },
    { key: 'demo',      label: t('status.demo'),      value: o?.tenants_by_status?.demo      ?? 0, color: '#e07347' },
    { key: 'suspended', label: t('status.suspended'), value: o?.tenants_by_status?.suspended ?? 0, color: '#c98b2e' },
    { key: 'blocked',   label: t('status.blocked'),   value: o?.tenants_by_status?.blocked   ?? 0, color: '#1c1f29' },
  ];
  const totalTenants = o?.tenants_total ?? 0;

  const tenantSegs = statusSlices.filter((s) => s.value > 0);
  const hasRevenue = revenueSeries.some((p) => p.y > 0);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.overview').toUpperCase()}`}
          title={t('nav.overview')}
          subtitle={t('platformOverview.subtitle', {
            tenants: totalTenants,
            installments: o?.active_installments ?? 0,
          })}
          actions={<DesktopActionBar />}
        />
      </div>

      {/* A failed load would otherwise render an all-zeros dashboard that looks
          like a brand-new platform. Surface the failure with a retry instead. */}
      {overview.isError && (
        <div className="mb-4">
          <ErrorCard onRetry={() => overview.refetch()} />
        </div>
      )}

      {/* ── Mobile dashboard (mockup-style) ─────────────────────────── */}
      <div className="md:hidden">
        <MobileHeader title={t('nav.overview')} />

        <div className="rounded-card border border-line bg-surface p-5">
          <div className="text-[11px] font-medium uppercase tracking-kicker text-muted">{t('platformOverview.mrrEstimate')}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5 font-mono leading-none">
            <span className="text-[32px] font-semibold tabular-nums tracking-tight">{money(o?.mrr_estimate_uzs ?? 0)}</span>
            <span className="text-[13px] text-muted">{t('billing.currency')}</span>
          </div>
          <div className="mt-3">
            {hasRevenue ? <Spark data={revenueSeries} /> : <ChartEmpty label={t('platformOverview.noRevenueYet')} />}
          </div>
        </div>

        <div className="mt-3 rounded-card border border-line bg-surface p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[13px] font-semibold">{t('platformOverview.tenantsByStatus')}</h3>
            <span className="text-[11px] text-muted">{totalTenants} {t('common.all').toLowerCase()}</span>
          </div>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-cream">
            {tenantSegs.map((s) => (
              <div key={s.key} style={{ width: `${totalTenants ? (s.value / totalTenants) * 100 : 0}%`, background: s.color }} />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {statusSlices.map((s) => (
              <div key={s.key}>
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />
                  <span className="text-[10.5px] text-muted">{s.label}</span>
                </div>
                <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">{s.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3 rounded-card bg-ink p-5 text-white">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-kicker text-white/55">{t('platformOverview.awaitingApproval')}</div>
            <div className="mt-1 text-xl font-semibold">{t('platformOverview.receiptsCount', { count: o?.pending_receipts ?? 0 })}</div>
          </div>
          <Button variant="primary" size="md" className="shrink-0 rounded-pill" onClick={goReview}>
            {t('platformOverview.review')} <ArrowUpRight size={15} />
          </Button>
        </div>
      </div>

      {/* KPI row */}
      <section className="hidden grid-cols-1 gap-4 sm:grid-cols-2 md:grid xl:grid-cols-4">
        <KpiCard
          label={t('platformOverview.mrrEstimate')}
          value={o?.mrr_estimate_uzs ?? 0}
          unit={t('billing.currency')}
          hint={t('platformOverview.mrrHint', { count: o?.tenants_by_status?.active ?? 0 })}
          tone="success"
        />
        <KpiCard
          label={t('platformOverview.approvedMonth')}
          value={o?.approved_this_month_uzs ?? 0}
          unit={t('billing.currency')}
          hint={t('platformOverview.approvedHint')}
          tone="success"
        />
        <KpiCard
          label={t('platformOverview.pendingReceipts')}
          value={o?.pending_receipts ?? 0}
          hint={t('platformOverview.pendingHint', { count: o?.pending_tenant_count ?? 0 })}
          tone="warn"
        />
        <KpiCard
          label={t('platformOverview.activeInstallments')}
          value={o?.active_installments ?? 0}
          hint={t('platformOverview.activeHint')}
          tone="accent"
        />
      </section>

      {/* Charts row */}
      <section className="mt-6 hidden grid-cols-1 gap-4 md:grid xl:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-4 text-base font-semibold">{t('platformOverview.revenueChart')}</h3>
          {hasRevenue ? <Spark data={revenueSeries} /> : <ChartEmpty label={t('platformOverview.noRevenueYet')} />}
        </div>

        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold">{t('platformOverview.tenantsByStatus')}</h3>
            <span className="text-xs text-muted">{totalTenants} {t('common.all').toLowerCase()}</span>
          </div>
          <Donut slices={statusSlices} totalLabel={t('platformOverview.totalLabel')} total={totalTenants} />
        </div>
      </section>

      {/* Awaiting approval + ad reach */}
      <section className="mt-6 hidden grid-cols-1 gap-4 md:grid xl:grid-cols-2">
        <div className="rounded-card bg-ink text-white p-6 flex items-center justify-between gap-4">
          <div>
            <div className="kicker text-white/55 mb-2">{t('platformOverview.awaitingApproval')}</div>
            <div className="text-3xl font-semibold tracking-tight">
              {t('platformOverview.receiptsCount', { count: o?.pending_receipts ?? 0 })}
            </div>
            <p className="mt-1 text-white/55 text-[13px]">
              {t('platformOverview.acrossTenants', { count: o?.pending_tenant_count ?? 0 })}
            </p>
          </div>
          <Button variant="primary" size="lg" className="rounded-pill shrink-0" onClick={goReview}>
            {t('platformOverview.review')} <ArrowUpRight size={16} />
          </Button>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold mb-4">{t('platformOverview.reachTitle', 'Qamrov')}</h3>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <div className="text-[12px] text-muted">{t('platformOverview.activeTenants', 'Faol do‘konlar')}</div>
              <div className="text-3xl font-semibold tabular-nums">{o?.tenants_by_status?.active ?? 0}</div>
            </div>
            <div>
              <div className="text-[12px] text-muted">{t('platformOverview.endClients', 'Yakuniy mijozlar')}</div>
              <div className="text-3xl font-semibold tabular-nums">{(o?.customers_total ?? 0).toLocaleString('en-US').replace(/,/g, ' ')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Risk network */}
      <section className="mt-6 card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold">{t('platformRisk.title', 'Risk tarmog\'i')}</h3>
          <span className="text-xs text-muted">
            {t('platformRisk.optInTenants', { count: rs?.opt_in_tenant_count ?? 0, defaultValue: '{{count}} ta do\'kon qatnashmoqda' })}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <div className="text-[12px] text-muted">{t('platformRisk.totalSignals', 'Jami signallar')}</div>
            <div className="text-3xl font-semibold tabular-nums">{rs?.total_signals ?? 0}</div>
          </div>
          <div>
            <div className="text-[12px] text-muted">{t('platformRisk.flaggedCustomers', 'Belgilangan mijozlar')}</div>
            <div className="text-3xl font-semibold tabular-nums">{rs?.flagged_customers ?? 0}</div>
          </div>
          <div>
            <div className="text-[12px] text-muted">{t('platformRisk.published', 'E\'lon qilingan')}</div>
            <div className="text-3xl font-semibold tabular-nums">{rs?.by_status?.published ?? 0}</div>
          </div>
          <div>
            <div className="text-[12px] text-muted">{t('platformRisk.pendingAppeal', 'Apellyatsiya kutilmoqda')}</div>
            <div className="text-3xl font-semibold tabular-nums">{rs?.by_status?.pending_appeal ?? 0}</div>
          </div>
        </div>
        {rs && Object.keys(rs.published_by_severity).length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {Object.entries(rs.published_by_severity).map(([sev, n]) => (
              <span key={sev} className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-cream px-3 py-1 text-[12px]">
                {t(`platformRisk.severity.${sev}`, sev)}: <span className="font-semibold tabular-nums">{n}</span>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Suppress unused i18n var warning when not in use */}
      <span hidden>{i18n.language}</span>
    </>
  );
}

/** Placeholder shown in a chart slot before any data exists — beats a flat zero line. */
function ChartEmpty({ label }: { label: string }) {
  return (
    <div className="grid h-[200px] place-items-center rounded-xl border border-dashed border-line text-center text-sm text-muted">
      {label}
    </div>
  );
}
