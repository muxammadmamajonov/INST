import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Link2, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { usePlatformAdmins, type AdminRow } from '@/lib/queries';
import { useUpdateAdmin, useRemoveAdmin } from '@/lib/mutations';
import { confirmDialog, toast } from '@/lib/feedback';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { useSession } from '@/store/session';
import { AdminInviteLinkModal } from './_modals/AdminInviteLinkModal';

const ROLE_LABEL: Record<string, string> = { super_admin: 'SUPER ADMIN', support: 'SUPPORT' };

export default function PlatformAdminsPage() {
  const { t } = useTranslation();
  const [linkOpen, setLinkOpen] = useState(false);
  const [detail, setDetail] = useState<AdminRow | null>(null);
  const q = usePlatformAdmins();
  const rows = q.data ?? [];
  const canManage = useSession((s) => s.canManagePlatform());

  const adminName = (a: AdminRow) =>
    [a.first_name, a.last_name].filter(Boolean).join(' ') || a.telegram_username || `tg ${a.telegram_id}`;

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.admins').toUpperCase()}`}
          title={t('nav.admins')}
          subtitle={t('platformAdmins.subtitle', { count: rows.length })}
          actions={canManage ? (
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setLinkOpen(true)}>
                <Link2 size={16} /> {t('platformAdmins.inviteLink', 'Havola yaratish')}
              </Button>
            </DesktopActionBar>
          ) : undefined}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.admins')} subtitle={t('platformAdmins.subtitle', { count: rows.length })} onAdd={canManage ? () => setLinkOpen(true) : undefined} addLabel={t('platformAdmins.inviteLink', 'Havola yaratish')} />
      </div>

      {q.isLoading && <div className="card p-10 text-center text-sm text-muted">{t('common.loading')}</div>}
      {!q.isLoading && rows.length === 0 && (
        <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
          <ShieldCheck size={20} className="text-muted" />
          <h3 className="text-lg font-semibold">{t('platformAdmins.emptyTitle')}</h3>
          <p className="max-w-md text-sm text-muted">{t('platformAdmins.emptyBody')}</p>
        </div>
      )}

      {/* List — tap a row to open the profile card. */}
      {rows.length > 0 && (
        <ul className="card divide-y divide-line overflow-hidden p-0">
          {rows.map((a) => (
            <li key={a.id}>
              <button onClick={() => setDetail(a)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-ink/5 md:px-5">
                <Avatar name={adminName(a)} photoUrl={a.photo_url} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{adminName(a)}</div>
                  <div className="truncate text-[12px] text-muted">
                    {a.telegram_username ? `@${a.telegram_username}` : `tg ${a.telegram_id}`}
                  </div>
                </div>
                <Badge tone={a.platform_role === 'super_admin' ? 'accent' : 'neutral'}>{ROLE_LABEL[a.platform_role] ?? a.platform_role}</Badge>
                {a.is_active
                  ? <span className="hidden sm:inline-flex"><Badge tone="success">{t('common.active')}</Badge></span>
                  : <span className="hidden sm:inline-flex"><Badge tone="neutral">{t('common.inactive')}</Badge></span>}
                <ChevronRight size={16} className="shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <AdminInviteLinkModal open={linkOpen} onClose={() => setLinkOpen(false)} />
      <AdminDetailModal admin={detail} onClose={() => setDetail(null)} name={detail ? adminName(detail) : ''} />
    </>
  );
}

function AdminDetailModal({ admin, onClose, name }: { admin: AdminRow | null; onClose: () => void; name: string }) {
  const { t } = useTranslation();
  const upd = useUpdateAdmin();
  const del = useRemoveAdmin();
  const canManage = useSession((s) => s.canManagePlatform());
  const meId = useSession((s) => s.me?.id);
  const [role, setRole] = useState('support');
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (admin) { setRole(admin.platform_role); setActive(admin.is_active); }
  }, [admin]);

  if (!admin) return null;
  // You can't change your own role / disable / remove yourself (the backend
  // rejects it with cannot_demote_self) — so don't show those controls.
  const isSelf = admin.id === meId;

  const fail = (ex: unknown) => {
    const e = ex as { response?: { data?: { detail?: string } } };
    toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
  };

  const saveRole = async (next: string) => {
    setRole(next);
    if (next === admin.platform_role) return;
    try { await upd.mutateAsync({ id: admin.id, body: { role: next } }); toast.success(t('common.saved', 'Saqlandi')); }
    catch (ex) { setRole(admin.platform_role); fail(ex); }
  };
  const toggleActive = async () => {
    const next = !active; setActive(next);
    try { await upd.mutateAsync({ id: admin.id, body: { is_active: next } }); }
    catch (ex) { setActive(!next); fail(ex); }
  };
  const onRemove = async () => {
    if (!(await confirmDialog({ message: t('platformAdmins.removeConfirm', { name, defaultValue: 'Bu adminni olib tashlashni istaysizmi?' }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(admin.id); onClose(); }
    catch (ex) { fail(ex); }
  };

  return (
    <Modal open={!!admin} onClose={onClose} title={t('platformAdmins.profileTitle', 'Admin profili')}>
      {/* Profile card */}
      <div className="flex flex-col items-center gap-3 rounded-card border border-line bg-cream p-6 text-center">
        <Avatar name={name} photoUrl={admin.photo_url} size="lg" />
        <div>
          <div className="text-lg font-semibold">{name}</div>
          {admin.telegram_username && (
            <a href={`https://t.me/${admin.telegram_username}`} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">
              @{admin.telegram_username}
            </a>
          )}
          <div className="mt-1 text-[12px] text-muted">
            {t('platformAdmins.colSeen')}: {shortDate(admin.last_seen_at)}
          </div>
        </div>
        {active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge>}
      </div>

      {canManage && isSelf && (
        <div className="mt-5 rounded-xl border border-line bg-cream px-4 py-3 text-[12px] text-muted">
          {t('platformAdmins.selfNote', 'Bu sizning hisobingiz — o‘zingizning rolingizni o‘zgartirib yoki o‘chirib bo‘lmaydi.')}
        </div>
      )}
      {canManage && !isSelf && (<>
      {/* Edit role */}
      <div className="mt-5">
        <div className="mb-1.5 text-[11px] uppercase tracking-wider text-muted">{t('platformAdmins.colRole')}</div>
        <div className="flex gap-2">
          {(['super_admin', 'support'] as const).map((r) => (
            <button key={r} onClick={() => saveRole(r)} disabled={upd.isPending}
                    className={`flex-1 rounded-xl border px-3 py-2.5 text-[13px] font-semibold transition ${
                      role === r ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-ink/5'}`}>
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
      </div>

      {/* Active toggle */}
      <button onClick={toggleActive} disabled={upd.isPending}
              className="mt-3 flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-sm hover:bg-ink/5">
        <span>{t('platformAdmins.activeToggle', 'Faol holati')}</span>
        <span className={`relative h-6 w-11 rounded-full transition ${active ? 'bg-success' : 'bg-line'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${active ? 'left-[22px]' : 'left-0.5'}`} />
        </span>
      </button>

      {/* Delete */}
      <div className="mt-5 border-t border-line pt-4">
        <Button variant="outline" size="md" onClick={onRemove} disabled={del.isPending}
                className="w-full border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]">
          {del.isPending ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
          {t('platformAdmins.remove', 'Adminni olib tashlash')}
        </Button>
      </div>
      </>)}

      <button onClick={onClose} className="mt-3 flex w-full items-center justify-center gap-1.5 py-2 text-[13px] text-muted hover:text-ink">
        <X size={14} /> {t('common.close', 'Yopish')}
      </button>
    </Modal>
  );
}
