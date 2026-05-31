import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Users, X } from 'lucide-react';
import { InvitationLinkModal } from './_modals/InvitationLinkModal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useTenantStaff, type StaffRow } from '@/lib/queries';
import { useUpdateStaff, useRevokeStaff } from '@/lib/mutations';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';

type Role = 'manager' | 'sales';

/**
 * Tenant Staff (xodimlar). Invites are single-use token LINKS (no Telegram IDs
 * to copy by hand). Owner can change roles + revoke; manager can invite.
 */
export default function TenantStaffPage() {
  const { t } = useTranslation();
  const q = useTenantStaff();
  const rows = q.data ?? [];
  const [pickRole, setPickRole] = useState(false);
  const [inviteFor, setInviteFor] = useState<Role | null>(null);

  const startInvite = () => setPickRole(true);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.staff').toUpperCase()}`}
          title={t('nav.staff')}
          subtitle={t('tenantStaff.subtitle', { count: rows.length })}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={startInvite}>
                <Link2 size={16} /> {t('tenantStaff.inviteLink', 'Havola yaratish')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.staff')} subtitle={t('tenantStaff.subtitle', { count: rows.length })}
                      onAdd={startInvite} addLabel={t('tenantStaff.inviteLink', 'Havola yaratish')} />
      </div>

      {q.isLoading && <div className="card p-10 text-center text-sm text-muted">{t('common.loading')}</div>}
      {!q.isLoading && rows.length === 0 && <EmptyStaff />}

      {/* Mobile: card list */}
      {rows.length > 0 && (
        <ul className="space-y-2.5 md:hidden">
          {rows.map((s) => <StaffCard key={s.id} s={s} />)}
        </ul>
      )}

      {/* Desktop: table */}
      {rows.length > 0 && (
        <div className="hidden md:block card overflow-hidden p-0">
          <div className="grid grid-cols-[1.4fr_150px_120px_150px_64px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted">
            <span>{t('tenantStaff.colUser')}</span>
            <span>{t('tenantStaff.colRole')}</span>
            <span>{t('tenantStaff.colStatus')}</span>
            <span className="text-right">{t('tenantStaff.colLastSeen')}</span>
            <span></span>
          </div>
          <ul>
            {rows.map((s) => <StaffDesktopRow key={s.id} s={s} />)}
          </ul>
        </div>
      )}

      {/* Pick a role, then mint a link. */}
      <RolePickerModal open={pickRole} onClose={() => setPickRole(false)}
                       onPick={(r) => { setPickRole(false); setInviteFor(r); }} />
      <InvitationLinkModal open={inviteFor !== null} onClose={() => setInviteFor(null)}
                           kind="staff" role={inviteFor ?? 'sales'} />
    </>
  );
}

function useStaffActions(s: StaffRow) {
  const { t } = useTranslation();
  const upd = useUpdateStaff();
  const del = useRevokeStaff();
  const fail = (ex: unknown) => {
    const e = ex as { response?: { data?: { detail?: string } } };
    toast.error(e.response?.data?.detail ?? 'failed');
  };
  const onRoleChange = async (role: string) => {
    try { await upd.mutateAsync({ id: s.id, body: { role } }); } catch (ex) { fail(ex); }
  };
  const onToggle = async () => {
    try { await upd.mutateAsync({ id: s.id, body: { is_active: !s.is_active } }); } catch (ex) { fail(ex); }
  };
  const onDelete = async () => {
    if (!(await confirmDialog({ message: t('tenantStaff.revokeConfirm', { name: s.first_name ?? s.telegram_username ?? '' }), danger: true }))) return;
    try { await del.mutateAsync(s.id); } catch (ex) { fail(ex); }
  };
  return { upd, del, onRoleChange, onToggle, onDelete };
}

function staffName(s: StaffRow) {
  return [s.first_name, s.last_name].filter(Boolean).join(' ') || s.telegram_username || '—';
}
function staffSub(s: StaffRow, pendingLabel: string) {
  if (s.telegram_username) return `@${s.telegram_username}`;
  if (s.invitation_status && s.invitation_status !== 'accepted') return pendingLabel;
  return '—';
}

function RoleSelect({ s, onRoleChange, disabled }: { s: StaffRow; onRoleChange: (v: string) => void; disabled: boolean }) {
  return (
    <Select
      value={s.role}
      disabled={s.role === 'owner' || disabled}
      onChange={onRoleChange}
      options={[
        { value: 'owner', label: 'Owner' },
        { value: 'manager', label: 'Manager' },
        { value: 'sales', label: 'Sales' },
      ]}
    />
  );
}

function StaffCard({ s }: { s: StaffRow }) {
  const { t } = useTranslation();
  const { upd, del, onRoleChange, onToggle, onDelete } = useStaffActions(s);
  return (
    <li className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <Avatar name={staffName(s)} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{staffName(s)}</div>
          <div className="truncate text-[12px] text-muted">{staffSub(s, t('tenantStaff.pending', 'Havola yuborildi'))}</div>
        </div>
        <button onClick={onToggle} disabled={upd.isPending}>
          {s.is_active ? <Badge tone="success">{t('status.active')}</Badge> : <Badge tone="neutral">{t('status.inactive')}</Badge>}
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex-1"><RoleSelect s={s} onRoleChange={onRoleChange} disabled={upd.isPending} /></div>
        {s.role !== 'owner' && (
          <button onClick={onDelete} disabled={del.isPending}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40">
            <X size={15} />
          </button>
        )}
      </div>
    </li>
  );
}

function StaffDesktopRow({ s }: { s: StaffRow }) {
  const { t } = useTranslation();
  const { upd, del, onRoleChange, onToggle, onDelete } = useStaffActions(s);
  return (
    <li className="grid grid-cols-[1.4fr_150px_120px_150px_64px] items-center gap-4 border-b border-line px-5 py-4 last:border-0">
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={staffName(s)} size="sm" />
        <span className="min-w-0">
          <div className="truncate font-medium">{staffName(s)}</div>
          <div className="truncate text-[12px] text-muted">{staffSub(s, t('tenantStaff.pending', 'Havola yuborildi'))}</div>
        </span>
      </span>
      <RoleSelect s={s} onRoleChange={onRoleChange} disabled={upd.isPending} />
      <button onClick={onToggle} disabled={upd.isPending} className="text-left">
        {s.is_active ? <Badge tone="success">{t('status.active')}</Badge> : <Badge tone="neutral">{t('status.inactive')}</Badge>}
      </button>
      <span className="text-right text-sm tabular-nums text-muted">{shortDate(s.last_seen_at)}</span>
      <div className="flex justify-end">
        <button onClick={onDelete} disabled={del.isPending || s.role === 'owner'}
                title={t('common.delete')}
                className="grid h-8 w-8 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-30 disabled:cursor-not-allowed">
          <X size={14} />
        </button>
      </div>
    </li>
  );
}

function EmptyStaff() {
  const { t } = useTranslation();
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
      <Users size={20} className="text-muted" />
      <h3 className="text-lg font-semibold">{t('tenantStaff.emptyTitle')}</h3>
      <p className="max-w-md text-sm text-muted">{t('tenantStaff.emptyBody')}</p>
    </div>
  );
}

function RolePickerModal({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (r: Role) => void }) {
  const { t } = useTranslation();
  const roles: { key: Role; label: string; hint: string }[] = [
    { key: 'sales',   label: 'Sales',   hint: t('tenantStaff.roleSalesHint', "Faqat o'z mijozlari va sotuvlari") },
    { key: 'manager', label: 'Manager', hint: t('tenantStaff.roleManagerHint', "Hammasi, lekin rollarni o'zgartirolmaydi") },
  ];
  return (
    <Modal open={open} onClose={onClose} title={t('tenantStaff.pickRoleTitle', 'Qaysi rol uchun havola?')}
           subtitle={t('tenantStaff.pickRoleSub', 'Rolni tanlang — keyin bir martalik havola yaratiladi.')}>
      <div className="grid gap-2">
        {roles.map((r) => (
          <button key={r.key} type="button" onClick={() => onPick(r.key)}
                  className="flex items-center justify-between rounded-xl border border-line px-4 py-3 text-left transition hover:border-ink/30">
            <span className="min-w-0">
              <span className="block font-medium">{r.label}</span>
              <span className="block truncate text-[12px] text-muted">{r.hint}</span>
            </span>
            <Link2 size={16} className="shrink-0 text-accent" />
          </button>
        ))}
      </div>
    </Modal>
  );
}
