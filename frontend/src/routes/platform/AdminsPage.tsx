import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { usePlatformAdmins, type AdminRow } from '@/lib/queries';
import { useUpdateAdmin, useRemoveAdmin } from '@/lib/mutations';
import { confirmDialog, toast } from '@/lib/feedback';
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
  const upd = useUpdateAdmin();
  const del = useRemoveAdmin();

  const fail = (ex: unknown) => {
    const e = ex as { response?: { data?: { detail?: string } } };
    toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
  };
  const onRole = async (a: AdminRow, role: string) => {
    if (role === a.platform_role) return;
    try { await upd.mutateAsync({ id: a.id, body: { role } }); } catch (ex) { fail(ex); }
  };
  const onToggle = async (a: AdminRow) => {
    try { await upd.mutateAsync({ id: a.id, body: { is_active: !a.is_active } }); } catch (ex) { fail(ex); }
  };
  const onRemove = async (a: AdminRow) => {
    if (!(await confirmDialog({ message: t('platformAdmins.removeConfirm', { name: a.first_name ?? a.telegram_username ?? a.telegram_id, defaultValue: 'Bu adminni olib tashlashni istaysizmi?' }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(a.id); } catch (ex) { fail(ex); }
  };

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
      render: (a) => (
        <select
          value={a.platform_role}
          disabled={upd.isPending}
          onChange={(e) => onRole(a, e.target.value)}
          className="rounded-pill border border-line bg-surface px-3 py-1 text-[12px]"
        >
          <option value="super_admin">SUPER ADMIN</option>
          <option value="support">SUPPORT</option>
        </select>
      ) },
    { key: 'state', label: t('platformAdmins.colStatus'),  width: '120px',
      render: (a) => (
        <button onClick={() => onToggle(a)} disabled={upd.isPending} className="text-left">
          {a.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge>}
        </button>
      ) },
    { key: 'seen',  label: t('platformAdmins.colSeen'), width: '150px', align: 'right', sortValue: (a) => a.last_seen_at ?? '',
      render: (a) => <span className="tabular-nums text-muted">{shortDate(a.last_seen_at)}</span> },
    { key: 'actions', label: '', width: '64px', align: 'right',
      render: (a) => (
        <button onClick={() => onRemove(a)} disabled={del.isPending} title={t('common.delete')}
                className="grid h-8 w-8 place-items-center rounded-lg border border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40">
          <Trash2 size={14} />
        </button>
      ) },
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

      {/* ── Mobile card list ─────────────────────────────────────────── */}
      <div className="md:hidden">
        {q.isLoading && <div className="rounded-card border border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!q.isLoading && rows.length === 0 && (
          <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('platformAdmins.emptyTitle')}</div>
        )}
        <ul className="space-y-2.5">
          {rows.map((a) => (
            <li key={a.id} className="rounded-card border border-line bg-surface p-4">
              <div className="flex items-center gap-3">
                <Avatar name={a.first_name ?? a.telegram_username ?? '?'} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{a.first_name} {a.last_name ?? ''}</div>
                  <div className="truncate text-[12px] text-muted">
                    {a.telegram_username ? `@${a.telegram_username}` : `tg ${a.telegram_id}`} · {t('platformAdmins.colSeen')}: {shortDate(a.last_seen_at)}
                  </div>
                </div>
                <button onClick={() => onToggle(a)} disabled={upd.isPending}>
                  {a.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge>}
                </button>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <select
                  value={a.platform_role}
                  disabled={upd.isPending}
                  onChange={(e) => onRole(a, e.target.value)}
                  className="h-9 flex-1 rounded-xl border border-line bg-cream px-3 text-[13px]"
                >
                  <option value="super_admin">SUPER ADMIN</option>
                  <option value="support">SUPPORT</option>
                </select>
                <button onClick={() => onRemove(a)} disabled={del.isPending} title={t('common.delete')}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40">
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="hidden md:block">
        <DataTable
          columns={columns}
          rows={rows}
          isLoading={q.isLoading}
          isError={q.isError}
          rowKey={(r) => r.id}
          emptyTitle={t('platformAdmins.emptyTitle')}
          emptyBody={t('platformAdmins.emptyBody')}
        />
      </div>
      <InviteAdminModal open={open} onClose={() => setOpen(false)} />
      <AdminInviteLinkModal open={linkOpen} onClose={() => setLinkOpen(false)} />
    </>
  );
}
