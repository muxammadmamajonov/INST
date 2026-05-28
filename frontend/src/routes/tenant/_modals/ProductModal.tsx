import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Layers } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  useCreateProduct, useUpdateProduct, type ProductWrite,
} from '@/lib/mutations';
import type { ProductRow } from '@/lib/queries';
import { ProductPickerModal, type PickedProduct } from './ProductPickerModal';

interface Props {
  open: boolean;
  onClose: () => void;
  existing?: ProductRow | null;
}

const EMPTY: ProductWrite = {
  name_uz: '',
  name_ru: '',
  sku: '',
  category: '',
  brand: '',
  catalog_model_id: null,
  base_price: 0,
  cost_price: undefined,
  stock: undefined,
  min_stock_level: undefined,
  is_active: true,
};

/** Add or edit a product. Uses ProductPickerModal to pull category/brand/model
 *  from the global catalog and pre-fills name + brand + category. */
export function ProductModal({ open, onClose, existing }: Props) {
  const { t } = useTranslation();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const [form, setForm] = useState<ProductWrite>(EMPTY);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [variantLabel, setVariantLabel] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setForm({
        name_uz:          existing.name_uz,
        name_ru:          existing.name_ru ?? '',
        sku:              existing.sku ?? '',
        category:         existing.category ?? '',
        brand:            existing.brand ?? '',
        catalog_model_id: existing.catalog_model_id,
        base_price:       existing.base_price,
        cost_price:       existing.cost_price ?? undefined,
        stock:            existing.stock ?? undefined,
        min_stock_level:  existing.min_stock_level ?? undefined,
        is_active:        existing.is_active,
      });
      const v = (existing.attributes as { variant_label?: string } | null)?.variant_label;
      setVariantLabel(typeof v === 'string' ? v : '');
    } else {
      setForm(EMPTY);
      setVariantLabel('');
    }
    setErr(null);
  }, [open, existing]);

  const setF = <K extends keyof ProductWrite>(k: K, v: ProductWrite[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const onPick = (p: PickedProduct) => {
    setForm((prev) => ({
      ...prev,
      catalog_model_id: p.catalog_model_id,
      brand:            p.brand_name,
      category:         p.category_slug,
      name_uz:          prev.name_uz || `${p.brand_name} ${p.model_name}`.trim(),
      name_ru:          prev.name_ru || `${p.brand_name} ${p.model_name}`.trim(),
      base_price:       prev.base_price || (p.suggested_price ?? 0),
      attributes:       { ...(prev.attributes ?? {}), variant: p.attributes, variant_label: p.variant_label },
    }));
    setVariantLabel(p.variant_label);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!form.name_uz?.trim()) { setErr(t('products.errNameRequired')); return; }
    if (!form.base_price || form.base_price <= 0) { setErr(t('products.errPriceRequired')); return; }
    const body: ProductWrite = { ...form };
    // strip empty optional strings so backend Pydantic doesn't blow up
    (['name_ru', 'sku', 'category', 'brand'] as const).forEach((k) => {
      if (body[k] === '' || body[k] === null) delete body[k];
    });
    try {
      if (existing) await update.mutateAsync({ id: existing.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      setErr(e.response?.data?.detail ?? e.message ?? 'failed');
    }
  };

  const busy = create.isPending || update.isPending;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={existing ? t('products.edit') : t('products.create')}
        subtitle={existing?.name_uz ?? t('products.modalSub')}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="md" onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" size="md" onClick={onSubmit} disabled={busy}>
              {busy && <Loader2 size={14} className="animate-spin" />}
              {t('common.save')}
            </Button>
          </>
        }
      >
        <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
          {/* Catalog picker — anchor of the experience */}
          <div className="md:col-span-2 flex items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-cream p-4">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-muted">{t('products.fromCatalog')}</div>
              {form.catalog_model_id ? (
                <div className="text-sm">
                  <span className="font-semibold">{form.brand}</span> · {form.name_uz}
                  {variantLabel && <span className="text-ink-soft"> · {variantLabel}</span>}
                </div>
              ) : (
                <div className="text-sm text-ink-soft">{t('products.pickFromCatalogHint')}</div>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)} type="button">
              <Layers size={14} /> {t('products.pickFromCatalog')}
            </Button>
          </div>

          <Field label={t('products.nameUz')} required>
            <input className={inputCls} value={form.name_uz} required
                   onChange={(e) => setF('name_uz', e.target.value)} />
          </Field>
          <Field label={t('products.nameRu')}>
            <input className={inputCls} value={form.name_ru ?? ''}
                   onChange={(e) => setF('name_ru', e.target.value)} />
          </Field>

          <Field label={t('products.sku')} hint="IMEI / Code">
            <input className={inputCls} value={form.sku ?? ''}
                   onChange={(e) => setF('sku', e.target.value)} />
          </Field>
          <Field label={t('products.stock')}>
            <input type="number" min={0} className={inputCls} value={form.stock ?? ''}
                   onChange={(e) => setF('stock', e.target.value ? Number(e.target.value) : undefined)} />
          </Field>

          <Field label={t('products.basePrice')} required hint="UZS">
            <input type="number" min={0} className={inputCls} value={form.base_price || ''} required
                   onChange={(e) => setF('base_price', Number(e.target.value))} />
          </Field>
          <Field label={t('products.costPrice')} hint="UZS">
            <input type="number" min={0} className={inputCls} value={form.cost_price ?? ''}
                   onChange={(e) => setF('cost_price', e.target.value ? Number(e.target.value) : undefined)} />
          </Field>
          <Field label={t('products.minStockLevel', 'Minimal qoldiq')} hint={t('products.minStockHint', 'Ogohlantirish chegarasi')}>
            <input type="number" min={0} className={inputCls} value={form.min_stock_level ?? ''}
                   onChange={(e) => setF('min_stock_level', e.target.value ? Number(e.target.value) : undefined)} />
          </Field>

          <label className="md:col-span-2 mt-1 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!form.is_active}
                   onChange={(e) => setF('is_active', e.target.checked)} />
            {t('products.isActive')}
          </label>

          {err && (
            <div className="md:col-span-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
              {err}
            </div>
          )}
        </form>
      </Modal>

      <ProductPickerModal open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={onPick} />
    </>
  );
}
