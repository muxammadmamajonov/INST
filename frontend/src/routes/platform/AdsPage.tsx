import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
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
  const q = usePlatformAds();
  const rows = q.data ?? [];
  const del = useDeleteAd();

  const onDelete = async (a: AdRow) => {
    if (!(await confirmDialog({ message: t('platformAds.deleteConfirm', { name: a.name }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(a.id); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const columns: Column<AdRow>[] = [
    { key: 'name', label: t('platformAds.colCampaign'), width: '1.5fr',
      render: (a) => (
        <span className="min-w-0">
          <div className="truncate font-medium">{a.name}</div>
          <div className="text-[12px] text-muted">{a.channel}</div>
        </span>
      ) },
    { key: 'status', label: t('platformAds.colStatus'), width: '110px',
      render: (a) => <Badge tone={a.status === 'active' ? 'success' : 'neutral'}>{t(`platformAds.status.${a.status}`, a.status)}</Badge> },
    { key: 'budget', label: t('platformAds.colBudget'), width: '160px', sortValue: (a) => a.budget,
      render: (a) => <span className="tabular-nums">{money(a.budget)} / {money(a.spent)}</span> },
    { key: 'leads', label: t('platformAds.colLeads'), width: '80px', sortValue: (a) => a.leads_count,
      render: (a) => <span className="tabular-nums">{a.leads_count}</span> },
    { key: 'conv', label: t('platformAds.colConv'), width: '110px',
      render: (a) => <span className="tabular-nums">{a.converted_tenants}</span> },
    { key: 'start', label: t('platformAds.colStarted'), width: '130px',
      render: (a) => <span className="text-muted">{shortDate(a.started_at)}</span> },
    { key: 'actions', label: '', width: '110px', align: 'right',
      render: (a) => (
        <div className="flex justify-end gap-1.5">
          <button onClick={() => setEditing(a)} title={t('common.edit', 'Tahrirlash')}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:text-ink hover:bg-ink/5">
            <Pencil size={14} />
          </button>
          <button onClick={() => onDelete(a)} title={t('common.delete', "O'chirish")} disabled={del.isPending}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]">
            <Trash2 size={14} />
          </button>
        </div>
      ) },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.ads').toUpperCase()}`}
          title={t('nav.ads')}
          subtitle={t('platformAds.subtitle', { count: rows.length })}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> {t('platformAds.newCampaign')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.ads')} subtitle={t('platformAds.subtitle', { count: rows.length })} onAdd={() => setOpen(true)} addLabel={t('platformAds.newCampaign')} />
      </div>

      <div className="card mb-5 p-4 text-sm text-ink-soft">
        {t('platformAds.explainer')}
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle={t('platformAds.emptyTitle')}
        emptyBody={t('platformAds.emptyBody')}
      />

      <CreateAdModal
        open={open || !!editing}
        editing={editing}
        onClose={() => { setOpen(false); setEditing(null); }}
      />
    </>
  );
}
