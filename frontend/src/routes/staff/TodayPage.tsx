import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { SkeletonKpis } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { MobileHeader, StatTile } from '@/components/mobile/primitives';
import { useStaffToday, useTenantPayments } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { InstallmentModal } from '../tenant/_modals/InstallmentModal';

export default function StaffTodayPage() {
  const { t } = useTranslation();
  const [saleOpen, setSaleOpen] = useState(false);
  const todayQ = useStaffToday();
  const s = todayQ.data;
  const payments = useTenantPayments();
  const recent = payments.data?.items.slice(0, 5) ?? [];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={t('staffToday.kicker')}
          title={t('common.today')}
          subtitle={t('staffToday.shift')}
          actions={<Button variant="primary" onClick={() => setSaleOpen(true)}><Plus size={16} /> {t('common.newSale')}</Button>}
        />
      </div>

      {/* ── Mobile: dark received hero + stat tiles (mockup-style) ───── */}
      <div className="md:hidden">
        <MobileHeader title={t('common.today')} subtitle={t('staffToday.shift')} onAdd={() => setSaleOpen(true)} addLabel={t('common.newSale')} />
        <div className="rounded-card bg-ink p-6 text-white">
          <div className="text-[11px] font-medium uppercase tracking-kicker text-white/55">{t('staffToday.received')}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5 font-mono leading-none">
            <span className="text-[32px] font-semibold tabular-nums tracking-tight">{money(s?.received_today ?? 0)}</span>
            <span className="text-[13px] text-white/55">{t('billing.currency')}</span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <StatTile dot="bg-warn"    label={t('staffToday.toApprove')} value={String(s?.pending_count ?? 0)} />
          <StatTile dot="bg-success" label={t('staffToday.customersLabel')} value={String(s?.new_customers_today ?? 0)} />
        </div>
      </div>

      {todayQ.isLoading ? (
        <div className="hidden md:block"><SkeletonKpis count={3} /></div>
      ) : (
      <section className="hidden grid-cols-1 gap-4 sm:grid-cols-3 md:grid">
        <KpiCard label={t('staffToday.receivedLabel')}  value={s?.received_today ?? 0} unit={t('billing.currency')} hint={t('staffToday.receivedHint')}  tone="success" />
        <KpiCard label={t('staffToday.toApprove')}      value={s?.pending_count ?? 0}                               hint={t('staffToday.pendingHint')}   tone="warn" />
        <KpiCard label={t('staffToday.customersLabel')} value={s?.new_customers_today ?? 0}                         hint={t('staffToday.customersHint')} tone="accent" />
      </section>
      )}

      <section className="mt-6 card p-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-base font-semibold">{t('staffToday.recent')}</h3>
          <span className="text-[11px] uppercase tracking-wider text-muted">{t('staffToday.pendingHint')}</span>
        </div>
        {payments.isLoading && <div className="px-6 py-8 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!payments.isLoading && recent.length === 0 && (
          <div className="px-6 py-8 text-center text-sm text-muted">{t('staffToday.empty')}</div>
        )}
        <ul>
          {recent.map((p) => (
            <li key={p.id} className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.customer_name ?? '—'}</div>
                <div className="truncate text-[12px] text-muted">{p.method.toUpperCase()} · {shortDate(p.created_at)}</div>
              </div>
              <span className="tabular-nums text-sm">{money(p.amount)} {t('billing.currency')}</span>
              <StatusBadge status={p.status} />
            </li>
          ))}
        </ul>
      </section>

      <InstallmentModal open={saleOpen} onClose={() => setSaleOpen(false)} />
    </>
  );
}
