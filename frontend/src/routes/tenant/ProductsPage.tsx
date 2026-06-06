import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, ShoppingBag, Upload } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SearchInput } from '@/components/ui/SearchInput';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ProductThumb } from '@/components/ui/ProductThumb';
import {
  FilterButton, FilterDrawer, RadioGroup,
} from '@/components/ui/FilterDrawer';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { useTenantProducts, type ProductRow } from '@/lib/queries';
import { useDeleteProduct } from '@/lib/mutations';
import { money } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { apiErrorMessage, isNotFound } from '@/lib/errors';
import { ProductModal } from './_modals/ProductModal';

type ActiveFilter = '' | 'active' | 'inactive' | 'low';

export default function TenantProductsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const locale = useParams<{ locale: string }>().locale ?? (i18n.language.startsWith('ru') ? 'ru' : 'uz');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => { const id = setTimeout(() => setDebouncedQ(q.trim()), 250); return () => clearTimeout(id); }, [q]);

  const [active, setActive] = useState<ActiveFilter>('');
  const [filterOpen, setFilterOpen] = useState(false);

  const query = useTenantProducts(debouncedQ ? { q: debouncedQ } : undefined);
  const serverRows = useMemo(() => query.data?.items ?? [], [query.data]);
  const rows = useMemo(() => serverRows.filter((p) => {
    if (active === 'active') return p.is_active;
    if (active === 'inactive') return !p.is_active;
    if (active === 'low') return typeof p.min_stock_level === 'number' && typeof p.stock === 'number' && p.stock <= p.min_stock_level;
    return true;
  }), [serverRows, active]);
  const activeFilters = active ? 1 : 0;

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [detail, setDetail] = useState<ProductRow | null>(null);
  const del = useDeleteProduct();

  const openCreate = () => { setEditing(null); setOpen(true); };
  const openEdit = (p: ProductRow) => { setDetail(null); setEditing(p); setOpen(true); };

  const onDelete = async (p: ProductRow) => {
    if (!(await confirmDialog({ message: t('products.deleteConfirm', { name: p.name_uz }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await del.mutateAsync(p.id);
      setDetail(null);
      toast.success(t('products.deleted', { defaultValue: "Mahsulot o'chirildi" }));
    } catch (ex) {
      if (isNotFound(ex)) { setDetail(null); toast.info(t('products.alreadyDeleted', { defaultValue: "Mahsulot allaqachon o'chirilgan" })); return; }
      toast.error(apiErrorMessage(ex));
    }
  };

  const isLow = (p: ProductRow) =>
    typeof p.min_stock_level === 'number' && typeof p.stock === 'number' && p.stock <= p.min_stock_level;

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.products').toUpperCase()}`}
          title={t('nav.products')}
          subtitle={t('products.subtitle', { count: query.data?.total ?? 0 })}
          actions={
            <DesktopActionBar>
              <Button variant="outline" size="md" onClick={() => navigate(`/${locale}/tenant/import`)}>
                <Upload size={16} /> {t('import.cta', 'Import')}
              </Button>
              <Button variant="primary" size="md" onClick={openCreate}>
                <Plus size={16} /> {t('products.create')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>

      <div className="md:hidden">
        <MobileHeader
          title={t('nav.products')}
          subtitle={t('products.subtitle', { count: query.data?.total ?? 0 })}
          onAdd={openCreate}
          addLabel={t('products.create')}
        />
      </div>

      <div className="mb-4 flex items-center gap-2">
        <SearchInput value={q} onChange={setQ} className="flex-1"
          placeholder={t('products.searchPh', { defaultValue: 'Nomi, brend yoki SKU…' })} />
        <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
      </div>

      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)} onClear={() => setActive('')}>
        <RadioGroup<ActiveFilter>
          label={t('customers.colStatus', 'Holat')}
          value={active}
          onChange={setActive}
          options={[
            { value: '', label: t('common.all', 'Hammasi') },
            { value: 'active', label: t('status.active', 'Faol') },
            { value: 'inactive', label: t('status.inactive', 'Nofaol') },
            { value: 'low', label: t('stock.low', 'Kam qoldiq') },
          ]}
        />
      </FilterDrawer>

      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <div className="card px-6 py-12 text-center text-sm text-danger">{t('common.loadFailed')}</div>
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
          <ShoppingBag size={22} className="text-muted" />
          <h3 className="text-lg font-semibold">{debouncedQ || activeFilters ? t('common.noResults') : t('products.emptyTitle')}</h3>
          {!debouncedQ && !activeFilters && <p className="max-w-md text-sm text-muted">{t('products.emptyBody')}</p>}
          {!debouncedQ && !activeFilters && (
            <Button variant="primary" size="md" onClick={openCreate} className="mt-2">
              <Plus size={14} /> {t('products.create')}
            </Button>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((p) => (
            <li key={p.id}>
              <RowCard
                leading={<ProductThumb photo={p.photo_urls?.[0]} category={p.category} brand={p.brand} size={44} />}
                title={p.name_uz}
                subtitle={[p.brand, p.category].filter(Boolean).join(' · ') || (p.sku ? `SKU: ${p.sku}` : '—')}
                leftBadge={isLow(p)
                  ? <Badge tone="danger">{t('stock.low', 'kam')} · {p.stock}</Badge>
                  : (p.is_active ? <Badge tone="success">{t('status.active')}</Badge> : <Badge tone="neutral">{t('status.inactive')}</Badge>)}
                trailing={<span className="text-sm font-semibold tabular-nums">{money(p.base_price)}</span>}
                onClick={() => setDetail(p)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.name_uz ?? ''}
        subtitle={detail ? ([detail.brand, detail.category].filter(Boolean).join(' · ') || undefined) : undefined}
        onEdit={detail ? () => openEdit(detail) : undefined}
        onDelete={detail ? () => onDelete(detail) : undefined}
        deleting={del.isPending}
      >
        {detail && (
          <DefList>
            <DefRow label={t('products.nameUz', 'Nomi (UZ)')}>{detail.name_uz}</DefRow>
            <DefRow label={t('products.nameRu', 'Nomi (RU)')}>{detail.name_ru}</DefRow>
            <DefRow label={t('products.sku', 'SKU / IMEI')}>{detail.sku}</DefRow>
            <DefRow label={t('products.basePrice', 'Sotuv narxi')}>{money(detail.base_price)} {t('billing.currency', "so'm")}</DefRow>
            <DefRow label={t('products.costPrice', 'Tannarx')}>{detail.cost_price ? money(detail.cost_price) : null}</DefRow>
            <DefRow label={t('products.stock', 'Omborda qoldiq')}>
              <span className={isLow(detail) ? 'text-danger' : ''}>{detail.stock ?? 0}</span>
            </DefRow>
            <DefRow label={t('products.minStockLevel', 'Minimal qoldiq')}>{detail.min_stock_level}</DefRow>
            <DefRow label={t('customers.colStatus', 'Holat')}>
              {detail.is_active ? t('status.active', 'Faol') : t('status.inactive', 'Nofaol')}
            </DefRow>
          </DefList>
        )}
      </DetailModal>

      <ProductModal open={open} onClose={() => setOpen(false)} existing={editing} />
    </>
  );
}

// Re-export needed by InstallmentsPage which imports it from this module.
export { EmptyCard } from './CustomersPage';
