import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Megaphone, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { usePlatformAds, type AdRow } from '@/lib/queries';
import { useDeleteAd } from '@/lib/mutations';
import { money, shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { CreateAdModal } from './_modals/CreateAdModal';

export default function PlatformAdsPage() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AdRow | null>(null);
  const [detail, setDetail] = useState<AdRow | null>(null);
  const q = usePlatformAds();
  const rows = q.data ?? [];
  const del = useDeleteAd();

  const onDelete = async (a: AdRow) => {
    if (!(await confirmDialog({ message: t('platformAds.deleteConfirm', { name: a.name }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(a.id); setDetail(null); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };
  const openEdit = (a: AdRow) => { setDetail(null); setEditing(a); };

  return (
    <>
      {/* #40: title + action on one row (button no longer dangles below the title). */}
      <div className="mb-6 hidden items-center justify-between gap-4 md:flex">
        <h1 className="text-[28px] font-semibold leading-none tracking-tight md:text-[34px]">{t('nav.ads')}</h1>
        <Button variant="primary" size="md" onClick={() => setOpen(true)}>
          <Plus size={16} /> {t('platformAds.newCampaign')}
        </Button>
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.ads')} subtitle={t('platformAds.subtitle', { count: rows.length })} onAdd={() => setOpen(true)} addLabel={t('platformAds.newCampaign')} />
      </div>

      <div className="card mb-5 p-4 text-sm text-ink-soft">
        {t('platformAds.explainer')}
      </div>

      {q.isLoading ? (
        <SkeletonList rows={5} />
      ) : q.isError ? (
        <ErrorCard onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
          <Megaphone size={20} className="text-muted" />
          <h3 className="text-lg font-semibold">{t('platformAds.emptyTitle')}</h3>
          <p className="max-w-md text-sm text-muted">{t('platformAds.emptyBody')}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((a) => (
            <li key={a.id}>
              <RowCard
                leading={<span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Megaphone size={18} /></span>}
                title={a.name}
                subtitle={`${a.channel} · ${a.leads_count} ${t('platformAds.colLeads', 'lead')}`}
                leftBadge={<Badge tone={a.status === 'active' ? 'success' : 'neutral'}>{t(`platformAds.status.${a.status}`, a.status)}</Badge>}
                trailing={<span className="text-[12px] tabular-nums text-muted">{money(a.budget)}</span>}
                onClick={() => setDetail(a)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.name ?? ''}
        subtitle={detail ? <Badge tone={detail.status === 'active' ? 'success' : 'neutral'}>{t(`platformAds.status.${detail.status}`, detail.status)}</Badge> : undefined}
        onEdit={detail ? () => openEdit(detail) : undefined}
        onDelete={detail ? () => onDelete(detail) : undefined}
        deleting={del.isPending}
      >
        {detail && (
          <DefList>
            <DefRow label={t('platformAds.colCampaign', 'Kanal')}>{detail.channel}</DefRow>
            <DefRow label={t('platformAds.colBudget', 'Byudjet')}>{money(detail.budget)} / {money(detail.spent)}</DefRow>
            <DefRow label={t('platformAds.colLeads', 'Lidlar')}>{detail.leads_count}</DefRow>
            <DefRow label={t('platformAds.colConv', 'Konversiya')}>{detail.converted_tenants}</DefRow>
            <DefRow label={t('platformAds.colStarted', 'Boshlandi')}>{shortDate(detail.started_at)}</DefRow>
          </DefList>
        )}
      </DetailModal>

      <CreateAdModal
        open={open || !!editing}
        editing={editing}
        onClose={() => { setOpen(false); setEditing(null); }}
      />
    </>
  );
}
