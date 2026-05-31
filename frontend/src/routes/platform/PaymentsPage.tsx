import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, ExternalLink, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { MobileHeader } from '@/components/mobile/primitives';
import { FilterButton, FilterDrawer, CheckGroup } from '@/components/ui/FilterDrawer';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { usePlatformPayments, usePlatformTopups } from '@/lib/queries';
import { useReviewTopup } from '@/lib/mutations';
import { money, shortDate } from '@/lib/format';
import { toast } from '@/lib/feedback';
import { cn } from '@/lib/cn';

/** Platform · cross-tenant payment oversight. Receipt approval stays with the
 *  tenant — this is HQ's monitoring view (and the Overview "review" CTA). */
export default function PlatformPaymentsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { locale } = useParams();
  const [statuses, setStatuses] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const q = usePlatformPayments(statuses.length ? statuses.join(',') : undefined);
  const d = q.data;

  const stats = [
    { key: 'collected', value: d?.collected_this_month_uzs ?? 0, dot: 'bg-success', label: t('platformPayments.collected'), hint: t('platformPayments.collectedHint', { count: d?.items.length ?? 0 }) },
    { key: 'pending',   value: d?.pending_amount_uzs ?? 0,       dot: 'bg-warn',    label: t('platformPayments.pending'),   hint: t('platformPayments.pendingHint', { count: d?.pending_count ?? 0 }) },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.payments').toUpperCase()}`}
          title={t('nav.payments')}
          subtitle={t('platformPayments.subtitle')}
          actions={<DesktopActionBar />}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.payments')} />
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {stats.map((s) => (
          <div key={s.key} className="rounded-card border border-line bg-surface p-4">
            <div className="flex items-center gap-1.5">
              <span className={cn('h-1.5 w-1.5 rounded-full', s.dot)} />
              <span className="text-[12px] text-muted">{s.label}</span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-1 font-mono leading-none">
              <span className="text-[24px] font-semibold tabular-nums tracking-tight">{money(s.value)}</span>
              <span className="text-[11px] text-muted">{t('billing.currency')}</span>
            </div>
            <div className="mt-1 text-[11px] text-muted">{s.hint}</div>
          </div>
        ))}
      </section>

      <TopupReviewSection />

      <div className="mt-4 flex justify-end">
        <FilterButton count={statuses.length} onClick={() => setFilterOpen(true)} />
        <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)} onClear={() => setStatuses([])}>
          <CheckGroup label={t('platformPayments.statusFilter', 'Holat')} value={statuses} onChange={setStatuses}
                      options={[
                        { value: 'pending',  label: t('status.pending', 'Kutilmoqda') },
                        { value: 'approved', label: t('status.approved', 'Tasdiqlangan') },
                        { value: 'rejected', label: t('status.rejected', 'Rad etilgan') },
                      ]} />
        </FilterDrawer>
      </div>

      {q.isLoading && <div className="card p-10 text-center text-sm text-muted">{t('common.loading')}</div>}
      {!q.isLoading && (d?.items.length ?? 0) === 0 && (
        <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">
          {t('platformPayments.empty')}
        </div>
      )}

      {(d?.items.length ?? 0) > 0 && (
        <ul className="card divide-y divide-line overflow-hidden p-0">
          {d!.items.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3.5 md:px-5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold">{p.tenant_name}</span>
                  <StatusBadge status={p.status} />
                </div>
                <div className="mt-0.5 text-[12px] text-muted">
                  <span className="font-mono tabular-nums">{money(p.amount)} {t('billing.currency')}</span>
                  {' · '}{t(`tenantSettings.pm_${p.method}`, p.method)}
                  {' · '}{shortDate(p.created_at)}
                </div>
              </div>
              {p.receipt_image_url && (
                <a href={p.receipt_image_url} target="_blank" rel="noreferrer"
                   className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-ink-soft hover:bg-cream"
                   title={t('platformPayments.viewReceipt', 'Chek')}>
                  <ExternalLink size={14} />
                </a>
              )}
              <button
                onClick={() => navigate(`/${locale ?? 'uz'}/platform/tenants`)}
                className="text-[12px] font-medium text-accent hover:underline"
              >
                {t('platformPayments.openTenant', 'Do‘kon')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Tenant → platform subscription top-up review queue. Approving a card-transfer
 *  top-up credits the tenant's prepaid balance. */
function TopupReviewSection() {
  const { t } = useTranslation();
  const q = usePlatformTopups('pending');
  const review = useReviewTopup();
  const items = q.data ?? [];
  // Track the specific row being acted on so we only disable that row, not all.
  const [actingId, setActingId] = useState<string | null>(null);
  if (items.length === 0) return null;

  const act = async (id: string, action: 'approve' | 'reject') => {
    setActingId(id);
    try { await review.mutateAsync({ id, action }); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
    finally { setActingId(null); }
  };

  return (
    <section className="mt-4">
      <div className="mb-2 text-[12px] font-medium uppercase tracking-wider text-muted">
        {t('platformTopups.title', 'Balans to‘ldirish so‘rovlari')} · {items.length}
      </div>
      <ul className="card divide-y divide-line overflow-hidden p-0">
        {items.map((tp) => (
          <li key={tp.id} className="flex items-center gap-3 px-4 py-3.5 md:px-5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{tp.tenant_name}</div>
              <div className="mt-0.5 text-[12px] text-muted">
                <span className="font-mono tabular-nums">{money(tp.amount)} {t('billing.currency')}</span>
                {' · '}{tp.method.toUpperCase()}{' · '}{shortDate(tp.created_at)}
              </div>
            </div>
            {tp.receipt_url && (
              <a href={tp.receipt_url} target="_blank" rel="noreferrer"
                 className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-ink-soft hover:bg-cream"
                 title={t('platformPayments.viewReceipt', 'Chek')}>
                <ExternalLink size={14} />
              </a>
            )}
            <Button size="sm" variant="primary" loading={actingId === tp.id} disabled={actingId !== null}
                    onClick={() => act(tp.id, 'approve')}>
              {actingId !== tp.id && <Check size={13} />}
              {t('common.approve', 'Tasdiqlash')}
            </Button>
            <Button size="sm" variant="outline"
                    className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
                    disabled={actingId !== null} onClick={() => act(tp.id, 'reject')}>
              <X size={13} />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
