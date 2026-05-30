import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronRight, ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { ImageUploadField } from '@/components/ui/ImageUploadField';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  useCatalogCategories, useCatalogBrands, useCatalogModels,
  type CatalogCategoryRow,
} from '@/lib/queries';
import {
  useCreateBrand, useCreateCatalogModel,
  useUpdateBrand, useUpdateCatalogModel,
  useDeleteCatalogCategory, useDeleteCatalogBrand, useDeleteCatalogModel,
} from '@/lib/mutations';
import { COLOR_POOL, colorHex, slugify, type AttrField } from '@/lib/catalogSchema';
import { CategorySchemaModal, type CategoryFull } from './_modals/CategorySchemaModal';

type Pane = 'category' | 'brand' | 'model';
type BrandItem = { id: string; slug: string; name: string; logo_url: string | null };
type ModelItem = { id: string; slug: string; name: string; release_year: number | null; suggested_price: number | null; image_url: string | null };

/**
 * Catalog manager — card-based drill-down:
 *   [Category cards] → [Brand cards] → [Model cards]
 * One level at a time with a breadcrumb back-step (works the same on mobile and
 * desktop). Each card carries inline edit + delete; a dashed "add" card opens
 * the relevant modal.
 */
export default function PlatformCatalogPage() {
  const { t, i18n } = useTranslation();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';

  const cats = useCatalogCategories();
  const [catId,   setCatId]   = useState<string | null>(null);
  const [catSlug, setCatSlug] = useState<string | null>(null);
  const [brandId, setBrandId] = useState<string | null>(null);

  const [modalFor,  setModalFor]  = useState<Pane | null>(null);
  const [editCat,   setEditCat]   = useState<CategoryFull | null>(null);
  const [editBrand, setEditBrand] = useState<BrandItem | null>(null);
  const [editModel, setEditModel] = useState<ModelItem | null>(null);

  const brands = useCatalogBrands(catSlug);
  const models = useCatalogModels(brandId);

  const category = cats.data?.find((c) => c.id === catId) ?? null;
  const brand = brands.data?.find((b) => b.id === brandId) ?? null;

  // Keep selection valid when lists refresh.
  useEffect(() => {
    if (catId && cats.data && !cats.data.find((c) => c.id === catId)) {
      setCatId(null); setCatSlug(null); setBrandId(null);
    }
  }, [cats.data, catId]);
  useEffect(() => {
    if (brandId && brands.data && !brands.data.find((b) => b.id === brandId)) {
      setBrandId(null);
    }
  }, [brands.data, brandId]);

  const delCat = useDeleteCatalogCategory();
  const delBrand = useDeleteCatalogBrand();
  const delModel = useDeleteCatalogModel();

  const confirmDelete = async (run: () => Promise<unknown>) => {
    if (!(await confirmDialog({ message: t('platformCatalog.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await run(); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  const level: Pane = brandId ? 'model' : catId ? 'brand' : 'category';

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.catalog').toUpperCase()}`}
          title={t('nav.catalog')}
          subtitle={t('platformCatalog.subtitle')}
          actions={<DesktopActionBar />}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.catalog')} />
      </div>

      {/* Breadcrumb / back-step */}
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        {level !== 'category' && (
          <button
            onClick={() => { if (brandId) setBrandId(null); else { setCatId(null); setCatSlug(null); } }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 font-medium text-ink-soft hover:text-ink hover:bg-ink/5"
          >
            <ArrowLeft size={15} /> {t('common.back', 'Orqaga')}
          </button>
        )}
        <Crumb label={t('platformCatalog.categories')} active={level === 'category'}
               onClick={level !== 'category' ? () => { setCatId(null); setCatSlug(null); setBrandId(null); } : undefined} />
        {category && (
          <>
            <ChevronRight size={14} className="text-muted" />
            <Crumb label={lng === 'ru' ? category.name_ru : category.name_uz} active={level === 'brand'}
                   onClick={level === 'model' ? () => setBrandId(null) : undefined} />
          </>
        )}
        {brand && (
          <>
            <ChevronRight size={14} className="text-muted" />
            <Crumb label={brand.name} active />
          </>
        )}
      </div>

      {/* CATEGORY cards */}
      {level === 'category' && (
        <CardGrid loading={cats.isLoading} empty={cats.data?.length === 0} emptyText={t('platformCatalog.noCategories')}
                  onAdd={() => setModalFor('category')} addLabel={t('platformCatalog.newCategory')}>
          {(cats.data ?? []).map((c) => (
            <Card
              key={c.id}
              media={<CategoryMedia c={c} />}
              title={lng === 'ru' ? c.name_ru : c.name_uz}
              subtitle={`${c.brand_count} ${t('common.brands')}`}
              onOpen={() => { setCatId(c.id); setCatSlug(c.slug); setBrandId(null); }}
              onEdit={() => setEditCat({
                id: c.id, slug: c.slug, name_uz: c.name_uz, name_ru: c.name_ru,
                icon_emoji: c.icon_emoji, icon_url: c.icon_url,
                attribute_schema: c.attribute_schema ?? [], identifier_schema: c.identifier_schema ?? [],
                business_types: c.business_types ?? [],
              })}
              onDelete={() => confirmDelete(() => delCat.mutateAsync(c.id))}
            />
          ))}
        </CardGrid>
      )}

      {/* BRAND cards */}
      {level === 'brand' && (
        <CardGrid loading={brands.isLoading} empty={brands.data?.length === 0} emptyText={t('platformCatalog.noBrands')}
                  onAdd={() => setModalFor('brand')} addLabel={t('platformCatalog.newBrand')}>
          {(brands.data ?? []).map((b) => (
            <Card
              key={b.id}
              media={b.logo_url
                ? <img src={b.logo_url} alt="" className="h-12 w-12 rounded-xl object-contain" />
                : <span className="grid h-12 w-12 place-items-center rounded-xl bg-cream text-lg font-semibold text-ink-soft">{b.name.slice(0, 1)}</span>}
              title={b.name}
              subtitle={`${b.model_count} ${t('common.models')}`}
              onOpen={() => setBrandId(b.id)}
              onEdit={() => setEditBrand({ id: b.id, slug: b.slug, name: b.name, logo_url: b.logo_url })}
              onDelete={() => confirmDelete(() => delBrand.mutateAsync(b.id))}
            />
          ))}
        </CardGrid>
      )}

      {/* MODEL cards */}
      {level === 'model' && (
        <CardGrid loading={models.isLoading} empty={models.data?.length === 0} emptyText={t('platformCatalog.noModels')}
                  onAdd={() => setModalFor('model')} addLabel={t('platformCatalog.newModel')}>
          {(models.data ?? []).map((m) => (
            <Card
              key={m.id}
              media={m.image_url
                ? <img src={m.image_url} alt="" className="h-12 w-12 rounded-xl object-contain" />
                : <span className="grid h-12 w-12 place-items-center rounded-xl bg-cream text-muted"><ImageIcon size={18} /></span>}
              title={m.name}
              subtitle={`${m.release_year ?? '—'} · ${m.suggested_price ? new Intl.NumberFormat('uz').format(m.suggested_price) + ' UZS' : '—'}`}
              onEdit={() => setEditModel({ id: m.id, slug: m.slug, name: m.name, release_year: m.release_year ?? null, suggested_price: m.suggested_price ?? null, image_url: m.image_url ?? null })}
              onDelete={() => confirmDelete(() => delModel.mutateAsync(m.id))}
            />
          ))}
        </CardGrid>
      )}

      <CategorySchemaModal open={modalFor === 'category' || !!editCat} editing={editCat} onClose={() => { setModalFor(null); setEditCat(null); }} />
      <CreateBrandModal open={modalFor === 'brand' || !!editBrand} editing={editBrand} onClose={() => { setModalFor(null); setEditBrand(null); }} categoryId={catId} />
      <CreateModelModal open={modalFor === 'model' || !!editModel} editing={editModel} onClose={() => { setModalFor(null); setEditModel(null); }} brandId={brandId} category={category} />
    </>
  );
}

function Crumb({ label, active, onClick }: { label: string; active?: boolean; onClick?: () => void }) {
  if (onClick && !active) {
    return <button onClick={onClick} className="truncate font-medium text-ink-soft hover:text-ink">{label}</button>;
  }
  return <span className={cn('truncate font-semibold', active ? 'text-ink' : 'text-muted')}>{label}</span>;
}

function CategoryMedia({ c }: { c: CatalogCategoryRow }) {
  if (c.icon_url) return <img src={c.icon_url} alt="" className="h-12 w-12 rounded-xl object-contain" />;
  return (
    <span className="grid h-12 w-12 place-items-center rounded-xl bg-cream text-2xl">
      {c.icon_emoji || '📦'}
    </span>
  );
}

// ── Card primitives ───────────────────────────────────────────────────────────

function CardGrid({
  loading, empty, emptyText, onAdd, addLabel, children,
}: {
  loading: boolean; empty?: boolean; emptyText: string;
  onAdd: () => void; addLabel: string; children: React.ReactNode;
}) {
  const { t } = useTranslation();
  if (loading) {
    return <div className="card p-12 text-center text-sm text-muted">{t('common.loading')}</div>;
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {children}
      <button
        onClick={onAdd}
        className="flex min-h-[8.5rem] flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line p-4 text-ink-soft transition hover:border-accent hover:text-accent"
      >
        <span className="grid h-10 w-10 place-items-center rounded-full bg-cream"><Plus size={18} /></span>
        <span className="text-[12px] font-medium">{addLabel}</span>
      </button>
      {empty && (
        <div className="col-span-full -mt-1 px-1 text-center text-[12px] text-muted">{emptyText}</div>
      )}
    </div>
  );
}

function Card({
  media, title, subtitle, onOpen, onEdit, onDelete,
}: {
  media: React.ReactNode; title: string; subtitle: string;
  onOpen?: () => void; onEdit?: () => void; onDelete?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="group relative flex min-h-[8.5rem] flex-col rounded-card border border-line bg-surface p-4 transition hover:border-ink/20 hover:shadow-pop">
      {/* hover actions */}
      <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition group-hover:opacity-100">
        {onEdit && (
          <button onClick={onEdit} title={t('common.edit')}
                  className="grid h-7 w-7 place-items-center rounded-lg bg-cream text-ink-soft hover:bg-ink/10">
            <Pencil size={12} />
          </button>
        )}
        {onDelete && (
          <button onClick={onDelete} title={t('common.delete')}
                  className="grid h-7 w-7 place-items-center rounded-lg bg-cream text-danger hover:bg-[color:var(--c-danger-soft)]">
            <Trash2 size={12} />
          </button>
        )}
      </div>

      <button
        onClick={onOpen}
        disabled={!onOpen}
        className={cn('flex flex-1 flex-col items-start gap-2.5 text-left', onOpen && 'cursor-pointer')}
      >
        {media}
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{title}</span>
          <span className="block truncate text-[12px] text-muted">{subtitle}</span>
        </span>
      </button>

      {onOpen && (
        <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-accent">
          {t('common.open', 'Ochish')} <ChevronRight size={13} />
        </div>
      )}
    </div>
  );
}

// ── Create / edit modals ──────────────────────────────────────────────────────

function CreateBrandModal({ open, onClose, categoryId, editing }: { open: boolean; onClose: () => void; categoryId: string | null; editing?: BrandItem | null }) {
  const { t } = useTranslation();
  const create = useCreateBrand();
  const update = useUpdateBrand();
  const busy = create.isPending || update.isPending;
  const [name, setName] = useState('');
  const [logo, setLogo] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    if (editing) { setName(editing.name); setLogo(editing.logo_url ?? ''); }
    else { setName(''); setLogo(''); }
    setErr(null);
  }, [open, editing]);

  const submit = async () => {
    setErr(null);
    // Slug is derived automatically from the name — never asked.
    const slug = slugify(name) || (editing?.slug ?? '');
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, body: { category_id: categoryId ?? '', slug, name: name.trim(), logo_url: logo.trim() || null } });
      } else {
        if (!categoryId) return;
        await create.mutateAsync({ category_id: categoryId, slug, name: name.trim(), logo_url: logo.trim() || null });
      }
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? t('common.edit') : t('platformCatalog.newBrand')}
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={busy || !name.trim()}>{t('common.save')}</Button>
             </>
           }>
      <div className="grid gap-3">
        <Field label={t('platformCatalog.brandName')} required hint={t('platformCatalog.brandNameHint', 'Bitta nom (masalan Apple) — tarjima shart emas')}>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Apple" />
        </Field>
        <Field label={t('platformCatalog.logoUrl', 'Logo (PNG)')} hint={t('platformCatalog.uploadOrUrl', 'Yuklang yoki havola qo‘ying')}>
          <ImageUploadField value={logo} onChange={setLogo} round placeholder="https://…/apple.png" />
        </Field>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

function CreateModelModal({ open, onClose, brandId, editing, category }: {
  open: boolean; onClose: () => void; brandId: string | null; editing?: ModelItem | null;
  category: CatalogCategoryRow | null;
}) {
  const { t, i18n } = useTranslation();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const create = useCreateCatalogModel();
  const update = useUpdateCatalogModel();
  const busy = create.isPending || update.isPending;
  const [name, setName] = useState('');
  const [year, setYear] = useState<number | ''>('');
  const [price, setPrice] = useState<number | ''>('');
  const [image, setImage] = useState('');
  // Variant axes come from the category schema (color, storage, …) — the model
  // only picks WHICH values it ships in. Map: axis key → selected values.
  const [variants, setVariants] = useState<Record<string, string[]>>({});
  const [err, setErr] = useState<string | null>(null);

  const variantAxes: AttrField[] = (category?.attribute_schema ?? []).filter((f) => f.variant);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (editing) {
      setName(editing.name);
      setYear(editing.release_year ?? ''); setPrice(editing.suggested_price ?? '');
      setImage(editing.image_url ?? '');
      // attributes_template is omitted from the list payload — fetch the full model.
      api.get(`/catalog/models/${editing.id}`)
        .then((r) => {
          const tpl = (r.data as { attributes_template?: Record<string, string[]> }).attributes_template;
          setVariants(tpl && typeof tpl === 'object' ? tpl : {});
        })
        .catch(() => setVariants({}));
    } else {
      setName(''); setYear(''); setPrice(''); setImage(''); setVariants({});
    }
  }, [open, editing]);

  const toggleValue = (axis: string, value: string) => {
    setVariants((prev) => {
      const cur = prev[axis] ?? [];
      const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
      return { ...prev, [axis]: next };
    });
  };

  const submit = async () => {
    setErr(null);
    // Drop empty axes; slug is auto-derived from the name.
    const tpl: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(variants)) if (v.length) tpl[k] = v;
    const slug = slugify(name) || (editing?.slug ?? '');
    try {
      const body = {
        brand_id: brandId ?? '', slug, name: name.trim(),
        release_year: year === '' ? null : Number(year),
        suggested_price: price === '' ? null : Number(price),
        image_url: image.trim() || null,
        attributes_template: tpl,
      };
      if (editing) await update.mutateAsync({ id: editing.id, body });
      else { if (!brandId) return; await create.mutateAsync(body); }
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? t('common.edit') : t('platformCatalog.newModel')} size="lg"
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={busy || !name.trim()}>{t('common.save')}</Button>
             </>
           }>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t('platformCatalog.modelName')} required>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="iPhone 15 Pro" />
        </Field>
        <Field label={t('platformCatalog.year')}>
          <input type="number" className={inputCls} value={year} onChange={(e) => setYear(e.target.value === '' ? '' : Number(e.target.value))} placeholder="2024" />
        </Field>
        <Field label={t('platformCatalog.suggestedPrice')} hint="UZS">
          <input type="number" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value === '' ? '' : Number(e.target.value))} placeholder="11500000" />
        </Field>
        <div className="md:col-span-2">
          <Field label={t('platformCatalog.imageUrl', 'Rasm')} hint={t('platformCatalog.uploadOrUrl', 'Yuklang yoki havola qo‘ying')}>
            <ImageUploadField value={image} onChange={setImage} placeholder="https://…/iphone-15-pro.png" />
          </Field>
        </div>

        {/* Variant values — driven by the category schema (translatable). */}
        <div className="md:col-span-2">
          <div className="mb-1.5 text-sm font-medium">{t('platformCatalog.attributesTemplate')}</div>
          {variantAxes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line bg-cream p-4 text-[12px] text-muted">
              {t('platformCatalog.noVariantAxes', 'Bu kategoriyada variant maydonlari yo‘q. Variantlarni (rang, xotira) kategoriya sxemasida belgilang.')}
            </p>
          ) : (
            <div className="grid gap-3">
              {variantAxes.map((axis) => (
                <VariantAxis
                  key={axis.key}
                  axis={axis}
                  lng={lng}
                  selected={variants[axis.key] ?? []}
                  onToggle={(value) => toggleValue(axis.key, value)}
                  onSetValues={(vals) => setVariants((p) => ({ ...p, [axis.key]: vals }))}
                />
              ))}
            </div>
          )}
        </div>

        {err && <div className="md:col-span-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

/** One variant axis editor. Colors → translatable swatch chips from COLOR_POOL.
 *  Enum axes → their predefined translatable values. Number axes (storage/ram)
 *  → free numeric value chips (e.g. 128, 256). */
function VariantAxis({ axis, lng, selected, onToggle, onSetValues }: {
  axis: AttrField; lng: 'uz' | 'ru';
  selected: string[]; onToggle: (value: string) => void;
  onSetValues: (vals: string[]) => void;
}) {
  const { t } = useTranslation();
  const label = lng === 'ru' ? axis.label_ru : axis.label_uz;

  return (
    <div className="rounded-xl border border-line bg-cream p-3">
      <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-ink-soft">
        {label}{axis.unit ? ` (${axis.unit})` : ''}
      </div>

      {axis.type === 'color' ? (
        <div className="flex flex-wrap gap-1.5">
          {COLOR_POOL.map((c) => {
            const sel = selected.includes(c.key);
            return (
              <button key={c.key} type="button" onClick={() => onToggle(c.key)}
                      className={cn('inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-[12px] transition',
                        sel ? 'border-ink bg-ink text-white' : 'border-line bg-surface hover:border-ink/30')}>
                <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: colorHex(c.key) }} />
                {c[lng]}
              </button>
            );
          })}
        </div>
      ) : axis.type === 'enum' && (axis.values?.length ?? 0) > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {(axis.values ?? []).map((v) => {
            const sel = selected.includes(v.value);
            return (
              <button key={v.value} type="button" onClick={() => onToggle(v.value)}
                      className={cn('rounded-pill border px-3 py-1 text-[12px] transition',
                        sel ? 'border-ink bg-ink text-white' : 'border-line bg-surface hover:border-ink/30')}>
                {lng === 'ru' ? v.label_ru : v.label_uz}
              </button>
            );
          })}
        </div>
      ) : (
        <NumberChips values={selected} onChange={onSetValues}
                     placeholder={t('platformCatalog.addValue', 'Qiymat — Enter')} unit={axis.unit ?? ''} />
      )}
    </div>
  );
}

function NumberChips({ values, onChange, placeholder, unit }: {
  values: string[]; onChange: (vals: string[]) => void; placeholder: string; unit: string;
}) {
  const [draft, setDraft] = useState('');
  const commit = () => {
    const v = draft.replace(/[^0-9.]/g, '').trim();
    if (v && !values.includes(v)) onChange([...values, v]);
    setDraft('');
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {values.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-pill border border-ink bg-ink px-2.5 py-1 text-[12px] text-white">
          {v}{unit ? ` ${unit}` : ''}
          <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} className="text-white/70 hover:text-white">×</button>
        </span>
      ))}
      <input
        className="min-w-[80px] flex-1 rounded-pill border border-dashed border-line bg-surface px-3 py-1 text-[12px] outline-none focus:border-accent"
        value={draft}
        inputMode="numeric"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); } }}
        onBlur={commit}
        placeholder={placeholder}
      />
    </div>
  );
}
