import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { usePlatformPromos, type PromoRow } from '@/lib/queries';
import { CreatePromoModal } from './_modals/CreatePromoModal';

export default function PlatformPromosPage() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const q = usePlatformPromos();
  const rows = q.data ?? [];

  const columns: Column<PromoRow>[] = [
    { key: 'code', label: 'Kod', width: '160px',
      render: (p) => <span className="font-mono font-medium">{p.code}</span> },
    { key: 'kind', label: 'Tur', width: '120px',
      render: (p) => p.kind === 'percent'
        ? <Badge tone="accent">{p.value}%</Badge>
        : <Badge tone="success">{p.value} UZS</Badge> },
    { key: 'used', label: 'Ishlatildi', width: '140px',
      render: (p) => <span className="tabular-nums">{p.used_count}{p.max_uses ? ` / ${p.max_uses}` : ''}</span> },
    { key: 'desc', label: 'Tavsif', width: '1fr',
      render: (p) => <span className="text-sm text-ink-soft">{p.description ?? '—'}</span> },
    { key: 'state', label: 'Holat', width: '100px', align: 'right',
      render: (p) => p.is_active ? <Badge tone="success">Faol</Badge> : <Badge tone="neutral">Off</Badge> },
  ];

  return (
    <>
      <PageHeader
        kicker={`PLATFORM · ${t('nav.promos').toUpperCase()}`}
        title={t('nav.promos')}
        subtitle={`${rows.length} ta promokod`}
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md" onClick={() => setOpen(true)}>
              <Plus size={16} /> Yangi promo
            </Button>
          </DesktopActionBar>
        }
      />
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle="Hali promo yo'q"
        emptyBody="Marketing kampaniyalari uchun chegirma kodlari qo'shing."
      />
      <CreatePromoModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
