import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { usePlatformAdmins, type AdminRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { InviteAdminModal } from './_modals/InviteAdminModal';
import { AdminInviteLinkModal } from './_modals/AdminInviteLinkModal';

export default function PlatformAdminsPage() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const q = usePlatformAdmins();
  const rows = q.data ?? [];

  const columns: Column<AdminRow>[] = [
    {
      key: 'who', label: t('platformAdmins.colUser'), width: '1.6fr',
      render: (a) => (
        <span className="flex items-center gap-3 min-w-0">
          <Avatar name={a.first_name ?? a.telegram_username ?? '?'} size="sm" />
          <span className="min-w-0">
            <div className="truncate font-medium">{a.first_name} {a.last_name ?? ''}</div>
            <div className="truncate text-[12px] text-muted">
              {a.telegram_username ? `@${a.telegram_username}` : `tg ${a.telegram_id}`}
            </div>
          </span>
        </span>
      ),
    },
    { key: 'role',  label: t('platformAdmins.colRole'),    width: '160px',
      render: (a) => <Badge tone="accent">{a.platform_role.replace('_', ' ').toUpperCase()}</Badge> },
    { key: 'state', label: t('platformAdmins.colStatus'),  width: '120px',
      render: (a) => a.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge> },
    { key: 'seen',  label: t('platformAdmins.colSeen'), width: '160px', align: 'right',
      render: (a) => <span className="tabular-nums text-muted">{shortDate(a.last_seen_at)}</span> },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.admins').toUpperCase()}`}
          title={t('nav.admins')}
          subtitle={t('platformAdmins.subtitle', { count: rows.length })}
          actions={
            <DesktopActionBar>
              <Button variant="outline" size="md" onClick={() => setLinkOpen(true)}>
                <Link2 size={16} /> {t('platformAdmins.inviteLink')}
              </Button>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> {t('platformAdmins.invite')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.admins')} subtitle={t('platformAdmins.subtitle', { count: rows.length })} onAdd={() => setOpen(true)} addLabel={t('platformAdmins.invite')} />
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle={t('platformAdmins.emptyTitle')}
        emptyBody={t('platformAdmins.emptyBody')}
      />
      <InviteAdminModal open={open} onClose={() => setOpen(false)} />
      <AdminInviteLinkModal open={linkOpen} onClose={() => setLinkOpen(false)} />
    </>
  );
}
