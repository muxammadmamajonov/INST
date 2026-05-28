import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { useTenantCustomers, type CustomerRow } from '@/lib/queries';
import { useDeleteCustomer } from '@/lib/mutations';
import { shortDate } from '@/lib/format';
import { CustomerModal } from './_modals/CustomerModal';
import { InvitationLinkModal } from './_modals/InvitationLinkModal';

export default function TenantCustomersPage() {
  const { t } = useTranslation();
  const query = useTenantCustomers();
  const rows = query.data?.items ?? [];
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const del = useDeleteCustomer();

  const openCreate = () => { setEditing(null); setOpen(true); };
  const openEdit = (c: CustomerRow) => { setEditing(c); setOpen(true); };

  const onDelete = async (c: CustomerRow) => {
    if (!confirm(t('customers.deleteConfirm', { name: c.full_name }))) return;
    try { await del.mutateAsync(c.id); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      alert(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  return (
    <>
      <PageHeader
        kicker={`BUSINESS · ${t('nav.customers').toUpperCase()}`}
        title={t('nav.customers')}
        subtitle={t('customers.subtitle', { count: query.data?.total ?? 0 })}
        actions={
          <DesktopActionBar>
            <Button variant="outline" size="md" onClick={() => setInviteOpen(true)}>
              <Link2 size={16} /> {t('customers.inviteLink')}
            </Button>
            <Button variant="primary" size="md" onClick={openCreate}>
              <Plus size={16} /> {t('customers.create')}
            </Button>
          </DesktopActionBar>
        }
      />

      <div className="card overflow-hidden p-0">
        <div className="hidden grid-cols-[1.4fr_180px_140px_140px_120px_120px_64px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid">
          <span>{t('customers.colCustomer')}</span>
          <span>{t('customers.colPhone')}</span>
          <span>{t('customers.colPassport')}</span>
          <span>{t('customers.colJshshir')}</span>
          <span>{t('customers.colStatus')}</span>
          <span className="text-right">{t('customers.colJoined')}</span>
          <span className="text-right">{t('common.edit')}</span>
        </div>

        {query.isLoading && <div className="px-6 py-12 text-center text-sm text-muted">{t('common.loading')}</div>}
        {query.isError && (
          <div className="px-6 py-12 text-center text-sm text-danger">
            {t('common.errorLoading')} · {(query.error as Error)?.message}
          </div>
        )}
        {!query.isLoading && rows.length === 0 && <EmptyCustomers />}

        <ul>
          {rows.map((c) => (
            <li key={c.id}
                className="grid grid-cols-[1fr_auto] gap-3 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[1.4fr_180px_140px_140px_120px_120px_64px] md:items-center">
              <button onClick={() => openEdit(c)} className="flex items-center gap-3 min-w-0 text-left">
                <Avatar name={c.full_name} size="sm" />
                <div className="min-w-0">
                  <div className="truncate font-medium">{c.full_name}</div>
                  <div className="truncate text-[12px] text-muted">{c.address ?? '—'}</div>
                </div>
              </button>
              <div className="text-right text-sm md:text-left md:text-ink-soft">{c.phone}</div>
              <div className="hidden text-sm text-ink-soft md:block">{c.passport_id ?? '—'}</div>
              <div className="hidden text-sm tabular-nums text-ink-soft md:block">{c.jshshir ?? '—'}</div>
              <div className="hidden md:block"><StatusBadge status={c.status} /></div>
              <div className="hidden text-sm tabular-nums text-muted md:text-right md:block">{shortDate(c.created_at)}</div>
              <div className="hidden md:flex md:justify-end md:gap-1">
                <button onClick={() => openEdit(c)} title={t('common.edit')}
                        className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:text-ink hover:bg-ink/5">
                  <Pencil size={14} />
                </button>
                <button onClick={() => onDelete(c)} title={t('common.delete')}
                        disabled={del.isPending}
                        className="grid h-8 w-8 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40">
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <CustomerModal open={open} onClose={() => setOpen(false)} existing={editing} />
      <InvitationLinkModal open={inviteOpen} onClose={() => setInviteOpen(false)} kind="customer" />
    </>
  );
}

function EmptyCustomers() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <Users size={20} className="text-muted" />
      <h3 className="text-lg font-semibold">{t('customers.emptyTitle')}</h3>
      <p className="max-w-md text-sm text-muted">{t('customers.emptyBody')}</p>
    </div>
  );
}

// Re-export for InstallmentsPage / ProductsPage that need an empty state.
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
