import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Link2, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { MobileHeader, FilterMenu } from '@/components/mobile/primitives';
import { SearchInput } from '@/components/ui/SearchInput';
import { confirmDialog, toast } from '@/lib/feedback';
import { apiErrorMessage, isNotFound } from '@/lib/errors';
import { useTenantCustomers, type CustomerRow } from '@/lib/queries';
import {
  useApproveCustomer, useDeleteCustomer, useRejectCustomer,
} from '@/lib/mutations';
import { shortDate } from '@/lib/format';
import { CustomerModal } from './_modals/CustomerModal';
import { InvitationLinkModal } from './_modals/InvitationLinkModal';

type StatusFilter = '' | 'pending' | 'active' | 'blocked';

export default function TenantCustomersPage() {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);
  const query = useTenantCustomers({
    ...(statusFilter ? { status_filter: statusFilter } : {}),
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
  });
  const rows = query.data?.items ?? [];
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const del      = useDeleteCustomer();
  const approve  = useApproveCustomer();
  const reject   = useRejectCustomer();

  // Always re-fetch to keep the badge count accurate when the user toggles
  // between filters. Cheap enough at this volume.
  const pendingCountQuery = useTenantCustomers({ status_filter: 'pending' });
  const pendingCount = pendingCountQuery.data?.total ?? 0;

  const openCreate = () => { setEditing(null); setOpen(true); };
  const openEdit = (c: CustomerRow) => { setEditing(c); setOpen(true); };

  const onDelete = async (c: CustomerRow) => {
    if (!(await confirmDialog({ message: t('customers.deleteConfirm', { name: c.full_name }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await del.mutateAsync(c.id);
      toast.success(t('customers.deleted', { defaultValue: "Mijoz o'chirildi" }));
    } catch (ex) {
      // 404 → the customer is already gone; the list has been refreshed
      // (onSettled), so treat it as a no-op rather than a scary error.
      if (isNotFound(ex)) { toast.info(t('customers.alreadyDeleted', { defaultValue: "Mijoz allaqachon o'chirilgan" })); return; }
      toast.error(apiErrorMessage(ex));
    }
  };

  const onApprove = async (c: CustomerRow) => {
    try { await approve.mutateAsync(c.id); }
    catch (ex) { toast.error(apiErrorMessage(ex)); }
  };
  const onReject = async (c: CustomerRow) => {
    if (!(await confirmDialog({ message: t('customers.rejectConfirm', { name: c.full_name, defaultValue: `Reject ${c.full_name}?` }), danger: true, confirmLabel: t('customers.reject', { defaultValue: 'Rad etish' }) }))) return;
    try { await reject.mutateAsync(c.id); }
    catch (ex) { toast.error(apiErrorMessage(ex)); }
  };

  return (
    <>
      <div className="hidden md:block">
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
      </div>

      <div className="md:hidden">
        <MobileHeader
          title={t('nav.customers')}
          subtitle={t('customers.subtitle', { count: query.data?.total ?? 0 })}
          onAdd={openCreate}
          addLabel={t('customers.create')}
        />
      </div>

      {/* Status filter behind a button (consistent with platform Tenants).
          Pending count is surfaced inside the panel so new sign-ups stay visible. */}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={t('customers.searchPh', { defaultValue: 'Ism yoki telefon bo‘yicha qidirish…' })}
        />
        <FilterMenu
          value={statusFilter}
          onChange={setStatusFilter}
          label={t('common.filter')}
          options={[
            { key: '',        label: t('customers.filterAll',     { defaultValue: 'Hammasi' }) },
            { key: 'pending', label: t('customers.filterPending', { defaultValue: 'Tasdiqlash kutilmoqda' }), count: pendingCount || undefined },
            { key: 'active',  label: t('customers.filterActive',  { defaultValue: 'Faol' }) },
            { key: 'blocked', label: t('customers.filterBlocked', { defaultValue: 'Bloklangan' }) },
          ]}
        />
      </div>

      {/* ── Mobile card list ─────────────────────────────────────────── */}
      <div className="md:hidden">
        {query.isLoading && <div className="rounded-card border border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!query.isLoading && rows.length === 0 && (
          <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('customers.emptyTitle')}</div>
        )}
        <ul className="space-y-2.5">
          {rows.map((c) => (
            <li key={c.id} className="rounded-card border border-line bg-surface p-4">
              <div className="flex items-center gap-3">
                <Avatar name={c.full_name} size="sm" />
                <button onClick={() => openEdit(c)} className="min-w-0 flex-1 text-left">
                  <div className="truncate text-sm font-semibold">{c.full_name}</div>
                  <div className="truncate text-[11px] text-muted">{c.phone}{c.address ? ` · ${c.address}` : ''}</div>
                </button>
                <StatusBadge status={c.status} />
              </div>
              {c.status === 'pending' && (
                <div className="mt-3 flex gap-2">
                  <button onClick={() => onApprove(c)} disabled={approve.isPending}
                          className="flex-1 rounded-pill border border-success/30 bg-success/10 py-2 text-[12px] font-semibold text-success disabled:opacity-40">
                    <Check size={13} className="-mt-0.5 mr-1 inline" />{t('customers.approve', { defaultValue: 'Tasdiqlash' })}
                  </button>
                  <button onClick={() => onReject(c)} disabled={reject.isPending}
                          className="flex-1 rounded-pill border border-line py-2 text-[12px] font-semibold text-danger disabled:opacity-40">
                    {t('customers.reject', { defaultValue: 'Rad etish' })}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="hidden md:block card overflow-hidden p-0">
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
                {/* Approve/reject only appear for pending customers — keeps
                    the row chrome quiet for the 95% case. */}
                {c.status === 'pending' && (
                  <>
                    <button onClick={() => onApprove(c)} title={t('customers.approve', { defaultValue: 'Tasdiqlash' })}
                            disabled={approve.isPending}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-success/30 bg-[color:var(--c-success-soft,#e6f4ec)] text-success hover:bg-success hover:text-white disabled:opacity-40">
                      <Check size={14} />
                    </button>
                    <button onClick={() => onReject(c)} title={t('customers.reject', { defaultValue: 'Rad etish' })}
                            disabled={reject.isPending}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40">
                      <X size={14} />
                    </button>
                  </>
                )}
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
