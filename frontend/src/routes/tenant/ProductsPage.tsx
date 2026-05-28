import { useTranslation } from 'react-i18next';
import { Plus, ShoppingBag } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { EmptyCard } from './CustomersPage';

export default function TenantProductsPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        kicker={`BUSINESS · ${t('nav.products').toUpperCase()}`}
        title={t('nav.products')}
        subtitle="Sotiladigan mahsulotlar katalogi · narx, omborda qoldiq, IMEI."
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md"><Plus size={16} /> Yangi mahsulot</Button>
          </DesktopActionBar>
        }
      />
      <EmptyCard
        icon={<ShoppingBag size={20} className="text-muted" />}
        title="Katalog bo'sh"
        body="Birinchi mahsulotni qo'shing — uni mijozga sotishingiz mumkin bo'ladi."
      />
    </>
  );
}
