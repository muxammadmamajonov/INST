import { useTranslation } from 'react-i18next';
import { Plus, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';

export default function TenantCustomersPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        kicker={`BUSINESS · ${t('nav.customers').toUpperCase()}`}
        title={t('nav.customers')}
        subtitle="Passport, telefon, to'lov tarixi — hammasi bir joyda."
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md"><Plus size={16} /> Yangi mijoz</Button>
          </DesktopActionBar>
        }
      />
      <EmptyCard
        icon={<Users size={20} className="text-muted" />}
        title="Hali mijoz qo'shilmagan"
        body="Birinchi mijozni qo'shing — Telegram orqali u bilan bog'lanasiz."
      />
    </>
  );
}

export function EmptyCard({
  icon, title, body,
}: { icon?: React.ReactNode; title: string; body: string }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
      {icon}
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="max-w-md text-sm text-muted">{body}</p>
    </div>
  );
}
