import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronRight, Loader2, Search } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { ProductThumb } from '@/components/ui/ProductThumb';
import { cn } from '@/lib/cn';
import {
  useCatalogBrands, useCatalogCategories, useCatalogModels, useTenantSettings,
  type CatalogModelRow,
} from '@/lib/queries';

interface Props {
  open:    boolean;
  onClose: () => void;
  /** Called with the chosen model + variant axes the user filled in. */
  onPick:  (picked: PickedProduct) => void;
}

export interface PickedProduct {
  catalog_model_id: string;
  model_name:       string;
  brand_name:       string;
  category_slug:    string;
  variant_label:    string;
  attributes:       Record<string, string>;
}

type Step = 'category' | 'brand' | 'model' | 'variant';

/**
 * 4-step catalog picker:
 *   Category (Telefon/Noutbuk/…) → Brand (Apple/Samsung/…) → Model (iPhone 15
 *   Pro Max) → Variant (Black, 256GB).
 *
 * Each step is searchable. "Back" returns to the previous step preserving
 * earlier choices. "Pick" emits the final selection.
 */
export function ProductPickerModal({ open, onClose, onPick }: Props) {
  const { t, i18n } = useTranslation();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';

  const [step, setStep]         = useState<Step>('category');
  const [catSlug, setCatSlug]   = useState<string | null>(null);
  const [catName, setCatName]   = useState<string>('');
  const [brandId, setBrandId]   = useState<string | null>(null);
  const [brandName, setBrandName] = useState<string>('');
  const [model, setModel]       = useState<CatalogModelRow | null>(null);
  const [variant, setVariant]   = useState<Record<string, string>>({});
  const [search, setSearch]     = useState('');
  const [showAll, setShowAll]   = useState(false);

  // Filter the catalog to the tenant's segment so a furniture shop doesn't
  // wade through phones. "general"/"other" or the toggle → show everything.
  const settings = useTenantSettings();
  const bizType  = settings.data?.profile.business_type ?? null;
  const segmented = !!bizType && bizType !== 'general' && bizType !== 'other';
  const cats     = useCatalogCategories(segmented && !showAll ? bizType : null);
  const brands   = useCatalogBrands(catSlug);
  // Brands can span categories now, so scope models to the chosen category.
  const catId    = cats.data?.find((c) => c.slug === catSlug)?.id ?? null;
  const models   = useCatalogModels(brandId, catId);

  // Reset on close
  useEffect(() => {
    if (open) return;
    setStep('category'); setCatSlug(null); setCatName('');
    setBrandId(null); setBrandName('');
    setModel(null); setVariant({}); setSearch('');
  }, [open]);

  // Reset search when step changes
  useEffect(() => { setSearch(''); }, [step]);

  const filteredCats = useMemo(() => {
    const items = cats.data ?? [];
    if (!search) return items;
    return items.filter((c) =>
      (lng === 'ru' ? c.name_ru : c.name_uz).toLowerCase().includes(search.toLowerCase())
      || c.slug.includes(search.toLowerCase()),
    );
  }, [cats.data, search, lng]);

  const filteredBrands = useMemo(() => {
    const items = brands.data ?? [];
    if (!search) return items;
    return items.filter((b) => b.name.toLowerCase().includes(search.toLowerCase()));
  }, [brands.data, search]);

  const filteredModels = useMemo(() => {
    const items = models.data ?? [];
    if (!search) return items;
    return items.filter((m) => m.name.toLowerCase().includes(search.toLowerCase()));
  }, [models.data, search]);

  const pickModel = (m: CatalogModelRow) => {
    setModel(m);
    // Pre-fill first option of each axis if the template has any.
    const tpl = m.attributes_template || {};
    const seeded: Record<string, string> = {};
    for (const [axis, options] of Object.entries(tpl)) {
      if (Array.isArray(options) && options.length > 0) seeded[axis] = options[0];
    }
    setVariant(seeded);
    setStep('variant');
  };

  const confirmPick = () => {
    if (!model) return;
    const label = Object.entries(variant).map(([, v]) => v).filter(Boolean).join(' · ');
    onPick({
      catalog_model_id: model.id,
      model_name:       model.name,
      brand_name:       brandName,
      category_slug:    catSlug ?? '',
      variant_label:    label,
      attributes:       variant,
    });
    onClose();
  };

  const stepIndex = { category: 1, brand: 2, model: 3, variant: 4 }[step];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('catalog.pickTitle')}
      subtitle={`${stepIndex} / 4 · ${stepLabel(step, t)}`}
      size="lg"
      footer={
        <div className="flex w-full items-center justify-between">
          {step !== 'category' ? (
            <Button variant="outline" size="md" onClick={() => goBack(step, setStep)}>
              <ArrowLeft size={14} /> {t('catalog.back')}
            </Button>
          ) : <span />}
          {step === 'variant' && (
            <Button variant="primary" size="md" onClick={confirmPick} disabled={!model}>
              {t('catalog.pickConfirm')}
            </Button>
          )}
        </div>
      }
    >
      {/* Breadcrumb */}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[12px] text-ink-soft">
        {catName && <span className="font-medium">{catName}</span>}
        {catName && brandName && <ChevronRight size={12} />}
        {brandName && <span className="font-medium">{brandName}</span>}
        {brandName && model && <ChevronRight size={12} />}
        {model && <span className="font-medium text-accent">{model.name}</span>}
      </div>

      {/* Search */}
      {step !== 'variant' && (
        <div className="relative mb-4">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('catalog.search')}
            className="h-10 w-full rounded-xl border border-line bg-cream pl-9 pr-3 text-sm focus:border-ink/30 focus:bg-white focus:outline-none"
          />
        </div>
      )}

      {step === 'category' && (
        <>
          {segmented && (
            <button type="button" onClick={() => setShowAll((v) => !v)}
                    className="mb-3 inline-flex items-center gap-1.5 rounded-pill border border-line px-3 py-1.5 text-[12px] font-medium text-ink-soft hover:bg-ink/5">
              {showAll
                ? t('catalog.showSegment', 'Faqat mening sohamni ko‘rsatish')
                : t('catalog.showAll', 'Barcha toifalarni ko‘rsatish')}
            </button>
          )}
          {cats.isLoading && <CenterLoader />}
          {!cats.isLoading && filteredCats.length === 0 && <PickerEmpty />}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filteredCats.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => { setCatSlug(c.slug); setCatName(lng === 'ru' ? c.name_ru : c.name_uz); setStep('brand'); }}
                className="flex flex-col items-start gap-2 rounded-xl border border-line bg-cream p-4 text-left transition hover:border-ink/30 hover:bg-white"
              >
                {c.icon_url
                  ? <img src={c.icon_url} alt="" className="h-8 w-8 object-contain" />
                  : <span className="text-2xl leading-none">{c.icon_emoji || '📦'}</span>}
                <span className="text-[11px] uppercase tracking-wider text-muted">{c.brand_count} {t('common.brands')}</span>
                <span className="text-[15px] font-semibold">{lng === 'ru' ? c.name_ru : c.name_uz}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'brand' && (
        <>
          {brands.isLoading && <CenterLoader />}
          {!brands.isLoading && filteredBrands.length === 0 && <PickerEmpty />}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filteredBrands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => { setBrandId(b.id); setBrandName(b.name); setStep('model'); }}
                className="flex flex-col items-start gap-2 rounded-xl border border-line bg-cream p-4 text-left transition hover:border-ink/30 hover:bg-white"
              >
                {b.logo_url
                  ? <img src={b.logo_url} alt="" className="h-8 w-8 object-contain" />
                  : <span className="grid h-8 w-8 place-items-center rounded-lg bg-surface text-sm font-bold text-muted">{b.name.charAt(0)}</span>}
                <span className="text-[11px] uppercase tracking-wider text-muted">{b.model_count} {t('common.models')}</span>
                <span className="text-[15px] font-semibold">{b.name}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'model' && (
        <>
          {models.isLoading && <CenterLoader />}
          {!models.isLoading && filteredModels.length === 0 && <PickerEmpty />}
          <ul className="divide-y divide-line rounded-xl border border-line">
            {filteredModels.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => pickModel(m)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-cream"
                >
                  <ProductThumb photo={m.image_url} category={catName} brand={brandName} size={40} rounded="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{m.name}</div>
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {step === 'variant' && model && (
        <div className="space-y-4">
          <div className="rounded-xl bg-cream p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted">{brandName}</div>
            <div className="text-[16px] font-semibold">{model.name}</div>
          </div>

          {Object.entries(model.attributes_template || {}).map(([axis, options]) => (
            <div key={axis}>
              <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{axisLabel(axis, t)}</div>
              <div className="flex flex-wrap gap-2">
                {(options as string[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setVariant((p) => ({ ...p, [axis]: opt }))}
                    className={cn(
                      'h-9 rounded-pill border px-4 text-sm font-medium transition',
                      variant[axis] === opt
                        ? 'border-ink bg-ink text-white'
                        : 'border-line bg-cream text-ink-soft hover:text-ink',
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {Object.keys(model.attributes_template || {}).length === 0 && (
            <div className="rounded-xl border border-dashed border-line bg-cream p-4 text-sm text-muted">
              {t('catalog.noVariants')}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function goBack(step: Step, setStep: (s: Step) => void) {
  const order: Step[] = ['category', 'brand', 'model', 'variant'];
  const idx = order.indexOf(step);
  if (idx > 0) setStep(order[idx - 1]);
}

function stepLabel(step: Step, t: (k: string) => string) {
  return ({
    category: t('catalog.stepCategory'),
    brand:    t('catalog.stepBrand'),
    model:    t('catalog.stepModel'),
    variant:  t('catalog.stepVariant'),
  } as const)[step];
}

function axisLabel(axis: string, t: (k: string) => string) {
  const map: Record<string, string> = {
    color:        t('catalog.axisColor'),
    storage:      t('catalog.axisStorage'),
    ram:          t('catalog.axisRam'),
    size:         t('catalog.axisSize'),
    resolution:   t('catalog.axisResolution'),
    capacity:     t('catalog.axisCapacity'),
    transmission: t('catalog.axisTransmission'),
    engine:       t('catalog.axisEngine'),
    material:     t('catalog.axisMaterial'),
  };
  return map[axis] ?? axis;
}

function CenterLoader() {
  return (
    <div className="grid place-items-center py-16 text-sm text-muted">
      <Loader2 size={20} className="animate-spin" />
    </div>
  );
}

function PickerEmpty() {
  const { t } = useTranslation();
  return (
    <div className="grid place-items-center gap-1 py-12 text-center">
      <Search size={20} className="text-muted" />
      <p className="text-sm text-muted">{t('catalog.pickerEmpty', { defaultValue: 'Hech narsa topilmadi' })}</p>
    </div>
  );
}
