import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Button } from '@/components/ui/Button';
import { MobileHeader, StatTile } from '@/components/mobile/primitives';

export default function StaffTodayPage() {
  const { t } = useTranslation();
  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker="BIZNES · BOSH SAHIFA"
          title={t('common.today')}
          subtitle="Sizning smenangiz · 09:00 – 21:00"
          actions={<Button variant="primary"><Plus size={16} /> {t('common.newSale')}</Button>}
        />
      </div>

      {/* ── Mobile: dark received hero + stat tiles (mockup-style) ───── */}
      <div className="md:hidden">
        <MobileHeader title={t('common.today')} subtitle={t('staffToday.shift', 'Sizning smenangiz · 09:00 – 21:00')} />
        <div className="rounded-card bg-ink p-6 text-white">
          <div className="text-[11px] font-medium uppercase tracking-kicker text-white/55">{t('staffToday.received', 'Bugun olingan')}</div>
          <div className="mt-1.5 flex items-baseline gap-1.5 font-mono leading-none">
            <span className="text-[32px] font-semibold tabular-nums tracking-tight">0</span>
            <span className="text-[13px] text-white/55">{t('billing.currency')}</span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <StatTile dot="bg-warn"    label={t('staffToday.toApprove', 'Tasdiqlash')} value="0" />
          <StatTile dot="bg-success" label={t('nav.customers')}                       value="0" />
        </div>
      </div>

      <section className="hidden grid-cols-1 gap-4 sm:grid-cols-3 md:grid">
        <KpiCard label="Reja"           value={0} unit="UZS" hint="0 ta to'lov" tone="default" />
        <KpiCard label="Olingan"        value={0} unit="UZS" hint="0% / 100%"   tone="success" />
        <KpiCard label="Bugun mijozlar" value={0}            hint="0 yangi"      tone="accent" />
      </section>

      <section className="mt-6 card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold">{t('staffToday.recent', 'So\'nggi to\'lovlar')}</h3>
          <span className="text-[11px] uppercase tracking-wider text-muted">{t('staffToday.pendingHint', 'tasdiqlash kutmoqda')}</span>
        </div>
        <p className="text-sm text-muted">{t('staffToday.empty', 'Bugun hali to\'lov yo\'q. Birinchi to\'lov qabul qilinganda shu yerda ko\'rinadi.')}</p>
      </section>
    </>
  );
}
