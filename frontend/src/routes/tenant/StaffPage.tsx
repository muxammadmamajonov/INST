import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Users } from 'lucide-react';
import { InvitationLinkModal } from './_modals/InvitationLinkModal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { Modal, Field } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { DetailModal } from '@/components/ui/DetailModal';
import { useTenantStaff, type StaffRow } from '@/lib/queries';
import { useUpdateStaff, useRevokeStaff } from '@/lib/mutations';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { SkeletonList } from '@/components/ui/Skeleton';
import { confirmDialog, toast } from '@/lib/feedback';

type Role = 'manager' | 'sales';

/**
 * Tenant Staff (xodimlar). Invites are single-use token LINKS. Owner can change
 * roles + revoke; manager can invite. Row → detail popup; role/active are edited
 * in the popup body, Revoke is the bottom-right action.
 */
export default function TenantStaffPage() {
  const { t } = useTranslation();
  const q = useTenantStaff();
  const rows = q.data ?? [];
  const [pickRole, setPickRole] = useState(false);
  const [inviteFor, setInviteFor] = useState<Role | null>(null);
  const [detail, setDetail] = useState<StaffRow | null>(null);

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

      {q.isLoading ? (
        <SkeletonList rows={4} />
      ) : rows.length === 0 ? (
        <EmptyStaff />
      ) : (
        <ul className="space-y-2">
          {rows.map((s) => (
            <li key={s.id}>
              <RowCard
                initial={staffName(s)}
                title={staffName(s)}
                subtitle={`${roleLabel(s.role)} · ${staffSub(s, t('tenantStaff.pending', 'Havola yuborildi'))}`}
                leftBadge={s.is_active ? <Badge tone="success">{t('status.active')}</Badge> : <Badge tone="neutral">{t('status.inactive')}</Badge>}
                trailing={<span className="hidden text-[12px] tabular-nums text-muted sm:block">{shortDate(s.last_seen_at)}</span>}
                onClick={() => setDetail(s)}
              />
            </li>
          ))}
        </ul>
      )}

      {detail && (
        <StaffDetailModal s={detail} onClose={() => setDetail(null)} />
      )}

      <RolePickerModal open={pickRole} onClose={() => setPickRole(false)}
                       onPick={(r) => { setPickRole(false); setInviteFor(r); }} />
      <InvitationLinkModal open={inviteFor !== null} onClose={() => setInviteFor(null)}
                           kind="staff" role={inviteFor ?? 'sales'} />
    </>
  );
}

function roleLabel(role: string) {
  return role.charAt(0).toUpperCase() + role.slice(1);
}
function staffName(s: StaffRow) {
  return [s.first_name, s.last_name].filter(Boolean).join(' ') || s.telegram_username || '—';
}
function staffSub(s: StaffRow, pendingLabel: string) {
  if (s.telegram_username) return `@${s.telegram_username}`;
  if (s.invitation_status && s.invitation_status !== 'accepted') return pendingLabel;
  return '—';
}

/** Detail popup — role + active edited inline in the body; Revoke bottom-right. */
function StaffDetailModal({ s, onClose }: { s: StaffRow; onClose: () => void }) {
  const { t } = useTranslation();
  const upd = useUpdateStaff();
  const del = useRevokeStaff();
  const fail = (ex: unknown) => {
    const e = ex as { response?: { data?: { detail?: string } } };
    toast.error(e.response?.data?.detail ?? 'failed');
  };
  // (#450) Privilege changes are consequential and easy to mis-click in a
  // dropdown: confirm escalations (sales < manager < owner) and deactivations
  // BEFORE the existing mutation, and always toast success — silent success
  // left the owner unsure the change took. Reversal is the same control.
  const ROLE_RANK: Record<string, number> = { sales: 0, manager: 1, owner: 2 };
  const roleLabel = (r: string) => r.charAt(0).toUpperCase() + r.slice(1);
  const onRoleChange = async (role: string) => {
    if (role === s.role) return;
    const escalation = (ROLE_RANK[role] ?? 0) > (ROLE_RANK[s.role] ?? 0);
    if (escalation && !(await confirmDialog({
      message: t('tenantStaff.escalateConfirm', { name: staffName(s), role: roleLabel(role), defaultValue: `${staffName(s)} huquqi ${roleLabel(role)} darajasiga oshirilsinmi?` }),
      danger: true,
      confirmLabel: t('common.confirm'),
    }))) return;
    try {
      await upd.mutateAsync({ id: s.id, body: { role } });
      toast.success(t('tenantStaff.roleChanged', { role: roleLabel(role), defaultValue: `Rol o'zgartirildi: ${roleLabel(role)}` }));
    } catch (ex) { fail(ex); }
  };
  const onToggle = async () => {
    const deactivating = s.is_active;
    if (deactivating && !(await confirmDialog({
      message: t('tenantStaff.deactivateConfirm', { name: staffName(s), defaultValue: `${staffName(s)} faolsizlantirilsinmi? U tizimga kira olmaydi.` }),
      danger: true,
      confirmLabel: t('common.confirm'),
    }))) return;
    try {
      await upd.mutateAsync({ id: s.id, body: { is_active: !s.is_active } });
      toast.success(deactivating
        ? t('tenantStaff.deactivated', 'Xodim faolsizlantirildi')
        : t('tenantStaff.activated', 'Xodim faollashtirildi'));
    } catch (ex) { fail(ex); }
  };
  const onDelete = async () => {
    if (!(await confirmDialog({ message: t('tenantStaff.revokeConfirm', { name: staffName(s) }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(s.id); onClose(); } catch (ex) { fail(ex); }
  };
  const isOwner = s.role === 'owner';

  return (
    <DetailModal
      open
      onClose={onClose}
      title={staffName(s)}
      subtitle={staffSub(s, t('tenantStaff.pending', 'Havola yuborildi'))}
      onDelete={isOwner ? undefined : onDelete}
      deleteLabel={t('tenantStaff.revoke', 'Olib tashlash')}
      deleting={del.isPending}
    >
      <div className="grid gap-4">
        <Field label={t('tenantStaff.colRole', 'Rol')}>
          <Select
            value={s.role}
            disabled={isOwner || upd.isPending}
            onChange={onRoleChange}
            options={[
              { value: 'owner', label: 'Owner' },
              { value: 'manager', label: 'Manager' },
              { value: 'sales', label: 'Sales' },
            ]}
          />
        </Field>
        <Field label={t('tenantStaff.colStatus', 'Holat')}>
          <button type="button" onClick={onToggle} disabled={upd.isPending || isOwner}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-line px-3 py-2 text-sm disabled:opacity-50">
            {s.is_active ? <Badge tone="success">{t('status.active')}</Badge> : <Badge tone="neutral">{t('status.inactive')}</Badge>}
            <span className="text-muted">{t('common.edit', 'Tahrirlash')}</span>
          </button>
        </Field>
        <div className="flex items-center justify-between border-t border-line/60 pt-3 text-sm">
          <span className="text-muted">{t('tenantStaff.colLastSeen', "Oxirgi faollik")}</span>
          <span className="tabular-nums">{shortDate(s.last_seen_at)}</span>
        </div>
      </div>
    </DetailModal>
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
