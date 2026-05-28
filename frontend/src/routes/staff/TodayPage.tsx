import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Button } from '@/components/ui/Button';

export default function StaffTodayPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        kicker="BIZNES · BOSH SAHIFA"
        title={t('common.today')}
        subtitle="Sizning smenangiz · 09:00 – 21:00"
        actions={<Button variant="primary"><Plus size={16} /> {t('common.newSale')}</Button>}
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Reja"           value={0} unit="UZS" hint="0 ta to'lov" tone="default" />
        <KpiCard label="Olingan"        value={0} unit="UZS" hint="0% / 100%"   tone="success" />
        <KpiCard label="Bugun mijozlar" value={0}            hint="0 yangi"      tone="accent" />
      </section>

      <section className="mt-6 card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold">So'nggi to'lovlar</h3>
          <span className="text-[11px] uppercase tracking-wider text-muted">tasdiqlash kutmoqda</span>
        </div>
        <p className="text-sm text-muted">Bugun hali to'lov yo'q. Birinchi to'lov qabul qilinganda shu yerda ko'rinadi.</p>
      </section>
    </>
  );
}
