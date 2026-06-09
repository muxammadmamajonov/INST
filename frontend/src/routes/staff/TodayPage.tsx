import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { SkeletonKpis } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { MobileHeader, StatTile } from '@/components/mobile/primitives';
import { useStaffToday, useTenantPayments, useTenantInstallments } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { InstallmentModal } from '../tenant/_modals/InstallmentModal';
import { InstallmentDetailModal } from '../tenant/InstallmentsPage';

export default function StaffTodayPage() {
  const { t } = useTranslation();
  const [saleOpen, setSaleOpen] = useState(false);
  const todayQ = useStaffToday();
  const s = todayQ.data;
  const payments = useTenantPayments();
  const recent = payments.data?.items.slice(0, 5) ?? [];

  // The clerk's actual job: contracts due today or already overdue. Tapping a
  // row opens the contract (with record-payment) — an action queue, not a feed.
  const [detailId, setDetailId] = useState<string | null>(null);
  const installmentsQ = useTenantInstallments();
  const endOfToday = new Date(); endOfToday.setHours(23, 59, 59, 999);
  const worklist = (installmentsQ.data?.items ?? [])
    .filter((r) => r.status === 'overdue'
      || (r.status === 'active' && !!r.next_due_date && new Date(r.next_due_date) <= endOfToday))
    .sort((a, b) => {
      const ao = a.status === 'overdue' ? 0 : 1;
      const bo = b.status === 'overdue' ? 0 : 1;
      if (ao !== bo) return ao - bo;                         // overdue first
      return (a.next_due_date ?? '9999').localeCompare(b.next_due_date ?? '9999');
    })
    .slice(0, 50);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          title={t('common.today')}
          actions={<Button variant="primary" onClick={() => setSaleOpen(true)}><Plus size={16} /> {t('common.newSale')}</Button>}
        />
      </div>

      {/* ── Mobile: dark received hero + stat tiles (mockup-style) ───── */}
      <div className="md:hidden">
        <MobileHeader title={t('common.today')} subtitle={t('staffToday.worklistSub', { count: worklist.length, defaultValue: "{{count}} ta yig'ish kerak" })} onAdd={() => setSaleOpen(true)} addLabel={t('common.newSale')} />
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

      {/* ── Worklist: due today + overdue (the clerk's actual job) ───── */}
      <section className="mt-6 card p-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-base font-semibold">{t('staffToday.worklistTitle', { defaultValue: "Bugun yig'ish kerak" })}</h3>
          <span className="text-[11px] uppercase tracking-wider text-muted">{t('staffToday.worklistHint', { defaultValue: 'Muddati bugun yoki kechikkan' })}</span>
        </div>
        {installmentsQ.isLoading && <div className="px-6 py-8 text-center text-sm text-muted">{t('common.loading')}</div>}
        {/* (#406) A failed worklist fetch must show an explicit error+retry, not
            the "nothing to collect today" empty copy (error-as-empty). */}
        {!installmentsQ.isLoading && installmentsQ.isError && (
          <div className="px-6 py-8"><ErrorCard onRetry={() => installmentsQ.refetch()} /></div>
        )}
        {!installmentsQ.isLoading && !installmentsQ.isError && worklist.length === 0 && (
          <div className="px-6 py-8 text-center text-sm text-muted">{t('staffToday.worklistEmpty', { defaultValue: "Bugun yig'ish kerak shartnoma yo'q" })}</div>
        )}
        <ul>
          {worklist.map((i) => {
            const remaining = Math.max(0, i.principal - i.paid_amount);
            const od = i.status === 'overdue' && i.next_due_date
              ? Math.max(0, Math.floor((Date.now() - new Date(i.next_due_date).getTime()) / 86_400_000)) : 0;
            return (
              <li key={i.id}>
                <button type="button" onClick={() => setDetailId(i.id)}
                        className="flex w-full items-center gap-3 border-b border-line px-5 py-3 text-left transition last:border-0 hover:bg-cream">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{i.customer_name ?? i.contract_number ?? i.id.slice(0, 8)}</div>
                    <div className="truncate text-[12px] text-muted">
                      {money(i.monthly_amount)} {t('billing.currency')} · {shortDate(i.next_due_date)}
                      {od > 0 && <span className="font-medium text-[color:var(--c-danger-strong)]"> · {t('installments.overdueDays', { n: od, defaultValue: `${od} kun kechikkan` })}</span>}
                    </div>
                  </div>
                  <StatusBadge status={i.status} />
                  <span className="hidden tabular-nums text-[12px] text-muted sm:block">{money(remaining)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Recent confirmed payments (read-only context) */}
      <section className="mt-6 card p-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-base font-semibold">{t('staffToday.recent')}</h3>
          <span className="text-[11px] uppercase tracking-wider text-muted">{t('staffToday.pendingHint')}</span>
        </div>
        {payments.isLoading && <div className="px-6 py-8 text-center text-sm text-muted">{t('common.loading')}</div>}
        {/* (#321) Distinguish a failed payments fetch from a genuinely quiet day. */}
        {!payments.isLoading && payments.isError && (
          <div className="px-6 py-8"><ErrorCard onRetry={() => payments.refetch()} /></div>
        )}
        {!payments.isLoading && !payments.isError && recent.length === 0 && (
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
      <InstallmentDetailModal id={detailId} onClose={() => setDetailId(null)} />
    </>
  );
}
