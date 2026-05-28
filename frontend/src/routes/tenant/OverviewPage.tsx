import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, FileText } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Donut } from '@/components/ui/Donut';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { useTenantOverview, useTenantPayments, useLowStock } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { StatusBadge } from '@/components/ui/Badge';
import { InstallmentModal } from './_modals/InstallmentModal';

export default function TenantOverviewPage() {
  const { t } = useTranslation();
  const overview = useTenantOverview();
  const payments = useTenantPayments();
  const lowStock = useLowStock();
  const o = overview.data;
  const [open, setOpen] = useState(false);

  const statusSlices = [
    { key: 'active',    label: t('status.active'),    value: o?.installments_by_status.active ?? 0,    color: '#2f8a5b' },
    { key: 'overdue',   label: t('status.overdue'),   value: o?.installments_by_status.overdue ?? 0,   color: '#e07347' },
    { key: 'completed', label: t('status.completed'), value: o?.installments_by_status.completed ?? 0, color: '#1c1f29' },
  ];
  const total = statusSlices.reduce((a, s) => a + s.value, 0);

  return (
    <>
      <PageHeader
        kicker={`BUSINESS · ${(o?.tenant.name ?? t('nav.overview')).toUpperCase()}`}
        title={t('nav.overview')}
        subtitle={t('tenantOverview.subtitle', { count: total })}
        actions={
          <DesktopActionBar>
            <Button variant="outline" size="md"><FileText size={16} /> {t('common.report')}</Button>
            <Button variant="primary" size="md" onClick={() => setOpen(true)}>
              <Plus size={16} /> {t('common.newInstallment')}
            </Button>
          </DesktopActionBar>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={t('tenantOverview.kpiDebt')}    value={o?.debt_total_uzs ?? 0}  unit={t('billing.currency')} hint={t('tenantOverview.kpiDebtHint')} />
        <KpiCard label={t('tenantOverview.kpiOverdue')} value={o?.overdue_uzs ?? 0}     unit={t('billing.currency')} tone="danger" />
        <KpiCard label={t('tenantOverview.kpiDueToday')} value={o?.due_today_uzs ?? 0}  unit={t('billing.currency')} tone="warn" />
        <KpiCard label={t('tenantOverview.kpiPending')} value={o?.pending_receipts ?? 0}                              tone="accent" />
      </section>

      <section className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card p-5 min-h-[300px]">
          <h3 className="text-base font-semibold">{t('tenantOverview.incomeChart')}</h3>
          <p className="mt-2 text-sm text-muted">{t('tenantOverview.incomeChartNote')}</p>
        </div>
        <div className="card p-5">
          <h3 className="mb-4 text-base font-semibold">{t('tenantOverview.byStatus')}</h3>
          <Donut slices={statusSlices} total={total} totalLabel="total" />
        </div>
      </section>

      <section className="mt-6 card p-0 overflow-hidden">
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
              <span className="truncate">{p.method.toUpperCase()} · {p.customer_id.slice(0, 8)}</span>
              <span className="tabular-nums text-right">{money(p.amount)} {t('billing.currency')}</span>
              <StatusBadge status={p.status} />
              <span className="text-muted text-right tabular-nums">{shortDate(p.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>

      {(lowStock.data?.length ?? 0) > 0 && (
        <section className="mt-6 card p-0 overflow-hidden border-danger/30">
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
