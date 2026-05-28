import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { usePlatformReferrals, type ReferralRow } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';

export default function PlatformReferralsPage() {
  const { t } = useTranslation();
  const q = usePlatformReferrals();
  const rows = q.data ?? [];

  const columns: Column<ReferralRow>[] = [
    { key: 'referrer', label: 'Tavsiya qiluvchi', width: '1fr',
      render: (r) => <span className="font-mono text-xs">{r.referrer_user_id.slice(0, 12)}</span> },
    { key: 'referee', label: 'Tenant', width: '1fr',
      render: (r) => <span className="font-mono text-xs">{r.referee_tenant_id?.slice(0, 12) ?? '—'}</span> },
    { key: 'status', label: 'Status', width: '140px',
      render: (r) => (
        <Badge tone={r.status === 'converted' ? 'success' : 'warn'}>
          {r.status.toUpperCase()}
        </Badge>
      ) },
    { key: 'credit', label: 'Kredit', width: '140px',
      render: (r) => <span className="tabular-nums">{money(r.credit_amount)} UZS</span> },
    { key: 'date', label: 'Sana', width: '140px', align: 'right',
      render: (r) => <span className="text-muted">{shortDate(r.created_at)}</span> },
  ];

  return (
    <>
      <PageHeader
        kicker={`PLATFORM · ${t('nav.referrals').toUpperCase()}`}
        title={t('nav.referrals')}
        subtitle={`${rows.length} ta tavsiya`}
        actions={<DesktopActionBar />}
      />
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle="Hali referral yo'q"
        emptyBody="Mavjud tenantlar yangi biznesni Muddato'ga jalb qilganlarida shu yerda ko'rinadi."
      />
    </>
  );
}
