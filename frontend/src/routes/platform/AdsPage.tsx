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
import { CreateAdModal } from './_modals/CreateAdModal';

export default function PlatformAdsPage() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AdRow | null>(null);
  const q = usePlatformAds();
  const rows = q.data ?? [];
  const del = useDeleteAd();

  const onDelete = async (a: AdRow) => {
    if (!confirm(t('platformAds.deleteConfirm', `"${a.name}" kampaniyasini o'chirishni istaysizmi?`))) return;
    try { await del.mutateAsync(a.id); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      alert(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const columns: Column<AdRow>[] = [
    { key: 'name', label: 'Kampaniya', width: '1.5fr',
      render: (a) => (
        <span className="min-w-0">
          <div className="truncate font-medium">{a.name}</div>
          <div className="text-[12px] text-muted">{a.channel}</div>
        </span>
      ) },
    { key: 'status', label: 'Status', width: '110px',
      render: (a) => <Badge tone={a.status === 'active' ? 'success' : 'neutral'}>{a.status}</Badge> },
    { key: 'budget', label: 'Byudjet', width: '160px',
      render: (a) => <span className="tabular-nums">{money(a.budget)} / {money(a.spent)}</span> },
    { key: 'leads', label: 'Lead', width: '80px',
      render: (a) => <span className="tabular-nums">{a.leads_count}</span> },
    { key: 'conv', label: 'Konversiya', width: '110px',
      render: (a) => <span className="tabular-nums">{a.converted_tenants}</span> },
    { key: 'start', label: 'Boshlangan', width: '130px',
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
          subtitle={`${rows.length} ta kampaniya`}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Plus size={16} /> Yangi kampaniya
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.ads')} subtitle={`${rows.length} ta kampaniya`} onAdd={() => setOpen(true)} addLabel="Yangi kampaniya" />
      </div>

      <div className="card mb-5 p-4 text-sm text-ink-soft">
        Bu yerda Muddato'ni reklama qilish kampaniyalari kuzatiladi — har bir
        kanal (Telegram, Instagram va h.k.) bo'yicha byudjet, sarflangan mablag',
        kelgan lead'lar va ro'yxatdan o'tgan bizneslar (konversiya) yoziladi.
        Shunda qaysi kanal arzonroq mijoz keltirayotganini ko'rasiz.
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle="Hali kampaniya yo'q"
        emptyBody="Telegram kanal/Instagram kampaniyalari shu yerda kuzatiladi."
      />

      <CreateAdModal open={open} onClose={() => setOpen(false)} />
      <CreateAdModal open={!!editing} onClose={() => setEditing(null)} editing={editing} />
    </>
  );
}
