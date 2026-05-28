import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Download } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';

/** Platforma admin · Overview — 1:1 with the v4 design. */
export default function PlatformOverviewPage() {
  const { t } = useTranslation();

  // These hooks will switch to TanStack Query against /api/platform/overview
  // once the corresponding backend endpoint lands. Until then the layout
  // renders empty/zero states so the chrome is visible end-to-end.
  const revenueSeries = [
    { x: 'may', y: 0 }, { x: 'iyn', y: 0 }, { x: 'iyl', y: 0 },
    { x: 'avg', y: 0 }, { x: 'sen', y: 0 }, { x: 'okt', y: 0 }, { x: 'noy', y: 0 },
  ];

  const statusSlices = [
    { key: 'active',    label: t('status.active'),    value: 0, color: '#2f8a5b' },
    { key: 'demo',      label: t('status.demo'),      value: 0, color: '#e07347' },
    { key: 'suspended', label: t('status.suspended'), value: 0, color: '#c98b2e' },
    { key: 'blocked',   label: t('status.blocked'),   value: 0, color: '#1c1f29' },
  ];

  return (
    <>
      <PageHeader
        kicker="PLATFORM · OVERVIEW"
        title={t('nav.overview')}
        subtitle="0 tenants · 0 active installments · all systems normal"
        actions={
          <DesktopActionBar>
            <Button variant="outline" size="md"><Download size={16} /> {t('common.export')}</Button>
          </DesktopActionBar>
        }
      />

      {/* KPI row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="MRR estimate"        value={0} unit="UZS" hint="Across 0 paying tenants" delta={{ value: '+0%', positive: true }} tone="success" />
        <KpiCard label="Approved this month" value={0} unit="UZS" hint="vs 0 last month"          delta={{ value: '+0%', positive: true }} tone="success" />
        <KpiCard label="Pending receipts"    value={0}             hint="0 tenants awaiting review" tone="warn" />
        <KpiCard label="Active installments" value={0}             hint="+0 since last week"        tone="accent" />
      </section>

      {/* Charts row */}
      <section className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold">Recurring revenue · 6M</h3>
            <div className="flex items-center rounded-pill border border-line bg-cream p-1 text-xs">
              {['3M', '6M', '12M'].map((tab, i) => (
                <button key={tab} className={`h-6 rounded-pill px-2.5 ${i === 1 ? 'bg-ink text-white' : 'text-ink-soft'}`}>{tab}</button>
              ))}
            </div>
          </div>
          <Spark data={revenueSeries} />
        </div>

        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold">Tenants by status</h3>
            <span className="text-xs text-muted">0 {t('common.all').toLowerCase()}</span>
          </div>
          <Donut slices={statusSlices} totalLabel="total" total={0} />
        </div>
      </section>

      {/* Awaiting approval callout + ad reach */}
      <section className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-card bg-ink text-white p-6 flex items-center justify-between">
          <div>
            <div className="kicker text-white/55 mb-2">AWAITING YOUR APPROVAL</div>
            <div className="text-3xl font-semibold tracking-tight">
              0 receipts <span className="text-white/55 text-base font-normal">across 0 tenants</span>
            </div>
          </div>
          <Button variant="primary" size="lg" className="rounded-pill">
            Review <ArrowUpRight size={16} />
          </Button>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold mb-4">Ad reach</h3>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <div className="text-[12px] text-muted">Ad-supported tenants</div>
              <div className="text-3xl font-semibold tabular-nums">0</div>
            </div>
            <div>
              <div className="text-[12px] text-muted">End clients reached</div>
              <div className="text-3xl font-semibold tabular-nums">0</div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
