import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { MobileHeader, FilterChips } from '@/components/mobile/primitives';
import { StatusBadge } from '@/components/ui/Badge';
import { usePlatformPayments } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';

type Filter = 'all' | 'pending' | 'approved' | 'rejected';

/** Platform · cross-tenant payment oversight. Receipt approval stays with the
 *  tenant — this is HQ's monitoring view (and the Overview "review" CTA). */
export default function PlatformPaymentsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { locale } = useParams();
  const [filter, setFilter] = useState<Filter>('all');
  const q = usePlatformPayments(filter === 'all' ? undefined : filter);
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

      <div className="mt-4">
        <FilterChips
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'all',      label: t('common.all', 'Hammasi') },
            { key: 'pending',  label: t('status.pending', 'Kutilmoqda') },
            { key: 'approved', label: t('status.approved', 'Tasdiqlangan') },
            { key: 'rejected', label: t('status.rejected', 'Rad etilgan') },
          ]}
        />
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
