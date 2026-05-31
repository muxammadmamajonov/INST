import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Share2, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { usePlatformReferrals, usePlatformReferralLink, type ReferralRow } from '@/lib/queries';
import { useDeleteReferral } from '@/lib/mutations';
import { money, shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';

export default function PlatformReferralsPage() {
  const { t } = useTranslation();
  const q = usePlatformReferrals();
  const rows = q.data ?? [];
  const linkQ = usePlatformReferralLink();
  const link = linkQ.data?.share_url ?? '';
  const [copied, setCopied] = useState(false);
  const del = useDeleteReferral();

  const remove = (r: ReferralRow) => {
    if (del.isPending) return;
    if (!window.confirm(t('platformReferrals.confirmDelete', "Bu referalni o'chirilsinmi?"))) return;
    del.mutate(r.id);
  };

  const share = async () => {
    if (!link) return;
    const nav = navigator as Navigator & { share?: (d: { url: string }) => Promise<void> };
    if (nav.share) { try { await nav.share({ url: link }); return; } catch { /* cancelled */ } }
    await navigator.clipboard.writeText(link);
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const columns: Column<ReferralRow>[] = [
    { key: 'referrer', label: t('platformReferrals.colReferrer'), width: '1fr',
      render: (r) => <span className="truncate font-medium">{r.referrer_name ?? '—'}</span> },
    { key: 'referee', label: t('platformReferrals.colReferee'), width: '1fr',
      render: (r) => <span className="truncate">{r.referee_name ?? '—'}</span> },
    { key: 'status', label: t('platformReferrals.colStatus'), width: '140px',
      render: (r) => (
        <Badge tone={r.status === 'converted' ? 'success' : 'warn'}>
          {t(`platformReferrals.status.${r.status}`, r.status)}
        </Badge>
      ) },
    { key: 'credit', label: t('platformReferrals.colCredit'), width: '140px',
      render: (r) => <span className="tabular-nums">{money(r.credit_amount)} UZS</span> },
    { key: 'date', label: t('platformReferrals.colDate'), width: '140px', sortValue: (r) => r.created_at,
      render: (r) => <span className="text-muted">{shortDate(r.created_at)}</span> },
    { key: 'actions', label: '', width: '56px', align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); remove(r); }}
          title={t('common.delete', "O'chirish")}
          className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
          disabled={del.isPending}
        >
          <Trash2 size={15} />
        </button>
      ) },
  ];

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
        <MobileHeader
          title={t('nav.referrals')}
          subtitle={t('platformReferrals.subtitle', { count: rows.length })}
        />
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

      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle={t('platformReferrals.emptyTitle')}
        emptyBody={t('platformReferrals.emptyBody')}
      />
    </>
  );
}
