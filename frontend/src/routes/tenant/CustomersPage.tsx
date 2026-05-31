import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Link2, Plus, Users, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { MobileHeader } from '@/components/mobile/primitives';
import { SearchInput } from '@/components/ui/SearchInput';
import { SkeletonList } from '@/components/ui/Skeleton';
import {
  FilterButton, FilterDrawer, RadioGroup, DateRangeGroup,
  matchesDatePreset, type DatePreset,
} from '@/components/ui/FilterDrawer';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { confirmDialog, toast } from '@/lib/feedback';
import { apiErrorMessage, isNotFound } from '@/lib/errors';
import { useTenantCustomers, type CustomerRow } from '@/lib/queries';
import { useApproveCustomer, useDeleteCustomer, useRejectCustomer } from '@/lib/mutations';
import { shortDate, money } from '@/lib/format';
import { CustomerModal } from './_modals/CustomerModal';
import { InvitationLinkModal } from './_modals/InvitationLinkModal';

type StatusFilter = '' | 'pending' | 'active' | 'blocked';

export default function TenantCustomersPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);

  const query = useTenantCustomers({
    ...(statusFilter ? { status_filter: statusFilter } : {}),
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
  });
  const serverRows = query.data?.items ?? [];
  // Time is the only client-side refinement (backend has no date param yet).
  const rows = useMemo(
    () => serverRows.filter((c) => matchesDatePreset(c.created_at, datePreset)),
    [serverRows, datePreset],
  );

  const pendingCountQuery = useTenantCustomers({ status_filter: 'pending' });
  const pendingCount = pendingCountQuery.data?.total ?? 0;
  const activeFilters = (statusFilter ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [detail, setDetail] = useState<CustomerRow | null>(null);

  const del = useDeleteCustomer();
  const approve = useApproveCustomer();
  const reject = useRejectCustomer();

  const openCreate = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (c: CustomerRow) => { setDetail(null); setEditing(c); setFormOpen(true); };

  const onDelete = async (c: CustomerRow) => {
    if (!(await confirmDialog({ message: t('customers.deleteConfirm', { name: c.full_name }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await del.mutateAsync(c.id);
      setDetail(null);
      toast.success(t('customers.deleted', { defaultValue: "Mijoz o'chirildi" }));
    } catch (ex) {
      if (isNotFound(ex)) { setDetail(null); toast.info(t('customers.alreadyDeleted', { defaultValue: "Mijoz allaqachon o'chirilgan" })); return; }
      toast.error(apiErrorMessage(ex));
    }
  };
  const onApprove = async (c: CustomerRow) => {
    try { await approve.mutateAsync(c.id); setDetail(null); toast.success(t('customers.approved', { defaultValue: 'Tasdiqlandi' })); }
    catch (ex) { toast.error(apiErrorMessage(ex)); }
  };
  const onReject = async (c: CustomerRow) => {
    if (!(await confirmDialog({ message: t('customers.rejectConfirm', { name: c.full_name, defaultValue: `Reject ${c.full_name}?` }), danger: true, confirmLabel: t('customers.reject', { defaultValue: 'Rad etish' }) }))) return;
    try { await reject.mutateAsync(c.id); setDetail(null); toast.success(t('customers.rejected', { defaultValue: 'Rad etildi' })); }
    catch (ex) { toast.error(apiErrorMessage(ex)); }
  };

  const passport = (c: CustomerRow) =>
    [c.passport_series, c.passport_number].filter(Boolean).join(' ') || c.passport_id || null;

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

      {/* Standard toolbar: one search box (searches name, phone, passport, JSHSHIR,
          address) + a single Filtr button that opens the drawer. */}
      <div className="mb-4 flex items-center gap-2">
        <SearchInput value={search} onChange={setSearch} className="flex-1"
          placeholder={t('customers.searchPh', { defaultValue: 'Ism, telefon, passport yoki JSHSHIR…' })} />
        <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
      </div>

      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        onClear={() => { setStatusFilter(''); setDatePreset('all'); }}>
        <RadioGroup<StatusFilter>
          label={t('customers.colStatus', 'Holat')}
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: '', label: t('common.all', 'Hammasi') },
            { value: 'pending', label: t('status.pending', 'Kutilmoqda'), count: pendingCount },
            { value: 'active', label: t('status.active', 'Faol') },
            { value: 'blocked', label: t('status.blocked', 'Bloklangan') },
          ]}
        />
        <DateRangeGroup value={datePreset} onChange={setDatePreset} />
      </FilterDrawer>

      {/* ── One list layout, no inline action buttons ─────────────────── */}
      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <div className="card px-6 py-12 text-center text-sm text-danger">
          {t('common.errorLoading')} · {(query.error as Error)?.message}
        </div>
      ) : rows.length === 0 ? (
        <EmptyCustomers searching={!!debouncedSearch || activeFilters > 0} />
      ) : (
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id}>
              <RowCard
                initial={c.full_name}
                title={c.full_name}
                subtitle={[c.phone, passport(c), c.jshshir].filter(Boolean).join(' · ') || '—'}
                leftBadge={<StatusBadge status={c.status} />}
                trailing={<span className="hidden text-[12px] tabular-nums text-muted sm:block">{shortDate(c.created_at)}</span>}
                onClick={() => setDetail(c)}
              />
            </li>
          ))}
        </ul>
      )}

      {/* Detail popup — Close top-right, context-aware actions bottom-right. */}
      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.full_name ?? ''}
        subtitle={detail ? <StatusBadge status={detail.status} /> : undefined}
        onEdit={detail ? () => openEdit(detail) : undefined}
        onDelete={detail ? () => onDelete(detail) : undefined}
        deleting={del.isPending}
        actions={detail?.status === 'pending' ? (
          <>
            <Button variant="outline" size="md" onClick={() => onReject(detail)} loading={reject.isPending}
              className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]">
              <X size={15} /> {t('customers.reject', { defaultValue: 'Rad etish' })}
            </Button>
            <Button variant="primary" size="md" onClick={() => onApprove(detail)} loading={approve.isPending}>
              <Check size={15} /> {t('customers.approve', { defaultValue: 'Tasdiqlash' })}
            </Button>
          </>
        ) : undefined}
      >
        {detail && (
          <DefList>
            <DefRow label={<span className="inline-flex items-center gap-2"><Avatar name={detail.full_name} size="sm" /> {t('customers.fullName', 'F.I.Sh.')}</span>}>{detail.full_name}</DefRow>
            <DefRow label={t('customers.phone', 'Telefon')}>{detail.phone}</DefRow>
            <DefRow label={t('customers.secondaryPhone', "Qo'shimcha telefon")}>{detail.secondary_phone}</DefRow>
            <DefRow label={t('customers.passport', 'Passport')}>{passport(detail)}</DefRow>
            <DefRow label="JSHSHIR">{detail.jshshir}</DefRow>
            <DefRow label={t('customers.birthdate', "Tug'ilgan sana")}>{detail.birthdate ? shortDate(detail.birthdate) : null}</DefRow>
            <DefRow label={t('customers.address', 'Manzil')}>{detail.address}</DefRow>
            <DefRow label={t('customers.employmentPlace', 'Ish joyi')}>{detail.employment_place}</DefRow>
            <DefRow label={t('customers.monthlyIncome', 'Oylik daromad')}>{detail.monthly_income ? money(detail.monthly_income) : null}</DefRow>
            <DefRow label={t('customers.notes', 'Izoh')}>{detail.notes}</DefRow>
            <DefRow label={t('customers.colJoined', 'Qo‘shildi')}>{shortDate(detail.created_at)}</DefRow>
          </DefList>
        )}
      </DetailModal>

      <CustomerModal open={formOpen} onClose={() => setFormOpen(false)} existing={editing} />
      <InvitationLinkModal open={inviteOpen} onClose={() => setInviteOpen(false)} kind="customer" />
    </>
  );
}

function EmptyCustomers({ searching }: { searching?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
      <Users size={20} className="text-muted" />
      <h3 className="text-lg font-semibold">{searching ? t('common.noResults', 'Topilmadi') : t('customers.emptyTitle')}</h3>
      {!searching && <p className="max-w-md text-sm text-muted">{t('customers.emptyBody')}</p>}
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
