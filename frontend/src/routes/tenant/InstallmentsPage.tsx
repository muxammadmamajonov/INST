import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ban, Banknote, Bell, CalendarClock, CreditCard, FileText, Loader2, Pencil, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { useTenantInstallments, useTenantInstallmentDetail, type InstallmentRow, type InstallmentDetail as InstallmentDetailType } from '@/lib/queries';
import {
  useRemindInstallment, useRecordTenantPayment,
  useCancelInstallment, useRescheduleInstallment,
} from '@/lib/mutations';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import {
  FilterButton, FilterDrawer, RadioGroup, DateRangeGroup,
  matchesDatePreset, type DatePreset,
} from '@/components/ui/FilterDrawer';
import { MoneyInput } from '@/components/ui/FormFields';
import { DatePicker } from '@/components/ui/DatePicker';
import { ImageUploadField } from '@/components/ui/ImageUploadField';
import { useSession } from '@/store/session';
import { api } from '@/lib/api';
import { money, shortDate } from '@/lib/format';
import { SegmentBar, MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { EmptyCard } from './CustomersPage';
import { InstallmentModal } from './_modals/InstallmentModal';

type StatusFilter = 'all' | 'active' | 'overdue' | 'completed';
type SortKey = 'new' | 'due' | 'remaining' | 'overdue';

/** Whole days a contract is past its next due date (0 unless overdue). */
function overdueDays(r: InstallmentRow): number {
  if (r.status !== 'overdue' || !r.next_due_date) return 0;
  const due = new Date(r.next_due_date).getTime();
  if (Number.isNaN(due)) return 0;
  return Math.max(0, Math.floor((Date.now() - due) / 86_400_000));
}

export default function TenantInstallmentsPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);
  const query = useTenantInstallments(debouncedSearch ? { q: debouncedSearch } : undefined);
  const rows = useMemo(() => query.data?.items ?? [], [query.data]);
  const [open, setOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilter = (['all', 'active', 'overdue', 'completed'] as const)
    .find((s) => s === searchParams.get('status')) ?? 'all';
  const [filter, setFilter] = useState<StatusFilter>(initialFilter);
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [sort, setSort] = useState<SortKey>('new');
  const [filterOpen, setFilterOpen] = useState(false);
  const remind = useRemindInstallment();
  const [remindingId, setRemindingId] = useState<string | null>(null);
  // (#414) The open contract lives in the URL (?installment=<id>), matching the
  // SettingsShell ?tab= pattern: the detail survives refresh, is shareable, and
  // setSearchParams pushes a history entry so Back closes the modal instead of
  // leaving the list. Same setter name keeps the call sites unchanged.
  const detailId = searchParams.get('installment');
  const setDetailId = (id: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('installment', id);
    else next.delete('installment');
    setSearchParams(next);
  };
  const [editing, setEditing] = useState<InstallmentDetailType | null>(null);

  // Deep-link from the Overview "overdue"/"due-today" tap-through.
  useEffect(() => {
    const s = searchParams.get('status');
    if (s && (['active', 'overdue', 'completed'] as string[]).includes(s)) {
      setFilter(s as StatusFilter);
    }
  }, [searchParams]);

  const onRemind = async (i: InstallmentRow) => {
    setRemindingId(i.id);
    try {
      const r = await remind.mutateAsync(i.id);
      if (r.sent) toast.success(t('installments.remindSent', 'Eslatma Telegram orqali yuborildi'));
      else if (r.phone) {
        toast.info(t('installments.remindNoTg', 'Telegram ulanmagan — qo‘ng‘iroq qiling'));
        window.location.href = `tel:${r.phone}`;
      }
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    } finally {
      setRemindingId(null);
    }
  };

  const counts: Record<StatusFilter, number> = {
    all: rows.length,
    active: rows.filter((r) => r.status === 'active').length,
    overdue: rows.filter((r) => r.status === 'overdue').length,
    completed: rows.filter((r) => r.status === 'completed').length,
  };
  const remainingOf = (r: InstallmentRow) => Math.max(0, r.principal - r.paid_amount);
  const filteredRows = useMemo(() => (filter === 'all' ? rows : rows.filter((r) => r.status === filter))
    .filter((r) => matchesDatePreset(r.start_date, datePreset))
    .slice()
    .sort((a, b) => {
      if (sort === 'remaining') return remainingOf(b) - remainingOf(a);
      if (sort === 'due') return (a.next_due_date ?? '9999').localeCompare(b.next_due_date ?? '9999');
      if (sort === 'overdue') {
        const ao = a.status === 'overdue' ? 1 : 0;
        const bo = b.status === 'overdue' ? 1 : 0;
        if (ao !== bo) return bo - ao;
        return remainingOf(b) - remainingOf(a);
      }
      return 0; // 'new' — keep server order (created desc)
    }), [rows, filter, datePreset, sort]);

  const activeFilters = (filter !== 'all' ? 1 : 0) + (datePreset !== 'all' ? 1 : 0) + (sort !== 'new' ? 1 : 0);

  // Desktop (md+) dense table columns. Mobile keeps the RowCard list below.
  const cols: Column<InstallmentRow>[] = [
    {
      key: 'customer', label: t('installments.colCustomer', { defaultValue: 'Mijoz' }), width: '1.5fr',
      render: (r) => <span className="block truncate font-medium">{r.customer_name ?? (r.contract_number ?? r.reference ?? r.id.slice(0, 8))}</span>,
      sortValue: (r) => (r.customer_name ?? '').toLowerCase(),
    },
    {
      key: 'contract', label: t('installments.colContract', { defaultValue: 'Shartnoma' }), width: '1fr',
      render: (r) => <span className="block truncate font-mono text-[12px] text-muted">{r.contract_number ?? r.reference ?? r.id.slice(0, 8)}</span>,
    },
    {
      key: 'status', label: t('installments.colStatus', 'Holat'), width: '116px',
      render: (r) => <StatusBadge status={r.status} />, sortValue: (r) => r.status,
    },
    {
      key: 'progress', label: t('installments.colProgress', { defaultValue: "To'lov" }), width: '84px',
      render: (r) => <span className="tabular-nums text-[13px]">{r.paid_count}/{r.months}</span>,
      sortValue: (r) => r.paid_count / Math.max(1, r.months),
    },
    {
      key: 'remaining', label: t('installments.remainingShort', 'qoldi'), width: '130px', align: 'right',
      render: (r) => <span className="tabular-nums">{money(remainingOf(r))}</span>, sortValue: (r) => remainingOf(r),
    },
    {
      key: 'due', label: t('installments.colDue', { defaultValue: 'Muddat' }), width: '124px', align: 'right',
      sortValue: (r) => r.next_due_date ?? '9999',
      render: (r) => {
        const od = overdueDays(r);
        return (
          <span className="block">
            <span className="block tabular-nums text-[12px] text-muted">{shortDate(r.next_due_date)}</span>
            {od > 0 && (
              <span className="block text-[11px] font-medium text-[color:var(--c-danger-strong)]">
                {t('installments.overdueDays', { n: od, defaultValue: `${od} kun kechikkan` })}
              </span>
            )}
          </span>
        );
      },
    },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.installments').toUpperCase()}`}
          title={t('nav.installments')}
          subtitle={t('installments.subtitle', { count: query.data?.total ?? 0 })}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> {t('common.newInstallment')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>

      <div className="md:hidden">
        <MobileHeader
          title={t('nav.installments')}
          subtitle={t('installments.mobileSub', { active: counts.active, overdue: counts.overdue, defaultValue: '{{active}} faol · {{overdue}} o\'tgan' })}
          onAdd={() => setOpen(true)}
          addLabel={t('common.newInstallment')}
        />
      </div>

      <div className="mb-4 flex items-center gap-2">
        <SearchInput value={search} onChange={setSearch} className="flex-1"
          placeholder={t('installments.searchPh', { defaultValue: 'Shartnoma yoki mijoz bo‘yicha qidirish…' })} />
        <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
      </div>

      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        onClear={() => { setFilter('all'); setDatePreset('all'); setSort('new'); }}>
        <RadioGroup<StatusFilter>
          label={t('installments.colStatus', 'Holat')}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('common.all', 'Hammasi'), count: counts.all },
            { value: 'active', label: t('status.active'), count: counts.active },
            { value: 'overdue', label: t('status.overdue'), count: counts.overdue },
            { value: 'completed', label: t('status.completed'), count: counts.completed },
          ]}
        />
        <DateRangeGroup value={datePreset} onChange={setDatePreset} />
        <RadioGroup<SortKey>
          label={t('common.sort', 'Saralash')}
          value={sort}
          onChange={setSort}
          options={[
            { value: 'new', label: t('installments.sortNew', 'Eng yangi') },
            { value: 'due', label: t('installments.sortDue', 'To‘lov muddati') },
            { value: 'overdue', label: t('installments.sortOverdue', 'Kechikkanlar') },
            { value: 'remaining', label: t('installments.sortRemaining', 'Qoldiq (katta)') },
          ]}
        />
      </FilterDrawer>

      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <ErrorCard onRetry={() => query.refetch()} />
      ) : filteredRows.length === 0 ? (
        activeFilters > 0 ? (
          /* (#456) An Overview KPI deep-link (?status=…) can land on an empty
             list. Name the active filter and offer a one-tap clear so the
             empty state reads as "the filter excluded everything", not "the
             KPI lied". */
          <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
            <CreditCard size={20} className="text-muted" />
            <h3 className="text-base font-semibold">
              {filter !== 'all'
                ? t('installments.emptyFiltered', { status: t(`status.${filter}`), defaultValue: '"{{status}}" bo‘yicha shartnoma topilmadi' })
                : t('common.noResults', 'Topilmadi')}
            </h3>
            <p className="max-w-md text-[13px] text-muted">
              {t('installments.emptyFilteredHint', 'Filtrlarni tozalab, barcha shartnomalarni ko‘ring')}
            </p>
            <Button variant="outline" size="md"
                    onClick={() => { setFilter('all'); setDatePreset('all'); setSort('new'); }}>
              {t('common.clear', 'Tozalash')}
            </Button>
          </div>
        ) : (
          <EmptyCard
            icon={<CreditCard size={20} className="text-muted" />}
            title={debouncedSearch ? t('common.noResults', 'Topilmadi') : t('installments.emptyTitle')}
            body={debouncedSearch ? '' : t('installments.emptyBody')}
          />
        )
      ) : (
        <>
          {/* Desktop (md+): dense, sortable, paginated table — full-width scannable. */}
          <div className="hidden md:block">
            <DataTable<InstallmentRow>
              columns={cols}
              rows={filteredRows}
              isError={query.isError}
              onRetry={() => query.refetch()}
              rowKey={(r) => r.id}
              onRowClick={(r) => setDetailId(r.id)}
              pageSize={25}
            />
          </div>
          {/* Mobile (<md): rich cards (unchanged). */}
          <ul className="space-y-2 md:hidden">
            {filteredRows.map((i) => {
              const remaining = Math.max(0, i.principal - i.paid_amount);
              return (
                <li key={i.id}>
                  <RowCard
                    initial={i.customer_name ?? i.contract_number ?? '#'}
                    title={i.customer_name ?? (i.contract_number ?? i.reference ?? i.id.slice(0, 8))}
                    subtitle={`${i.contract_number ?? i.reference ?? i.id.slice(0, 8)} · ${i.paid_count}/${i.months} · ${t('installments.remainingShort', 'qoldi')} ${money(remaining)}`}
                    leftBadge={<StatusBadge status={i.status} />}
                    trailing={<span className="hidden text-[12px] tabular-nums text-muted sm:block">{shortDate(i.next_due_date)}</span>}
                    onClick={() => setDetailId(i.id)}
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}

      <InstallmentModal open={open || !!editing} editing={editing}
                        onClose={() => { setOpen(false); setEditing(null); }} />
      <InstallmentDetailModal id={detailId} onClose={() => setDetailId(null)}
                              onEdit={(d) => { setDetailId(null); setEditing(d); }}
                              onRemind={onRemind} remindingId={remindingId} />
    </>
  );
}

/** Read-only drill-in: schedule progress, line items, and payment history for
 *  one contract. Opened by tapping an installment card/row. */
export function InstallmentDetailModal({ id, onClose, onEdit, onRemind, remindingId }: {
  id: string | null; onClose: () => void; onEdit?: (d: InstallmentDetailType) => void;
  onRemind?: (i: InstallmentRow) => void; remindingId?: string | null;
}) {
  const { t } = useTranslation();
  const q = useTenantInstallmentDetail(id);
  const d = q.data;
  const remaining = d ? Math.max(0, d.principal - d.paid_amount) : 0;
  const canRemind = !!onRemind && d && (d.status === 'overdue' || d.status === 'active');

  return (
    <Modal open={!!id} onClose={onClose}
           title={d ? (d.contract_number ?? d.reference ?? d.id.slice(0, 8)) : t('common.loading')}
           subtitle={d?.customer_name ?? undefined} size="lg"
           footer={d ? (
             <>
               {canRemind && (
                 <Button variant="outline" size="md" onClick={() => onRemind?.(d as unknown as InstallmentRow)} disabled={remindingId === d.id}>
                   {remindingId === d.id ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} />}
                   {t('installments.remind', 'Eslatish')}
                 </Button>
               )}
               <Button variant="primary" size="md" onClick={() => openContractPdf(d.id)}>
                 <FileText size={14} /> {t('installments.contractPdf', 'Shartnoma PDF')}
               </Button>
             </>
           ) : undefined}>
      {q.isLoading && <div className="py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
      {d && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <StatusBadge status={d.status} />
            <span className="font-mono text-[12px] text-muted">{shortDate(d.start_date)} → {shortDate(d.next_due_date)}</span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label={t('installments.colPrincipal', 'Asosiy')} value={`${money(d.principal)}`} />
            <Stat label={t('installments.colPaid', "To'langan")} value={`${money(d.paid_amount)}`} />
            <Stat label={t('installments.remainingShort', 'qoldi')} value={`${money(remaining)}`} />
          </div>

          <div>
            <SegmentBar paid={d.paid_count} total={d.months} tone={d.status === 'overdue' ? 'danger' : 'ink'} />
            <div className="mt-1.5 text-[12px] text-muted">
              {d.paid_count}/{d.months} · {money(d.monthly_amount)} {t('billing.currency')}/{t('installments.monthShort', 'oy')}
            </div>
          </div>

          {/* Items */}
          {d.items.length > 0 && (
            <section>
              <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{t('installments.colSchedule', 'Mahsulotlar')}</div>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {d.items.map((it) => (
                  <li key={it.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{it.product_name_snapshot}{it.variant_label ? ` · ${it.variant_label}` : ''}</span>
                      {it.serial_number && <span className="block font-mono text-[11px] text-muted">{it.serial_number}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums">{it.qty}×{money(it.unit_price)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Payment history */}
          <section>
            <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{t('tenantPayments.historyTitle', "To'lovlar tarixi")}</div>
            {d.payments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-[12px] text-muted">
                {t('tenantPayments.noPayments', "Hali to'lov yo'q")}
              </div>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {d.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="text-muted">{shortDate(p.paid_at)} · {p.method.toUpperCase()}</span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">{money(p.amount)}</span>
                      <StatusBadge status={p.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Guarantors */}
          {d.guarantors.length > 0 && (
            <section>
              <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{t('installments.guarantors', 'Kafillar')}</div>
              <ul className="space-y-1.5">
                {d.guarantors.map((g) => (
                  <li key={g.id} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-sm">
                    <span className="truncate">{g.full_name}{g.relationship ? ` · ${g.relationship}` : ''}</span>
                    <a href={`tel:${g.phone}`} className="shrink-0 font-mono text-[12px] text-accent">{g.phone}</a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Record payment (owner/manager → approved, sales → pending) */}
          {d.status !== 'completed' && d.status !== 'cancelled' && (
            <RecordPaymentSection installmentId={d.id} monthly={d.monthly_amount} />
          )}

          {/* Lifecycle (owner/manager): edit before any payment, reschedule, cancel */}
          <LifecycleSection d={d} onEdit={onEdit} onDone={onClose} />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="md" onClick={() => openContractPdf(d.id)}>
              <FileText size={14} /> {t('installments.contractPdf', 'Shartnoma PDF')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function LifecycleSection({ d, onEdit, onDone }: {
  d: InstallmentDetailType; onEdit?: (d: InstallmentDetailType) => void; onDone: () => void;
}) {
  const { t } = useTranslation();
  const activeRole = useSession((s) => s.activeRole());
  const canManage = activeRole === 'owner' || activeRole === 'manager';
  const cancel = useCancelInstallment();
  const reschedule = useRescheduleInstallment();
  const [mode, setMode] = useState<'none' | 'reschedule' | 'cancel'>('none');
  const [addMonths, setAddMonths] = useState(0);
  const [newDue, setNewDue] = useState('');
  const [reason, setReason] = useState('');

  if (!canManage) return null;
  const open = d.status === 'active' || d.status === 'overdue';
  const editable = open && (d.paid_count ?? 0) === 0 && (d.paid_amount ?? 0) === 0;

  const doReschedule = async () => {
    try {
      await reschedule.mutateAsync({ id: d.id, add_months: addMonths || undefined, next_due_date: newDue || undefined });
      toast.success(t('installments.rescheduled', 'Jadval yangilandi'));
      setMode('none'); onDone();
    } catch (ex) { toast.error((ex as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? t('common.errorLoading')); }
  };
  const doCancel = async () => {
    if (!(await confirmDialog({ message: t('installments.cancelConfirm', 'Bu shartnomani bekor qilasizmi?'), danger: true, confirmLabel: t('installments.cancel', 'Bekor qilish') }))) return;
    try {
      await cancel.mutateAsync({ id: d.id, reason: reason.trim() });
      toast.success(t('installments.cancelled', 'Bekor qilindi'));
      setMode('none'); onDone();
    } catch (ex) { toast.error((ex as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? t('common.errorLoading')); }
  };

  if (!open) return null;

  return (
    <section className="rounded-card border border-line p-3">
      {mode === 'none' && (
        <div className="flex flex-wrap gap-2">
          {editable && onEdit && (
            <Button variant="outline" size="sm" onClick={() => onEdit(d)}>
              <Pencil size={14} /> {t('common.edit')}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => { setAddMonths(0); setNewDue(''); setMode('reschedule'); }}>
            <CalendarClock size={14} /> {t('installments.reschedule', 'Qayta rejalashtirish')}
          </Button>
          <Button variant="outline" size="sm" className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
                  onClick={() => { setReason(''); setMode('cancel'); }}>
            <Ban size={14} /> {t('installments.cancel', 'Bekor qilish')}
          </Button>
        </div>
      )}

      {mode === 'reschedule' && (
        <div className="grid gap-3">
          <Field label={t('installments.addMonths', 'Muddatga oy qo‘shish')}>
            <input type="number" min={0} max={60} className={inputCls} value={addMonths}
                   onChange={(e) => setAddMonths(Math.max(0, Math.min(60, Number(e.target.value || 0))))} />
          </Field>
          <Field label={t('installments.newNextDue', 'Yangi to‘lov sanasi (ixtiyoriy)')}>
            <DatePicker value={newDue} onChange={setNewDue} />
          </Field>
          <div className="flex gap-2">
            <Button variant="primary" size="md" onClick={doReschedule} disabled={reschedule.isPending || (!addMonths && !newDue)}>
              {reschedule.isPending ? <Loader2 size={14} className="animate-spin" /> : <CalendarClock size={14} />}
              {t('common.save')}
            </Button>
            <Button variant="outline" size="md" onClick={() => setMode('none')}>{t('common.cancel')}</Button>
          </div>
        </div>
      )}

      {mode === 'cancel' && (
        <div className="grid gap-3">
          <Field label={t('installments.cancelReason', 'Bekor qilish sababi')}>
            <input className={inputCls} value={reason} maxLength={500}
                   onChange={(e) => setReason(e.target.value)}
                   placeholder={t('installments.cancelReasonPh', 'Masalan: mijoz qaytarib berdi') ?? ''} />
          </Field>
          <div className="flex gap-2">
            <Button variant="primary" size="md" className="bg-danger hover:brightness-110" onClick={doCancel} disabled={cancel.isPending}>
              {cancel.isPending ? <Loader2 size={14} className="animate-spin" /> : <Ban size={14} />}
              {t('installments.cancel', 'Bekor qilish')}
            </Button>
            <Button variant="outline" size="md" onClick={() => setMode('none')}>{t('common.cancel')}</Button>
          </div>
        </div>
      )}
    </section>
  );
}

function RecordPaymentSection({ installmentId, monthly }: { installmentId: string; monthly: number }) {
  const { t } = useTranslation();
  const activeRole = useSession((s) => s.activeRole());
  const canApprove = activeRole === 'owner' || activeRole === 'manager';
  const record = useRecordTenantPayment();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(monthly);
  const [method, setMethod] = useState('cash');
  const [receipt, setReceipt] = useState('');

  const submit = async () => {
    if (amount <= 0) return;
    try {
      await record.mutateAsync({
        installment_id: installmentId,
        amount,
        method,
        receipt_image_url: receipt.trim() || null,
        mark_approved: canApprove,
      });
      toast.success(canApprove
        ? t('installments.paymentRecorded', "To'lov qayd etildi")
        : t('installments.paymentSubmitted', "To'lov tasdiqlashga yuborildi"));
      setOpen(false); setReceipt('');
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  if (!open) {
    return (
      <Button variant="primary" size="md" className="w-full" onClick={() => { setAmount(monthly); setOpen(true); }}>
        <Banknote size={15} /> {t('installments.recordPayment', "To'lov qayd etish")}
      </Button>
    );
  }
  return (
    <section className="rounded-card border border-line bg-cream p-4">
      <div className="mb-3 text-[11px] uppercase tracking-wider text-muted">{t('installments.recordPayment', "To'lov qayd etish")}</div>
      <div className="grid gap-3">
        <Field label={t('staffPayments.amount', 'Summa')} hint={t('billing.currency')}>
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <Field label={t('staffPayments.method', "To'lov usuli")}>
          <Select value={method} onChange={setMethod}
                  options={['cash', 'card', 'transfer', 'click', 'payme'].map((m) => ({ value: m, label: m.toUpperCase() }))} />
        </Field>
        <Field label={t('staffPayments.receipt', 'Chek surati (ixtiyoriy)')}>
          <ImageUploadField value={receipt} onChange={setReceipt} />
        </Field>
        {!canApprove && (
          <p className="text-[12px] text-muted">{t('installments.recordPendingNote', "Bu to'lov egasi tasdig'iga yuboriladi.")}</p>
        )}
        <div className="flex gap-2">
          <Button variant="primary" size="md" onClick={submit} disabled={record.isPending || amount <= 0}>
            {record.isPending ? <Loader2 size={14} className="animate-spin" /> : <Banknote size={14} />}
            {canApprove ? t('installments.recordApprove', 'Qayd etish va tasdiqlash') : t('staffPayments.record', "To'lov qabul qilish")}
          </Button>
          <Button variant="outline" size="md" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-cream px-2 py-3">
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-1 font-mono text-[13px] font-semibold tabular-nums">{value}</div>
    </div>
  );
}

/** Fetches the contract PDF with the Bearer header (a plain <a href> would
 *  drop the JWT), wraps the result in a blob URL, and opens it in a new
 *  tab. The URL stays valid until the tab is closed; we revoke it from
 *  the parent only on full unmount (browser will GC otherwise).
 */
async function openContractPdf(installmentId: string): Promise<void> {
  try {
    const r = await api.get(`/tenant/installments/${installmentId}/contract.pdf`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(r.data as Blob);
    window.open(url, '_blank', 'noopener');
    // Revoke after a short delay — by then the browser has loaded the PDF
    // into its viewer and no longer needs the blob URL.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (err) {
    const e = err as { response?: { data?: { detail?: string } }; message?: string };
    toast.error(e.response?.data?.detail ?? e.message ?? 'PDF render failed');
  }
}
