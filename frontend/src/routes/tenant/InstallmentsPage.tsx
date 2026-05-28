import { useTranslation } from 'react-i18next';
import { CreditCard, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { EmptyCard } from './CustomersPage';

export default function TenantInstallmentsPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        kicker={`BUSINESS · ${t('nav.installments').toUpperCase()}`}
        title={t('nav.installments')}
        subtitle="Faol, kutilayotgan va yopilgan bo'lib to'lashlar."
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md"><Plus size={16} /> {t('common.newInstallment')}</Button>
          </DesktopActionBar>
        }
      />
      <EmptyCard
        icon={<CreditCard size={20} className="text-muted" />}
        title="Birinchi sotuvni boshlang"
        body="Mahsulot va mijozni tanlang, oy sonini belgilang — Muddato avtomatik grafik tuzadi."
      />
    </>
  );
}
