import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Plus, Send, Users, X } from 'lucide-react';
import { shareViaTelegram } from '@/lib/telegram';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { MobileHeader } from '@/components/mobile/primitives';
import { SearchInput } from '@/components/ui/SearchInput';
import { SkeletonList } from '@/components/ui/Skeleton';
import {
  FilterButton, FilterDrawer, RadioGroup, DateRangeGroup,
  matchesDatePreset, type DatePreset,
} from '@/components/ui/FilterDrawer';
import { DetailModal } from '@/components/ui/DetailModal';
import { confirmDialog, toast } from '@/lib/feedback';
import { apiErrorMessage, isNotFound } from '@/lib/errors';
import { useTenantCustomers, type CustomerRow } from '@/lib/queries';
import { useApproveCustomer, useDeleteCustomer, useRejectCustomer, useResendCustomerInvite } from '@/lib/mutations';
import { shortDate, money } from '@/lib/format';
import { useSubmitGuard } from '@/hooks/useSubmitGuard';
import { CustomerModal } from './_modals/CustomerModal';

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
    limit: 200,
    ...(statusFilter ? { status_filter: statusFilter } : {}),
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
  });
  const serverRows = useMemo(() => query.data?.items ?? [], [query.data]);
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
  const [detail, setDetail] = useState<CustomerRow | null>(null);

  const del = useDeleteCustomer();
  const approve = useApproveCustomer();
  const reject = useRejectCustomer();
  const resendInvite = useResendCustomerInvite();
  // Synchronous one-shot guards — block a double-tap from firing two
  // approve/reject mutations before react-query's isPending flips.
  const approveGuard = useSubmitGuard();
  const rejectGuard = useSubmitGuard();

  const openCreate = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (c: CustomerRow) => { setDetail(null); setEditing(c); setFormOpen(true); };

  const onDelete = async (c: CustomerRow) => {
    if (!(await confirmDialog({ message: t('customers.deleteConfirm', { name: c.full_name }), danger: true, confirmLabel: t('common.delete') }))) return;
    // Close the profile immediately so the delete button's loading/size-shift
    // flicker is never shown; the request finishes in the background.
    setDetail(null);
    try {
      await del.mutateAsync(c.id);
      toast.success(t('customers.deleted', { defaultValue: "Mijoz o'chirildi" }));
    } catch (ex) {
      if (isNotFound(ex)) { toast.info(t('customers.alreadyDeleted', { defaultValue: "Mijoz allaqachon o'chirilgan" })); return; }
      toast.error(apiErrorMessage(ex));
    }
  };
  const onApprove = (c: CustomerRow) => approveGuard.run(async () => {
    try { await approve.mutateAsync(c.id); setDetail(null); toast.success(t('customers.approved', { defaultValue: 'Tasdiqlandi' })); }
    catch (ex) { toast.error(apiErrorMessage(ex)); }
  });
  const onReject = async (c: CustomerRow) => {
    if (!(await confirmDialog({ message: t('customers.rejectConfirm', { name: c.full_name, defaultValue: `Reject ${c.full_name}?` }), danger: true, confirmLabel: t('customers.reject', { defaultValue: 'Rad etish' }) }))) return;
    await rejectGuard.run(async () => {
      try { await reject.mutateAsync(c.id); setDetail(null); toast.success(t('customers.rejected', { defaultValue: 'Rad etildi' })); }
      catch (ex) { toast.error(apiErrorMessage(ex)); }
    });
  };

  const passport = (c: CustomerRow) =>
    [c.passport_series, c.passport_number].filter(Boolean).join(' ') || c.passport_id || null;

  // Desktop (md+) table columns. Mobile keeps the RowCard list below.
  const cols: Column<CustomerRow>[] = [
    {
      key: 'name', label: t('customers.colName', { defaultValue: 'Mijoz' }), width: '1.5fr',
      sortValue: (c) => c.full_name.toLowerCase(),
      render: (c) => (
        <span className="flex min-w-0 items-center gap-2">
          <Avatar name={c.full_name} size="sm" />
          <span className="truncate font-medium">{c.full_name}</span>
        </span>
      ),
    },
    {
      key: 'phone', label: t('customers.phone', 'Telefon'), width: '1fr',
      render: (c) => (
        <span className="block min-w-0">
          <span className="block truncate tabular-nums">{c.phone}</span>
          {c.secondary_phone && <span className="block truncate text-[11px] tabular-nums text-muted">{c.secondary_phone}</span>}
        </span>
      ),
    },
    {
      key: 'doc', label: t('customers.passport', 'Passport / JSHSHIR'), width: '1fr',
      render: (c) => <span className="block truncate text-[13px] text-muted">{passport(c) ?? c.jshshir ?? '—'}</span>,
    },
    {
      key: 'status', label: t('customers.colStatus', 'Holat'), width: '112px',
      render: (c) => <StatusBadge status={c.status} />, sortValue: (c) => c.status,
    },
    {
      key: 'tg', label: 'Telegram', width: '120px',
      sortValue: (c) => (c.telegram_id ? 1 : 0),
      render: (c) => c.telegram_id
        ? <Badge tone="success">{t('customers.tgLinkedShort', { defaultValue: 'Ulangan' })}</Badge>
        : <span className="text-[12px] text-muted">{t('customers.tgUnlinkedShort', { defaultValue: 'Ulanmagan' })}</span>,
    },
    {
      key: 'joined', label: t('customers.colJoined', 'Qo‘shildi'), width: '110px', align: 'right',
      sortValue: (c) => c.created_at ?? '',
      render: (c) => <span className="tabular-nums text-[12px] text-muted">{shortDate(c.created_at)}</span>,
    },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          title={t('nav.customers')}
          actions={
            <DesktopActionBar>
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
        <>
          {/* Desktop (md+): paginated, sortable table. */}
          <div className="hidden md:block">
            <DataTable<CustomerRow>
              columns={cols}
              rows={rows}
              isError={query.isError}
              onRetry={() => query.refetch()}
              rowKey={(c) => c.id}
              onRowClick={(c) => setDetail(c)}
              pageSize={25}
            />
          </div>
          {/* Mobile (<md): rich cards (unchanged). */}
          <ul className="space-y-2 md:hidden">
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
        </>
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
            <Button variant="outline" size="md" onClick={() => onReject(detail)} loading={reject.isPending || rejectGuard.pending}
              className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]">
              <X size={15} /> {t('customers.reject', { defaultValue: 'Rad etish' })}
            </Button>
            <Button variant="primary" size="md" onClick={() => onApprove(detail)} loading={approve.isPending || approveGuard.pending}>
              <Check size={15} /> {t('customers.approve', { defaultValue: 'Tasdiqlash' })}
            </Button>
          </>
        ) : undefined}
      >
        {detail && (
          <div className="space-y-5">
            {/* Identity band */}
            <div className="flex items-center gap-3">
              <Avatar name={detail.full_name} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-base font-semibold">{detail.full_name}</div>
                {detail.phone && <a href={`tel:${detail.phone}`} className="text-sm text-accent">{detail.phone}</a>}
              </div>
              <Badge tone={detail.telegram_id ? 'success' : 'neutral'} className="shrink-0">
                {detail.telegram_id
                  ? t('customers.tgLinked', { defaultValue: 'Telegram ✓' })
                  : t('customers.tgUnlinked', { defaultValue: 'Telegram ulanmagan' })}
              </Badge>
            </div>

            <ProfileSection title={t('customers.secPersonal', { defaultValue: 'Shaxsiy' })} rows={[
              [t('customers.passport', 'Passport'), passport(detail)],
              ['JSHSHIR', detail.jshshir],
              [t('customers.birthdate', "Tug'ilgan sana"), detail.birthdate ? shortDate(detail.birthdate) : null],
            ]} />
            <ProfileSection title={t('customers.secContact', { defaultValue: 'Aloqa' })} rows={[
              [t('customers.secondaryPhone', "Qo'shimcha telefon"), detail.secondary_phone ? <a href={`tel:${detail.secondary_phone}`} className="text-accent">{detail.secondary_phone}</a> : null],
              [t('customers.address', 'Manzil'), detail.address],
            ]} />
            <ProfileSection title={t('customers.secWork', { defaultValue: 'Ish / daromad' })} rows={[
              [t('customers.employmentPlace', 'Ish joyi'), detail.employment_place],
              [t('customers.monthlyIncome', 'Oylik daromad'), detail.monthly_income ? money(detail.monthly_income) : null],
            ]} />
            {detail.notes && (
              <section>
                <div className="mb-1.5 text-[11px] uppercase tracking-wider text-muted">{t('customers.notes', 'Izoh')}</div>
                <p className="rounded-xl border border-line bg-surface px-3 py-2 text-sm">{detail.notes}</p>
              </section>
            )}
            {!detail.telegram_id && <ResendInvite key={detail.id} customerId={detail.id} resend={resendInvite} />}
            <div className="text-[12px] text-muted">{t('customers.colJoined', 'Qo‘shildi')}: {shortDate(detail.created_at)}</div>
          </div>
        )}
      </DetailModal>

      <CustomerModal open={formOpen} onClose={() => setFormOpen(false)} existing={editing} />
    </>
  );
}

/** Re-mint a one-time join link for a customer who hasn't linked Telegram yet,
 *  then show the link inline with a Copy button. */
function ResendInvite({ customerId, resend }: { customerId: string; resend: ReturnType<typeof useResendCustomerInvite> }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const onResend = async () => {
    try {
      const r = await resend.mutateAsync(customerId);
      setUrl(r.url);
    } catch (ex) { toast.error(apiErrorMessage(ex)); }
  };
  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable — user can select manually */ }
  };

  return (
    <section>
      {url ? (
        <div className="rounded-xl border border-success/30 bg-[color:var(--c-success-soft)] p-3">
          <p className="mb-2 text-[12px] text-muted">
            {t('customers.inviteLinkNote', { defaultValue: 'Bu havolani mijozga yuboring — u ochgach Telegram orqali ulanadi.' })}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={copy} title={t('common.copy', { defaultValue: 'Nusxalash' }) ?? ''}
                    className="flex-1 cursor-pointer truncate rounded-lg border border-line bg-surface px-3 py-2 text-left font-mono text-[12px]">
              {copied
                ? <span className="inline-flex items-center gap-1 text-success"><Check size={13} /> {t('common.copied', { defaultValue: 'Nusxalandi' })}</span>
                : url}
            </button>
            <Button variant="primary" size="md"
                    onClick={() => shareViaTelegram(url, t('customers.inviteShareText', { defaultValue: 'Muddato — bo‘lib to‘lashga qo‘shiling' }))}>
              <Send size={15} /> {t('common.share', { defaultValue: 'Ulashish' })}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="md" onClick={onResend} loading={resend.isPending}>
          <Send size={15} /> {t('customers.resendInvite', { defaultValue: 'Qo‘shilish havolasini qayta yuborish' })}
        </Button>
      )}
    </section>
  );
}

/** A titled group of label/value cards — only renders fields that have a value,
 *  and hides the whole section when none do. Powers the customer profile card. */
function ProfileSection({ title, rows }: { title: string; rows: [string, React.ReactNode][] }) {
  const visible = rows.filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (visible.length === 0) return null;
  return (
    <section>
      <div className="mb-1.5 text-[11px] uppercase tracking-wider text-muted">{title}</div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visible.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-surface px-3 py-2">
            <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
            <div className="mt-0.5 text-sm">{value}</div>
          </div>
        ))}
      </div>
    </section>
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
