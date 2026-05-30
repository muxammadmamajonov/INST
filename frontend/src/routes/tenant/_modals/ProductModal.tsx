import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Layers } from 'lucide-react';
import { X } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { ImageUploadField } from '@/components/ui/ImageUploadField';
import { ProductThumb } from '@/components/ui/ProductThumb';
import {
  useCreateProduct, useUpdateProduct, type ProductWrite,
} from '@/lib/mutations';
import { useTenantSettings, type ProductRow, type CustomFieldDef } from '@/lib/queries';
import { ProductPickerModal, type PickedProduct } from './ProductPickerModal';

// Keys the catalog picker writes into attributes — never treated as
// user-editable named fields, so they survive an edit untouched.
const RESERVED_ATTR_KEYS = new Set(['variant', 'variant_label']);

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
  photo_urls: [],
  is_active: true,
};

/** Add or edit a product. Uses ProductPickerModal to pull category/brand/model
 *  from the global catalog and pre-fills name + brand + category. */
export function ProductModal({ open, onClose, existing }: Props) {
  const { t } = useTranslation();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const settings = useTenantSettings();
  const productFields: CustomFieldDef[] = settings.data?.product_form?.fields ?? [];
  const [form, setForm] = useState<ProductWrite>(EMPTY);
  const [attrs, setAttrs] = useState<Record<string, string>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [variantLabel, setVariantLabel] = useState('');
  const [draftPhoto, setDraftPhoto] = useState('');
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
        photo_urls:       existing.photo_urls ?? [],
        is_active:        existing.is_active,
      });
      const raw = (existing.attributes ?? {}) as Record<string, unknown>;
      const v = raw.variant_label;
      setVariantLabel(typeof v === 'string' ? v : '');
      // Hydrate named attribute values (everything except picker-reserved keys).
      const hydrated: Record<string, string> = {};
      for (const [k, val] of Object.entries(raw)) {
        if (RESERVED_ATTR_KEYS.has(k)) continue;
        if (val != null && typeof val !== 'object') hydrated[k] = String(val);
      }
      setAttrs(hydrated);
    } else {
      setForm(EMPTY);
      setVariantLabel('');
      setAttrs({});
    }
    setDraftPhoto('');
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

  const setAttr = (key: string, value: string) =>
    setAttrs((p) => ({ ...p, [key]: value }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!form.name_uz?.trim()) { setErr(t('products.errNameRequired')); return; }
    if (!form.base_price || form.base_price <= 0) { setErr(t('products.errPriceRequired')); return; }

    // Validate named catalog fields against their per-field rules.
    for (const f of productFields) {
      const val = (attrs[f.key] ?? '').trim();
      if (f.required && !val) {
        setErr(t('products.errFieldRequired', { label: f.label, defaultValue: `"${f.label}" majburiy` }));
        return;
      }
      if (val && f.type === 'imei') {
        if (!/^\d+$/.test(val)) {
          setErr(t('products.errImeiDigits', { label: f.label, defaultValue: `"${f.label}" faqat raqamlardan iborat bo'lishi kerak` }));
          return;
        }
        const max = f.max_length ?? 14;
        if (val.length > max) {
          setErr(t('products.errImeiLen', { label: f.label, max, defaultValue: `"${f.label}" maksimal ${max} ta raqam` }));
          return;
        }
      }
    }

    const body: ProductWrite = { ...form };
    // strip empty optional strings so backend Pydantic doesn't blow up
    (['name_ru', 'sku', 'category', 'brand'] as const).forEach((k) => {
      if (body[k] === '' || body[k] === null) delete body[k];
    });

    // Merge named attribute values onto any picker-supplied attributes
    // (variant / variant_label), dropping empty entries.
    const mergedAttrs: Record<string, unknown> = { ...(form.attributes ?? {}) };
    for (const f of productFields) {
      const val = (attrs[f.key] ?? '').trim();
      if (val) mergedAttrs[f.key] = val;
      else delete mergedAttrs[f.key];
    }
    if (Object.keys(mergedAttrs).length) body.attributes = mergedAttrs;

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

          {/* Tenant-defined named catalog fields (brand, model, storage,
              colour, IMEI 1/2…) with per-field rules. */}
          {productFields.length > 0 && (
            <div className="md:col-span-2 mt-1 border-t border-line pt-3">
              <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">
                {t('products.attrsTitle', 'Xususiyatlar')}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {productFields.map((f) => (
                  <Field key={f.key} label={f.label} required={f.required}
                         hint={f.type === 'imei' ? t('products.imeiHint', 'Faqat raqam, 14 tagacha') : undefined}>
                    {f.type === 'select' ? (
                      <select className={inputCls} required={f.required}
                              value={attrs[f.key] ?? ''}
                              onChange={(e) => setAttr(f.key, e.target.value)}>
                        <option value="">—</option>
                        {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : f.type === 'imei' ? (
                      <input className={inputCls} inputMode="numeric" required={f.required}
                             maxLength={f.max_length ?? 14} value={attrs[f.key] ?? ''}
                             onChange={(e) => setAttr(f.key, e.target.value.replace(/\D/g, '').slice(0, f.max_length ?? 14))} />
                    ) : (
                      <input className={inputCls} required={f.required}
                             type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : f.type === 'phone' ? 'tel' : 'text'}
                             value={attrs[f.key] ?? ''}
                             onChange={(e) => setAttr(f.key, e.target.value)} />
                    )}
                  </Field>
                ))}
              </div>
            </div>
          )}

          {/* Photos — uploaded to archive.org. First photo is the thumbnail. */}
          <div className="md:col-span-2 mt-1 border-t border-line pt-3">
            <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">
              {t('products.photos', 'Rasmlar')}
            </div>
            {(form.photo_urls?.length ?? 0) > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {form.photo_urls!.map((url, i) => (
                  <span key={url + i} className="relative">
                    <ProductThumb photo={url} category={form.category} brand={form.brand} size={64} />
                    <button type="button" onClick={() => setF('photo_urls', form.photo_urls!.filter((_, idx) => idx !== i))}
                            className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-ink text-white">
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <ImageUploadField
                  value={draftPhoto}
                  endpoint="/tenant/upload-image"
                  placeholder={t('products.photoHint', 'Rasm yuklang yoki havola qo‘ying')}
                  onChange={setDraftPhoto}
                />
              </div>
              <Button type="button" variant="outline" size="md" disabled={!draftPhoto.trim()}
                      onClick={() => { setF('photo_urls', [...(form.photo_urls ?? []), draftPhoto.trim()]); setDraftPhoto(''); }}>
                {t('common.add', 'Qo‘shish')}
              </Button>
            </div>
          </div>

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
