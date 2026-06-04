import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, ExternalLink, Store, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { MobileHeader } from '@/components/mobile/primitives';
import { FilterButton, FilterDrawer, CheckGroup } from '@/components/ui/FilterDrawer';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { usePlatformPayments, usePlatformTopups } from '@/lib/queries';
import { useReviewTopup } from '@/lib/mutations';
import { money, shortDate } from '@/lib/format';
import { toast } from '@/lib/feedback';
import { cn } from '@/lib/cn';

type PlatformPaymentItem = NonNullable<ReturnType<typeof usePlatformPayments>['data']>['items'][number];

/** Platform · cross-tenant payment oversight. Receipt approval stays with the
 *  tenant — this is HQ's monitoring view (and the Overview "review" CTA). */
export default function PlatformPaymentsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { locale } = useParams();
  const [statuses, setStatuses] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [detail, setDetail] = useState<PlatformPaymentItem | null>(null);
  const q = usePlatformPayments(statuses.length ? statuses.join(',') : undefined);
  const d = q.data;

  const stats = [
    { key: 'collected', value: d?.collected_this_month_uzs ?? 0, dot: 'bg-success', label: t('platformPayments.collected'), hint: t('platformPayments.collectedHint', { count: d?.items.length ?? 0 }) },
    { key: 'pending',   value: d?.pending_amount_uzs ?? 0,       dot: 'bg-warn',    label: t('platformPayments.pending'),   hint: t('platformPayments.pendingHint', { count: d?.pending_count ?? 0 }) },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader kicker={`PLATFORM · ${t('nav.payments').toUpperCase()}`} title={t('nav.payments')} subtitle={t('platformPayments.subtitle')} actions={<DesktopActionBar />} />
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

      <div className="mt-4 mb-4 flex justify-end">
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

      {q.isLoading ? (
        <SkeletonList rows={6} />
      ) : q.isError ? (
        <ErrorCard onRetry={() => q.refetch()} />
      ) : (d?.items.length ?? 0) === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted">{t('platformPayments.empty')}</div>
      ) : (
        <ul className="space-y-2">
          {d!.items.map((p) => (
            <li key={p.id}>
              <RowCard
                initial={p.tenant_name}
                title={p.tenant_name}
                subtitle={`${money(p.amount)} ${t('billing.currency')} · ${t(`tenantSettings.pm_${p.method}`, p.method)} · ${shortDate(p.created_at)}`}
                leftBadge={<StatusBadge status={p.status} />}
                onClick={() => setDetail(p)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.tenant_name ?? ''}
        subtitle={detail ? <StatusBadge status={detail.status} /> : undefined}
        actions={detail ? (
          <Button variant="primary" size="md" onClick={() => navigate(`/${locale ?? 'uz'}/platform/tenants`)}>
            <Store size={15} /> {t('platformPayments.openTenant', 'Do‘kon')}
          </Button>
        ) : undefined}
      >
        {detail && (
          <div className="space-y-4">
            <DefList>
              <DefRow label={t('tenantPayments.colAmount', 'Summa')}>{money(detail.amount)} {t('billing.currency')}</DefRow>
              <DefRow label={t('tenantPayments.colMethod', 'Usul')}>{t(`tenantSettings.pm_${detail.method}`, detail.method)}</DefRow>
              <DefRow label={t('tenantPayments.colDate', 'Sana')}>{shortDate(detail.created_at)}</DefRow>
            </DefList>
            {detail.receipt_image_url && (
              <a href={detail.receipt_image_url} target="_blank" rel="noreferrer"
                 className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
                <ExternalLink size={14} /> {t('platformPayments.viewReceipt', 'Chek')}
              </a>
            )}
          </div>
        )}
      </DetailModal>
    </>
  );
}

type TopupItem = NonNullable<ReturnType<typeof usePlatformTopups>['data']>[number];

/** Tenant → platform subscription top-up review queue. Approving a card-transfer
 *  top-up credits the tenant's prepaid balance. Row → detail with Approve/Reject. */
function TopupReviewSection() {
  const { t } = useTranslation();
  const q = usePlatformTopups('pending');
  const review = useReviewTopup();
  const items = q.data ?? [];
  const [detail, setDetail] = useState<TopupItem | null>(null);
  const [acting, setActing] = useState(false);
  if (items.length === 0) return null;

  const act = async (id: string, action: 'approve' | 'reject') => {
    setActing(true);
    try { await review.mutateAsync({ id, action }); setDetail(null); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
    finally { setActing(false); }
  };

  return (
    <section className="mt-4">
      <div className="mb-2 text-[12px] font-medium uppercase tracking-wider text-muted">
        {t('platformTopups.title', 'Balans to‘ldirish so‘rovlari')} · {items.length}
      </div>
      <ul className="space-y-2">
        {items.map((tp) => (
          <li key={tp.id}>
            <RowCard
              initial={tp.tenant_name}
              title={tp.tenant_name}
              subtitle={`${money(tp.amount)} ${t('billing.currency')} · ${tp.method.toUpperCase()} · ${shortDate(tp.created_at)}`}
              onClick={() => setDetail(tp)}
            />
          </li>
        ))}
      </ul>

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.tenant_name ?? ''}
        actions={detail ? (
          <>
            <Button variant="outline" size="md" disabled={acting} onClick={() => act(detail.id, 'reject')}
              className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]">
              <X size={15} /> {t('common.reject', 'Rad etish')}
            </Button>
            <Button variant="primary" size="md" loading={acting} onClick={() => act(detail.id, 'approve')}>
              {!acting && <Check size={15} />} {t('common.approve', 'Tasdiqlash')}
            </Button>
          </>
        ) : undefined}
      >
        {detail && (
          <div className="space-y-4">
            <DefList>
              <DefRow label={t('tenantPayments.colAmount', 'Summa')}>{money(detail.amount)} {t('billing.currency')}</DefRow>
              <DefRow label={t('tenantPayments.colMethod', 'Usul')}>{detail.method.toUpperCase()}</DefRow>
              <DefRow label={t('tenantPayments.colDate', 'Sana')}>{shortDate(detail.created_at)}</DefRow>
            </DefList>
            {detail.receipt_url && (
              <a href={detail.receipt_url} target="_blank" rel="noreferrer"
                 className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
                <ExternalLink size={14} /> {t('platformPayments.viewReceipt', 'Chek')}
              </a>
            )}
          </div>
        )}
      </DetailModal>
    </section>
  );
}
