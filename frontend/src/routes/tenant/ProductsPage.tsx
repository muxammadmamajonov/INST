import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Boxes, Pencil, Plus, RotateCw, ShoppingBag, Trash2, Upload } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ProductThumb } from '@/components/ui/ProductThumb';
import { useTenantProducts, type ProductRow } from '@/lib/queries';
import { useDeleteProduct } from '@/lib/mutations';
import { money } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { apiErrorMessage, isNotFound } from '@/lib/errors';
import { ProductModal } from './_modals/ProductModal';
import { StockModal } from './_modals/StockModal';

export default function TenantProductsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const locale = useParams<{ locale: string }>().locale ?? (i18n.language.startsWith('ru') ? 'ru' : 'uz');
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => { const id = setTimeout(() => setDebouncedQ(q.trim()), 250); return () => clearTimeout(id); }, [q]);
  const query = useTenantProducts(debouncedQ ? { q: debouncedQ } : undefined);
  const rows = query.data?.items ?? [];
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [stockOf, setStockOf] = useState<ProductRow | null>(null);
  const del = useDeleteProduct();

  const openCreate = () => { setEditing(null); setOpen(true); };
  const openEdit = (p: ProductRow) => { setEditing(p); setOpen(true); };

  const onDelete = async (p: ProductRow) => {
    if (!(await confirmDialog({ message: t('products.deleteConfirm', { name: p.name_uz }), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await del.mutateAsync(p.id);
      toast.success(t('products.deleted', { defaultValue: "Mahsulot o'chirildi" }));
    } catch (ex) {
      if (isNotFound(ex)) { toast.info(t('products.alreadyDeleted', { defaultValue: "Mahsulot allaqachon o'chirilgan" })); return; }
      toast.error(apiErrorMessage(ex));
    }
  };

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

      <div className="mb-4">
        <SearchInput value={q} onChange={setQ} placeholder={t('products.searchPh', { defaultValue: 'Nomi, brend yoki SKU…' })} />
      </div>

      {query.isLoading ? (
        <SkeletonList rows={6} />
      ) : query.isError ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <p className="text-sm text-danger">{t('common.loadFailed')}</p>
          <button onClick={() => query.refetch()} className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium text-ink-soft hover:bg-ink/5">
            <RotateCw size={14} /> {t('common.retry')}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
          <ShoppingBag size={22} className="text-muted" />
          <h3 className="text-lg font-semibold">{debouncedQ ? t('common.noResults') : t('products.emptyTitle')}</h3>
          {!debouncedQ && <p className="max-w-md text-sm text-muted">{t('products.emptyBody')}</p>}
          {!debouncedQ && (
            <Button variant="primary" size="md" onClick={openCreate} className="mt-2">
              <Plus size={14} /> {t('products.create')}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => (
            <article key={p.id} className="card flex flex-col p-5">
              <div className="flex items-start gap-3">
                <ProductThumb photo={p.photo_urls?.[0]} category={p.category} brand={p.brand} size={52} />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] uppercase tracking-wider text-muted">
                    {[p.brand, p.category].filter(Boolean).join(' · ') || '—'}
                  </div>
                  <h3 className="mt-0.5 truncate text-[15px] font-semibold">{p.name_uz}</h3>
                  {p.name_ru && <div className="truncate text-[12px] text-muted">{p.name_ru}</div>}
                </div>
                {p.is_active
                  ? <Badge tone="success">{t('status.active')}</Badge>
                  : <Badge tone="neutral">{t('status.inactive')}</Badge>}
              </div>

              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold tabular-nums">{money(p.base_price)}</span>
                <span className="text-[12px] text-muted">{t('billing.currency')}</span>
              </div>

              <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-muted">
                {p.sku && <span className="rounded-pill border border-line px-2 py-0.5">SKU: {p.sku}</span>}
                {typeof p.stock === 'number' && (() => {
                  const low = typeof p.min_stock_level === 'number' && p.stock <= p.min_stock_level;
                  return (
                    <span className={`rounded-pill border px-2 py-0.5 ${low ? 'border-danger/40 bg-[color:var(--c-danger-soft)] text-danger' : 'border-line'}`}>
                      {t('products.stockShort')}: {p.stock}
                      {low && ` · ${t('stock.low', 'kam')}`}
                    </span>
                  );
                })()}
                {p.catalog_model_id && <span className="rounded-pill border border-line px-2 py-0.5 text-accent">{t('products.fromCatalogShort')}</span>}
              </div>

              <div className="mt-auto flex gap-2 pt-4">
                <Button variant="outline" size="sm" onClick={() => openEdit(p)} className="flex-1">
                  <Pencil size={14} /> {t('common.edit')}
                </Button>
                <button onClick={() => setStockOf(p)} title={t('stock.title', 'Ombor harakati')}
                        className="grid h-9 w-9 place-items-center rounded-xl border border-line text-ink-soft hover:bg-cream">
                  <Boxes size={14} />
                </button>
                <button onClick={() => onDelete(p)} disabled={del.isPending}
                        className="grid h-9 w-9 place-items-center rounded-xl border border-line text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40">
                  <Trash2 size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ProductModal open={open} onClose={() => setOpen(false)} existing={editing} />
      <StockModal open={!!stockOf} onClose={() => setStockOf(null)} product={stockOf} />
    </>
  );
}

// Re-export needed by InstallmentsPage which imports it from this module.
export { EmptyCard } from './CustomersPage';
