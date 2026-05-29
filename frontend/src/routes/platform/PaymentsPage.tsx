import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { MobileHeader } from '@/components/mobile/primitives';
import { money } from '@/lib/format';
import { cn } from '@/lib/cn';

export default function PlatformPaymentsPage() {
  const { t } = useTranslation();

  const stats = [
    { key: 'collected', value: 0, dot: 'bg-success', label: t('platformPayments.collected'), hint: t('platformPayments.collectedHint', { count: 0 }) },
    { key: 'pending',   value: 0, dot: 'bg-warn',    label: t('platformPayments.pending'),   hint: t('platformPayments.pendingHint', { count: 0 }) },
    { key: 'pastDue',   value: 0, dot: 'bg-danger',  label: t('platformPayments.pastDue'),    hint: t('platformPayments.pastDueHint', { count: 0 }) },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.payments').toUpperCase()}`}
          title={t('nav.payments')}
          subtitle={t('platformPayments.subtitle')}
          actions={<DesktopActionBar />}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.payments')} />
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.key} className="rounded-card border border-line bg-surface p-4">
            <div className="flex items-center gap-1.5">
              <span className={cn('h-1.5 w-1.5 rounded-full', s.dot)} />
              <span className="text-[12px] text-muted">{s.label}</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-1 font-mono leading-none">
              <span className="text-[24px] font-semibold tabular-nums tracking-tight">{money(s.value)}</span>
              <span className="text-[11px] text-muted">{t('billing.currency')}</span>
            </div>
            <div className="mt-1 text-[11px] text-muted">{s.hint}</div>
          </div>
        ))}
      </section>

      <div className="mt-4 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">
        {t('platformPayments.empty')}
      </div>
    </>
  );
}
