import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Ticket } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { usePlatformPromos, type PromoRow } from '@/lib/queries';
import { useDeletePromo } from '@/lib/mutations';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { money } from '@/lib/format';
import { CreatePromoModal } from './_modals/CreatePromoModal';

export default function PlatformPromosPage() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PromoRow | null>(null);
  const [detail, setDetail] = useState<PromoRow | null>(null);
  const q = usePlatformPromos();
  const rows = q.data ?? [];
  const del = useDeletePromo();

  const onDelete = async (p: PromoRow) => {
    if (!(await confirmDialog({ message: t('platformPromos.deleteConfirm', { code: p.code }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(p.id); setDetail(null); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };
  const openEdit = (p: PromoRow) => { setDetail(null); setEditing(p); };
  const valueLabel = (p: PromoRow) => p.kind === 'percent' ? `${p.value}%` : `${money(p.value)} ${t('billing.currency')}`;

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.promos').toUpperCase()}`}
          title={t('nav.promos')}
          subtitle={t('platformPromos.subtitle', { count: rows.length })}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> {t('platformPromos.newPromo')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.promos')} subtitle={t('platformPromos.subtitle', { count: rows.length })} onAdd={() => setOpen(true)} addLabel={t('platformPromos.newPromo')} />
      </div>

      {q.isLoading ? (
        <SkeletonList rows={5} />
      ) : q.isError ? (
        <ErrorCard onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
          <Ticket size={20} className="text-muted" />
          <h3 className="text-lg font-semibold">{t('platformPromos.emptyTitle')}</h3>
          <p className="max-w-md text-sm text-muted">{t('platformPromos.emptyBody')}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((p) => (
            <li key={p.id}>
              <RowCard
                leading={<span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Ticket size={18} /></span>}
                title={<span className="font-mono">{p.code}</span>}
                subtitle={p.description ?? valueLabel(p)}
                leftBadge={p.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge>}
                trailing={<span className="text-[12px] tabular-nums text-muted">{p.used_count}{p.max_uses ? `/${p.max_uses}` : ''}</span>}
                onClick={() => setDetail(p)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? <span className="font-mono">{detail.code}</span> : ''}
        subtitle={detail ? (detail.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge>) : undefined}
        onEdit={detail ? () => openEdit(detail) : undefined}
        onDelete={detail ? () => onDelete(detail) : undefined}
        deleting={del.isPending}
      >
        {detail && (
          <DefList>
            <DefRow label={t('platformPromos.colKind', 'Turi')}>{valueLabel(detail)}</DefRow>
            <DefRow label={t('platformPromos.colUsed', 'Ishlatilgan')}>{detail.used_count}{detail.max_uses ? ` / ${detail.max_uses}` : ''}</DefRow>
            <DefRow label={t('platformPromos.colDesc', 'Tavsif')}>{detail.description}</DefRow>
          </DefList>
        )}
      </DetailModal>

      <CreatePromoModal
        open={open || !!editing}
        editing={editing}
        onClose={() => { setOpen(false); setEditing(null); }}
      />
    </>
  );
}
