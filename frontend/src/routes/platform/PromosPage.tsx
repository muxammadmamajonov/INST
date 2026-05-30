import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { usePlatformPromos, type PromoRow } from '@/lib/queries';
import { useDeletePromo } from '@/lib/mutations';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { CreatePromoModal } from './_modals/CreatePromoModal';

export default function PlatformPromosPage() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PromoRow | null>(null);
  const q = usePlatformPromos();
  const rows = q.data ?? [];
  const del = useDeletePromo();

  const onDelete = async (p: PromoRow) => {
    if (!(await confirmDialog({ message: t('platformPromos.deleteConfirm', { code: p.code }), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(p.id); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const columns: Column<PromoRow>[] = [
    { key: 'code', label: t('platformPromos.colCode'), width: '160px',
      render: (p) => <span className="font-mono font-medium">{p.code}</span> },
    { key: 'kind', label: t('platformPromos.colKind'), width: '120px',
      render: (p) => p.kind === 'percent'
        ? <Badge tone="accent">{p.value}%</Badge>
        : <Badge tone="success">{p.value} UZS</Badge> },
    { key: 'used', label: t('platformPromos.colUsed'), width: '140px', sortValue: (p) => p.used_count,
      render: (p) => <span className="tabular-nums">{p.used_count}{p.max_uses ? ` / ${p.max_uses}` : ''}</span> },
    { key: 'desc', label: t('platformPromos.colDesc'), width: '1fr',
      render: (p) => <span className="text-sm text-ink-soft">{p.description ?? '—'}</span> },
    { key: 'state', label: t('platformPromos.colStatus'), width: '100px',
      render: (p) => p.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge> },
    { key: 'actions', label: '', width: '110px', align: 'right',
      render: (p) => (
        <div className="flex justify-end gap-1.5">
          <button onClick={() => setEditing(p)} title={t('common.edit', 'Tahrirlash')}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:text-ink hover:bg-ink/5">
            <Pencil size={14} />
          </button>
          <button onClick={() => onDelete(p)} title={t('common.delete', "O'chirish")} disabled={del.isPending}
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
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle={t('platformPromos.emptyTitle')}
        emptyBody={t('platformPromos.emptyBody')}
      />
      <CreatePromoModal
        open={open || !!editing}
        editing={editing}
        onClose={() => { setOpen(false); setEditing(null); }}
      />
    </>
  );
}
