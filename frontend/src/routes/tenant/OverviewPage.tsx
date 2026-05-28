import { useTranslation } from 'react-i18next';
import { Plus, FileText } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Donut } from '@/components/ui/Donut';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';

export default function TenantOverviewPage() {
  const { t } = useTranslation();

  const statusSlices = [
    { key: 'active',    label: t('status.active'),    value: 0, color: '#2f8a5b' },
    { key: 'overdue',   label: t('status.overdue'),   value: 0, color: '#e07347' },
    { key: 'completed', label: t('status.completed'), value: 0, color: '#1c1f29' },
  ];

  return (
    <>
      <PageHeader
        kicker="BUSINESS · BOSH SAHIFA"
        title={t('nav.overview')}
        subtitle="0 ta faol bo'lib to'lash · oxirgi 24 soat"
        actions={
          <DesktopActionBar>
            <Button variant="outline" size="md"><FileText size={16} /> {t('common.report')}</Button>
            <Button variant="primary" size="md"><Plus size={16} /> {t('common.newInstallment')}</Button>
          </DesktopActionBar>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Qarzdorlik (jami)" value={0} unit="UZS" hint="0 mijozda" tone="default" />
        <KpiCard label="Muddati o'tgan"    value={0} unit="UZS" hint="0 mijoz" delta={{ value: '0%', positive: false }} tone="danger" />
        <KpiCard label="Bugun kutilmoqda"  value={0} unit="UZS" hint="0 ta to'lov" tone="warn" />
        <KpiCard label="Tasdiqlash kerak"  value={0}            hint="o'rtacha 0s kutadi" tone="accent" />
      </section>

      <section className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card p-5 min-h-[300px]">
          <h3 className="text-base font-semibold">Tushum, oxirgi 6 oy</h3>
          <p className="mt-2 text-sm text-muted">Ma'lumotlar yo'q. Birinchi to'lov qabul qilinganda chart shu yerda ko'rinadi.</p>
        </div>
        <div className="card p-5">
          <h3 className="mb-4 text-base font-semibold">Bo'lib to'lashlar holati</h3>
          <Donut slices={statusSlices} total={0} totalLabel="total" />
        </div>
      </section>
    </>
  );
}
