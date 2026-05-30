import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, CreditCard, FileText, Loader2, Phone, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { useTenantInstallments, useTenantInstallmentDetail, type InstallmentRow } from '@/lib/queries';
import { useDeleteInstallment, useRemindInstallment } from '@/lib/mutations';
import { Modal } from '@/components/ui/Modal';
import { api } from '@/lib/api';
import { money, shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { SegmentBar, FilterMenu, MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { EmptyCard } from './CustomersPage';
import { InstallmentModal } from './_modals/InstallmentModal';

type StatusFilter = 'all' | 'active' | 'overdue' | 'completed';

export default function TenantInstallmentsPage() {
  const { t } = useTranslation();
  const query = useTenantInstallments();
  const rows = query.data?.items ?? [];
  const [open, setOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const initialFilter = (['all', 'active', 'overdue', 'completed'] as const)
    .find((s) => s === searchParams.get('status')) ?? 'all';
  const [filter, setFilter] = useState<StatusFilter>(initialFilter);
  const del = useDeleteInstallment();
  const remind = useRemindInstallment();
  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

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
  const filteredRows = filter === 'all' ? rows : rows.filter((r) => r.status === filter);
  const filterOptions: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'all',       label: t('common.all', 'Hammasi'), count: counts.all },
    { key: 'active',    label: t('status.active'),         count: counts.active },
    { key: 'overdue',   label: t('status.overdue'),        count: counts.overdue },
    { key: 'completed', label: t('status.completed'),      count: counts.completed },
  ];

  const onDelete = async (i: InstallmentRow) => {
    if (!(await confirmDialog({ message: t('installments.deleteConfirm', { ref: i.contract_number ?? i.id.slice(0, 8) }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(i.id); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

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

      {/* ── Mobile: header + filter + card list (mockup-style) ─── */}
      <div className="md:hidden">
        <MobileHeader
          title={t('nav.installments')}
          subtitle={t('installments.mobileSub', { active: counts.active, overdue: counts.overdue, defaultValue: '{{active}} faol · {{overdue}} o\'tgan' })}
          onAdd={() => setOpen(true)}
          addLabel={t('common.newInstallment')}
        />

        <FilterMenu value={filter} onChange={setFilter} label={t('common.filter')} options={filterOptions} />

        {query.isLoading && <div className="rounded-card border border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!query.isLoading && filteredRows.length === 0 && (
          <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">
            {t('installments.emptyTitle')}
          </div>
        )}
        <ul className="space-y-2.5">
          {filteredRows.map((i) => {
            const overdue = i.status === 'overdue';
            const remaining = Math.max(0, i.principal - i.paid_amount);
            return (
              <li key={i.id} className="rounded-card border border-line bg-surface p-4">
                <button type="button" onClick={() => setDetailId(i.id)} className="w-full text-left">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold tracking-tight">
                        {i.contract_number ?? i.reference ?? i.id.slice(0, 8)}
                      </div>
                      <div className="font-mono text-[11px] text-muted">{money(i.principal)} {t('billing.currency')}</div>
                    </div>
                    <StatusBadge status={i.status} />
                  </div>
                  <div className="mt-3">
                    <SegmentBar paid={i.paid_count} total={i.months} tone={overdue ? 'danger' : 'ink'} />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-[11.5px]">
                    <span className="tabular-nums text-muted">
                      {i.paid_count}/{i.months} · {t('installments.remainingShort', 'qoldi')} {money(remaining)} {t('billing.currency')}
                    </span>
                    <span className={cn('tabular-nums', overdue ? 'font-semibold text-danger' : 'text-muted')}>
                      {shortDate(i.next_due_date)}
                    </span>
                  </div>
                </button>
                {overdue && (
                  <div className="mt-3 flex gap-2">
                    <Button variant="primary" size="sm" className="flex-1" onClick={() => onRemind(i)} disabled={remindingId === i.id}>
                      {remindingId === i.id ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} />}
                      {t('installments.remind', 'Eslatish')}
                    </Button>
                    {i.customer_phone && (
                      <a href={`tel:${i.customer_phone}`}
                         className="inline-flex items-center gap-1.5 rounded-pill border border-line px-4 text-[13px] font-medium text-ink-soft hover:bg-ink/5">
                        <Phone size={14} /> {t('installments.call', 'Qo‘ng‘iroq')}
                      </a>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="hidden md:block">
        <FilterMenu value={filter} onChange={setFilter} label={t('common.filter')} options={filterOptions} />
      </div>

      <div className="hidden md:block card overflow-hidden p-0">
        <div className="hidden grid-cols-[180px_140px_120px_180px_140px_120px_64px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid">
          <span>{t('installments.colContract')}</span>
          <span>{t('installments.colPrincipal')}</span>
          <span>{t('installments.colStatus')}</span>
          <span>{t('installments.colSchedule')}</span>
          <span>{t('installments.colPaid')}</span>
          <span className="text-right">{t('installments.colNext')}</span>
          <span></span>
        </div>
        {query.isLoading && <div className="px-6 py-12 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!query.isLoading && filteredRows.length === 0 && (
          <EmptyCard
            icon={<CreditCard size={20} className="text-muted" />}
            title={t('installments.emptyTitle')}
            body={t('installments.emptyBody')}
          />
        )}
        <ul>
          {filteredRows.map((i) => (
            <li key={i.id}
                className="grid grid-cols-1 gap-2 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[180px_140px_120px_180px_140px_120px_64px] md:items-center md:gap-4">
              <button type="button" onClick={() => setDetailId(i.id)} className="text-left font-mono text-[13px] text-ink hover:text-accent hover:underline">
                {i.contract_number ?? i.reference ?? i.id.slice(0, 8)}
              </button>
              <span className="tabular-nums text-sm">{money(i.principal)} {t('billing.currency')}</span>
              <StatusBadge status={i.status} />
              <span className="text-sm text-ink-soft">{i.paid_count}/{i.months} · {money(i.monthly_amount)} {t('billing.currency')}/{t('installments.monthShort')}</span>
              <span className="tabular-nums text-sm">{money(i.paid_amount)} {t('billing.currency')}</span>
              <span className="text-sm text-muted md:text-right">{shortDate(i.next_due_date)}</span>
              <div className="hidden md:flex md:items-center md:justify-end md:gap-1">
                {i.status === 'overdue' && (
                  <>
                    <button onClick={() => onRemind(i)} disabled={remindingId === i.id}
                            title={t('installments.remind', 'Eslatish')}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-line text-accent hover:bg-cream disabled:opacity-40">
                      {remindingId === i.id ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} />}
                    </button>
                    {i.customer_phone && (
                      <a href={`tel:${i.customer_phone}`} title={t('installments.call', 'Qo‘ng‘iroq')}
                         className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:bg-cream">
                        <Phone size={14} />
                      </a>
                    )}
                  </>
                )}
                <button
                  onClick={() => openContractPdf(i.id)}
                  title="Shartnoma PDF"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:bg-cream"
                >
                  <FileText size={14} />
                </button>
                <button onClick={() => onDelete(i)} title={t('common.delete')}
                        disabled={del.isPending || i.status === 'active' || i.status === 'overdue'}
                        className="grid h-8 w-8 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-30 disabled:cursor-not-allowed">
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <InstallmentModal open={open} onClose={() => setOpen(false)} />
      <InstallmentDetailModal id={detailId} onClose={() => setDetailId(null)} />
    </>
  );
}

/** Read-only drill-in: schedule progress, line items, and payment history for
 *  one contract. Opened by tapping an installment card/row. */
function InstallmentDetailModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const q = useTenantInstallmentDetail(id);
  const d = q.data;
  const remaining = d ? Math.max(0, d.principal - d.paid_amount) : 0;

  return (
    <Modal open={!!id} onClose={onClose}
           title={d ? (d.contract_number ?? d.reference ?? d.id.slice(0, 8)) : t('common.loading')}
           subtitle={d?.customer_name ?? undefined} size="lg">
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
