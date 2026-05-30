import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Loader2, Plus, Users, X } from 'lucide-react';
import { InvitationLinkModal } from './_modals/InvitationLinkModal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useTenantStaff, type StaffRow } from '@/lib/queries';
import { useInviteStaff, useUpdateStaff, useRevokeStaff } from '@/lib/mutations';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';

/**
 * Tenant Staff (xodimlar) — full CRUD.
 *
 * Owner can invite/revoke/role-change. Manager can invite/deactivate but
 * not change roles. Sales can only view (their menu hides this page).
 */
export default function TenantStaffPage() {
  const { t } = useTranslation();
  const q = useTenantStaff();
  const rows = q.data ?? [];
  const [open, setOpen] = useState(false);
  const [inviteFor, setInviteFor] = useState<'manager' | 'sales' | 'accountant' | null>(null);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.staff').toUpperCase()}`}
          title={t('nav.staff')}
          subtitle={t('tenantStaff.subtitle', { count: rows.length })}
          actions={
            <DesktopActionBar>
              <Button variant="outline" size="md" onClick={() => setInviteFor('sales')}>
                <Link2 size={16} /> {t('tenantStaff.inviteLink')}
              </Button>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> {t('tenantStaff.invite')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.staff')} subtitle={t('tenantStaff.subtitle', { count: rows.length })} onAdd={() => setOpen(true)} addLabel={t('tenantStaff.invite')} />
      </div>

      <div className="space-y-2.5 p-0 md:card md:space-y-0 md:overflow-hidden">
        <div className="hidden grid-cols-[1.4fr_140px_120px_160px_64px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid">
          <span>{t('tenantStaff.colUser')}</span>
          <span>{t('tenantStaff.colRole')}</span>
          <span>{t('tenantStaff.colStatus')}</span>
          <span className="text-right">{t('tenantStaff.colLastSeen')}</span>
          <span></span>
        </div>
        {q.isLoading && <div className="px-6 py-12 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!q.isLoading && rows.length === 0 && (
          <EmptyStaff />
        )}
        <ul className="space-y-2.5 md:space-y-0">
          {rows.map((s) => <StaffRowItem key={s.id} s={s} />)}
        </ul>
      </div>

      <InviteStaffModal open={open} onClose={() => setOpen(false)} />
      <InvitationLinkModal
        open={inviteFor !== null}
        onClose={() => setInviteFor(null)}
        kind="staff"
        role={inviteFor ?? 'sales'}
      />
    </>
  );
}

function StaffRowItem({ s }: { s: StaffRow }) {
  const { t } = useTranslation();
  const upd = useUpdateStaff();
  const del = useRevokeStaff();

  const onRoleChange = async (role: string) => {
    try { await upd.mutateAsync({ id: s.id, body: { role } }); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  const onToggle = async () => {
    try { await upd.mutateAsync({ id: s.id, body: { is_active: !s.is_active } }); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  const onDelete = async () => {
    if (!(await confirmDialog({ message: t('tenantStaff.revokeConfirm', { name: s.first_name ?? s.telegram_username ?? s.telegram_id }), danger: true }))) return;
    try { await del.mutateAsync(s.id); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <li className="grid grid-cols-[1fr_auto] gap-3 rounded-card border border-line bg-surface px-4 py-4 last:md:border-0 md:grid-cols-[1.4fr_140px_120px_160px_64px] md:items-center md:gap-4 md:rounded-none md:border-x-0 md:border-t-0 md:bg-transparent md:px-5">
      <span className="flex items-center gap-3 min-w-0">
        <Avatar name={s.first_name ?? s.telegram_username ?? '?'} size="sm" />
        <span className="min-w-0">
          <div className="truncate font-medium">{s.first_name ?? '—'} {s.last_name ?? ''}</div>
          <div className="truncate text-[12px] text-muted">
            {s.telegram_username ? `@${s.telegram_username}` : `tg ${s.telegram_id}`}
          </div>
        </span>
      </span>

      <Select
        className="rounded-pill border border-line bg-surface px-3 py-1 text-[12px]"
        value={s.role}
        disabled={s.role === 'owner' || upd.isPending}
        onChange={(v) => onRoleChange(v)}
        options={[
          { value: 'owner', label: 'Owner' },
          { value: 'manager', label: 'Manager' },
          { value: 'sales', label: 'Sales' },
        ]}
      />

      <button onClick={onToggle} disabled={upd.isPending} className="text-left">
        {s.is_active
          ? <Badge tone="success">{t('status.active')}</Badge>
          : <Badge tone="neutral">Off</Badge>}
      </button>

      <span className="hidden text-sm tabular-nums text-muted md:text-right md:block">
        {shortDate(s.last_seen_at)}
      </span>

      <div className="hidden md:flex md:justify-end">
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
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <Users size={20} className="text-muted" />
      <h3 className="text-lg font-semibold">{t('tenantStaff.emptyTitle')}</h3>
      <p className="max-w-md text-sm text-muted">{t('tenantStaff.emptyBody')}</p>
    </div>
  );
}

function InviteStaffModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const inv = useInviteStaff();
  const [tgid, setTgid] = useState<string>('');
  const [role, setRole] = useState<'manager' | 'sales'>('sales');
  const [firstName, setFirstName] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    try {
      await inv.mutateAsync({
        telegram_id: Number(tgid),
        role,
        first_name: firstName || undefined,
      });
      setTgid(''); setRole('sales'); setFirstName('');
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('tenantStaff.inviteTitle')} subtitle={t('tenantStaff.inviteSub')}
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={inv.isPending || !tgid}>
                 {inv.isPending && <Loader2 size={14} className="animate-spin" />}
                 {t('tenantStaff.send')}
               </Button>
             </>
           }>
      <div className="grid gap-3">
        <Field label={t('tenantStaff.telegramId')} required hint={t('tenantStaff.telegramIdHint')}>
          <input className={inputCls} value={tgid} inputMode="numeric"
                 onChange={(e) => setTgid(e.target.value.replace(/\D/g, ''))} placeholder="123456789" />
        </Field>
        <Field label={t('tenantStaff.firstName')}>
          <input className={inputCls} value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Aziz" />
        </Field>
        <Field label={t('tenantStaff.role')}>
          <Select
            value={role}
            onChange={(v) => setRole(v as 'manager' | 'sales')}
            options={[
              { value: 'sales', label: "Sales — faqat o'z mijozlari va sotuvlari" },
              { value: 'manager', label: "Manager — hammasi, lekin rollarni o'zgartirolmaydi" },
            ]}
          />
        </Field>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}
