import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Gift, Share2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { usePlatformReferrals, usePlatformReferralLink, type ReferralRow } from '@/lib/queries';
import { useDeleteReferral } from '@/lib/mutations';
import { money, shortDate } from '@/lib/format';
import { shareViaTelegram } from '@/lib/telegram';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog } from '@/lib/feedback';

export default function PlatformReferralsPage() {
  const { t } = useTranslation();
  const q = usePlatformReferrals();
  const rows = q.data ?? [];
  const linkQ = usePlatformReferralLink();
  const link = linkQ.data?.share_url ?? '';
  const [copied, setCopied] = useState(false);
  const [detail, setDetail] = useState<ReferralRow | null>(null);
  const del = useDeleteReferral();

  const remove = async (r: ReferralRow) => {
    if (del.isPending) return;
    if (!(await confirmDialog({ message: t('platformReferrals.confirmDelete', "Bu referalni o'chirilsinmi?"), danger: true, confirmLabel: t('common.delete') }))) return;
    del.mutate(r.id, { onSuccess: () => setDetail(null) });
  };

  const share = () => {
    if (!link) return;
    if (!shareViaTelegram(link)) {
      void navigator.clipboard.writeText(link);
      setCopied(true); setTimeout(() => setCopied(false), 1500);
    }
  };
  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.referrals').toUpperCase()}`}
          title={t('nav.referrals')}
          subtitle={t('platformReferrals.subtitle', { count: rows.length })}
          actions={<DesktopActionBar />}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.referrals')} subtitle={t('platformReferrals.subtitle', { count: rows.length })} />
      </div>

      {/* One stable invite link per admin — share or copy. */}
      <div className="card mb-5 p-4">
        <div className="text-[12px] uppercase tracking-wider text-muted mb-2">
          {t('platformReferrals.myLink', 'Mening taklif havolam')}
        </div>
        <div className="flex items-center gap-2">
          <code className="flex-1 truncate rounded-xl border border-line bg-cream px-3 py-2 font-mono text-[12px]">{link || '…'}</code>
          <Button size="sm" variant="outline" onClick={copy} disabled={!link}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? t('common.copied', 'Nusxalandi') : t('common.copy', 'Nusxa olish')}
          </Button>
          <Button size="sm" variant="primary" onClick={share} disabled={!link}>
            <Share2 size={14} /> {t('common.share', 'Ulashish')}
          </Button>
        </div>
      </div>

      {q.isLoading ? (
        <SkeletonList rows={5} />
      ) : q.isError ? (
        <ErrorCard onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
          <Gift size={20} className="text-muted" />
          <h3 className="text-lg font-semibold">{t('platformReferrals.emptyTitle')}</h3>
          <p className="max-w-md text-sm text-muted">{t('platformReferrals.emptyBody')}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id}>
              <RowCard
                initial={r.referrer_name ?? '#'}
                title={r.referrer_name ?? '—'}
                subtitle={`→ ${r.referee_name ?? '—'}`}
                leftBadge={<Badge tone={r.status === 'converted' ? 'success' : 'warn'}>{t(`platformReferrals.status.${r.status}`, r.status)}</Badge>}
                trailing={<span className="text-[12px] tabular-nums text-muted">{money(r.credit_amount)}</span>}
                onClick={() => setDetail(r)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.referrer_name ?? t('nav.referrals')}
        subtitle={detail ? <Badge tone={detail.status === 'converted' ? 'success' : 'warn'}>{t(`platformReferrals.status.${detail.status}`, detail.status)}</Badge> : undefined}
        onDelete={detail ? () => remove(detail) : undefined}
        deleting={del.isPending}
      >
        {detail && (
          <DefList>
            <DefRow label={t('platformReferrals.colReferrer', 'Taklif qilgan')}>{detail.referrer_name}</DefRow>
            <DefRow label={t('platformReferrals.colReferee', 'Taklif qilingan')}>{detail.referee_name}</DefRow>
            <DefRow label={t('platformReferrals.colCredit', 'Bonus')}>{money(detail.credit_amount)} {t('billing.currency')}</DefRow>
            <DefRow label={t('platformReferrals.colDate', 'Sana')}>{shortDate(detail.created_at)}</DefRow>
          </DefList>
        )}
      </DetailModal>
    </>
  );
}
