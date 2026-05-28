import { useTranslation } from 'react-i18next';
import { Boxes, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';

export default function PlatformCatalogPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        kicker={`PLATFORM · ${t('nav.catalog').toUpperCase()}`}
        title={t('nav.catalog')}
        subtitle="Global katalog — barcha tenantlar uchun mahsulotlar shabloni"
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md"><Plus size={16} /> Mahsulot shabloni</Button>
          </DesktopActionBar>
        }
      />
      <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[color:var(--c-accent-soft)] text-accent">
          <Boxes size={22} />
        </span>
        <h3 className="text-lg font-semibold">Global katalog tayyorlanmoqda</h3>
        <p className="max-w-md text-sm text-muted">
          Apple, Samsung, Xiaomi kabi brendlardagi mahsulotlar shablonini bu yerga qo'shsangiz,
          har bir tenant tezda o'z do'koniga ko'chirib oladi.
        </p>
      </div>
    </>
  );
}
