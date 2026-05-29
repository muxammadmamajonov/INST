import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Gift, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { usePlatformReferrals, type ReferralRow } from '@/lib/queries';
import { useCreateReferral } from '@/lib/mutations';
import { money, shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { toast } from '@/lib/feedback';

export default function PlatformReferralsPage() {
  const { t } = useTranslation();
  const q = usePlatformReferrals();
  const rows = q.data ?? [];
  const createRef = useCreateReferral();
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);

  const generate = async () => {
    try {
      const res = await createRef.mutateAsync({});
      setLink(res.share_url);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const columns: Column<ReferralRow>[] = [
    { key: 'referrer', label: t('platformReferrals.colReferrer'), width: '1fr',
      render: (r) => <span className="font-mono text-xs">{r.referrer_user_id.slice(0, 12)}</span> },
    { key: 'referee', label: t('platformReferrals.colReferee'), width: '1fr',
      render: (r) => <span className="font-mono text-xs">{r.referee_tenant_id?.slice(0, 12) ?? '—'}</span> },
    { key: 'status', label: t('platformReferrals.colStatus'), width: '140px',
      render: (r) => (
        <Badge tone={r.status === 'converted' ? 'success' : 'warn'}>
          {t(`platformReferrals.status.${r.status}`, r.status)}
        </Badge>
      ) },
    { key: 'credit', label: t('platformReferrals.colCredit'), width: '140px',
      render: (r) => <span className="tabular-nums">{money(r.credit_amount)} UZS</span> },
    { key: 'date', label: t('platformReferrals.colDate'), width: '140px', align: 'right',
      render: (r) => <span className="text-muted">{shortDate(r.created_at)}</span> },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.referrals').toUpperCase()}`}
          title={t('nav.referrals')}
          subtitle={t('platformReferrals.subtitle', { count: rows.length })}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" disabled={createRef.isPending} onClick={generate}>
                {createRef.isPending ? <Loader2 size={16} className="animate-spin" /> : <Gift size={16} />}
                {t('platformReferrals.getLink', 'Taklif havolasini olish')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader
          title={t('nav.referrals')}
          subtitle={t('platformReferrals.subtitle', { count: rows.length })}
          action={
            <button
              onClick={generate}
              disabled={createRef.isPending}
              aria-label={t('platformReferrals.getLink', 'Taklif havolasini olish')}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-white shadow-pop disabled:opacity-50"
            >
              {createRef.isPending ? <Loader2 size={18} className="animate-spin" /> : <Gift size={18} />}
            </button>
          }
        />
      </div>

      {link && (
        <div className="card mb-5 p-4">
          <div className="text-[12px] uppercase tracking-wider text-muted mb-2">
            {t('platformReferrals.myLink', 'Mening taklif havolam')}
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded-xl border border-line bg-cream px-3 py-2 font-mono text-[12px]">{link}</code>
            <Button size="sm" variant="outline" onClick={copy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? t('common.copied', 'Nusxalandi') : t('common.copy', 'Nusxa olish')}
            </Button>
          </div>
        </div>
      )}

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
