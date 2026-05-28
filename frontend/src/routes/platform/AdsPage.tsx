import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { usePlatformAds, type AdRow } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';

export default function PlatformAdsPage() {
  const { t } = useTranslation();
  const q = usePlatformAds();
  const rows = q.data ?? [];

  const columns: Column<AdRow>[] = [
    { key: 'name', label: 'Kampaniya', width: '1.5fr',
      render: (a) => (
        <span className="min-w-0">
          <div className="truncate font-medium">{a.name}</div>
          <div className="text-[12px] text-muted">{a.channel}</div>
        </span>
      ) },
    { key: 'status', label: 'Status', width: '120px',
      render: (a) => <Badge tone={a.status === 'active' ? 'success' : 'neutral'}>{a.status}</Badge> },
    { key: 'budget', label: 'Byudjet', width: '160px',
      render: (a) => <span className="tabular-nums">{money(a.budget)} / {money(a.spent)}</span> },
    { key: 'leads', label: 'Lead', width: '100px',
      render: (a) => <span className="tabular-nums">{a.leads_count}</span> },
    { key: 'conv', label: 'Konversiya', width: '120px',
      render: (a) => <span className="tabular-nums">{a.converted_tenants}</span> },
    { key: 'start', label: 'Boshlangan', width: '140px', align: 'right',
      render: (a) => <span className="text-muted">{shortDate(a.started_at)}</span> },
  ];

  return (
    <>
      <PageHeader
        kicker={`PLATFORM · ${t('nav.ads').toUpperCase()}`}
        title={t('nav.ads')}
        subtitle={`${rows.length} ta kampaniya`}
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md"><Plus size={16} /> Yangi kampaniya</Button>
          </DesktopActionBar>
        }
      />
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle="Hali kampaniya yo'q"
        emptyBody="Telegram kanal/Instagram kampaniyalari shu yerda kuzatiladi."
      />
    </>
  );
}
