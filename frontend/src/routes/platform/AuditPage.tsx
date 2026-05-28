import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { usePlatformAudit, type AuditRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';

export default function PlatformAuditPage() {
  const { t } = useTranslation();
  const q = usePlatformAudit();
  const rows = q.data?.items ?? [];

  const columns: Column<AuditRow>[] = [
    { key: 'time',  label: 'Vaqt',     width: '140px',
      render: (a) => <span className="tabular-nums text-muted">{shortDate(a.created_at)}</span> },
    { key: 'action', label: 'Amal',    width: '200px',
      render: (a) => <span className="font-mono text-xs">{a.action}</span> },
    { key: 'entity', label: 'Obyekt',  width: '1fr',
      render: (a) => (
        <span className="text-sm">
          {a.entity_type ?? '—'}
          {a.entity_id && <span className="text-muted"> · {a.entity_id.slice(0, 8)}</span>}
        </span>
      ) },
    { key: 'actor', label: 'Aktor',    width: '160px',
      render: (a) => <span className="text-sm text-muted">{a.actor_user_id?.slice(0, 8) ?? '—'}</span> },
    { key: 'ip',    label: 'IP',       width: '120px', align: 'right',
      render: (a) => <span className="font-mono text-xs text-muted">{a.ip ?? '—'}</span> },
  ];

  return (
    <>
      <PageHeader
        kicker={`PLATFORM · ${t('nav.audit').toUpperCase()}`}
        title={t('nav.audit')}
        subtitle={`${q.data?.total ?? 0} ta yozuv · so'nggi 50 tasi`}
        actions={
          <DesktopActionBar>
            <Button variant="outline" size="md"><Download size={16} /> {t('common.export')}</Button>
          </DesktopActionBar>
        }
      />
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle="Audit jurnali bo'sh"
        emptyBody="Foydalanuvchilar harakatlari shu yerda qayd etiladi (login, sotuv yaratish, to'lov tasdiqlash, va h.k.)."
      />
    </>
  );
}
