import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  useCatalogCategories, useCatalogBrands, useCatalogModels,
} from '@/lib/queries';
import {
  useCreateCategory, useCreateBrand, useCreateCatalogModel,
  useUpdateCategory, useUpdateBrand, useUpdateCatalogModel,
  useDeleteCatalogCategory, useDeleteCatalogBrand, useDeleteCatalogModel,
} from '@/lib/mutations';

type Pane = 'category' | 'brand' | 'model';
type CatItem = { id: string; slug: string; name_uz: string; name_ru: string };
type BrandItem = { id: string; slug: string; name: string };
type ModelItem = { id: string; slug: string; name: string; release_year: number | null; suggested_price: number | null };

/**
 * 3-column catalog manager:
 *   [Categories] → [Brands of cat] → [Models of brand]
 * On each pane there's a "+ Add" button at the top, and per-row delete.
 */
export default function PlatformCatalogPage() {
  const { t, i18n } = useTranslation();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';

  const cats   = useCatalogCategories();
  const [catSlug,  setCatSlug]  = useState<string | null>(null);
  const [catId,    setCatId]    = useState<string | null>(null);
  const [brandId,  setBrandId]  = useState<string | null>(null);
  const [modalFor, setModalFor] = useState<Pane | null>(null);
  const [editCat,   setEditCat]   = useState<CatItem | null>(null);
  const [editBrand, setEditBrand] = useState<BrandItem | null>(null);
  const [editModel, setEditModel] = useState<ModelItem | null>(null);

  const brands = useCatalogBrands(catSlug);
  const models = useCatalogModels(brandId);

  // When list refreshes, keep selection valid.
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

      {/* Mobile drill-down: a single pane at a time with a back step. */}
      {(catId || brandId) && (
        <button
          onClick={() => { if (brandId) setBrandId(null); else { setCatId(null); setCatSlug(null); } }}
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink lg:hidden"
        >
          <ArrowLeft size={16} /> {t('common.back', 'Orqaga')}
        </button>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* CATEGORIES — on mobile, only when no category is selected */}
        <div className={cn(catId && 'hidden lg:block')}>
        <Pane
          title={t('platformCatalog.categories')}
          onAdd={() => setModalFor('category')}
          empty={t('platformCatalog.noCategories')}
          isLoading={cats.isLoading}
          items={(cats.data ?? []).map((c) => ({
            id: c.id,
            primary: lng === 'ru' ? c.name_ru : c.name_uz,
            secondary: `${c.brand_count} ${t('common.brands')}`,
            selected: catId === c.id,
            onSelect: () => { setCatId(c.id); setCatSlug(c.slug); setBrandId(null); },
            onEdit: () => setEditCat({ id: c.id, slug: c.slug, name_uz: c.name_uz, name_ru: c.name_ru }),
          }))}
          deleteHook={useDeleteCatalogCategory}
        />
        </div>

        {/* BRANDS — on mobile, only when a category is selected and no brand yet */}
        <div className={cn((!catId || brandId) && 'hidden lg:block')}>
        {catId ? (
          <Pane
            title={t('platformCatalog.brands')}
            onAdd={() => setModalFor('brand')}
            empty={t('platformCatalog.noBrands')}
            isLoading={brands.isLoading}
            items={(brands.data ?? []).map((b) => ({
              id: b.id,
              primary: b.name,
              secondary: `${b.model_count} ${t('common.models')}`,
              selected: brandId === b.id,
              onSelect: () => setBrandId(b.id),
              onEdit: () => setEditBrand({ id: b.id, slug: b.slug, name: b.name }),
            }))}
            deleteHook={useDeleteCatalogBrand}
          />
        ) : <DimPane label={t('platformCatalog.selectCategory')} />}
        </div>

        {/* MODELS — on mobile, only when a brand is selected */}
        <div className={cn(!brandId && 'hidden lg:block')}>
        {brandId ? (
          <Pane
            title={t('platformCatalog.models')}
            onAdd={() => setModalFor('model')}
            empty={t('platformCatalog.noModels')}
            isLoading={models.isLoading}
            items={(models.data ?? []).map((m) => ({
              id: m.id,
              primary: m.name,
              secondary: `${m.release_year ?? '—'} · ${m.suggested_price ? new Intl.NumberFormat('uz').format(m.suggested_price) + ' UZS' : '—'}`,
              onEdit: () => setEditModel({ id: m.id, slug: m.slug, name: m.name, release_year: m.release_year ?? null, suggested_price: m.suggested_price ?? null }),
            }))}
            deleteHook={useDeleteCatalogModel}
          />
        ) : <DimPane label={t('platformCatalog.selectBrand')} />}
        </div>
      </div>

      <CreateCategoryModal open={modalFor === 'category' || !!editCat} editing={editCat} onClose={() => { setModalFor(null); setEditCat(null); }} />
      <CreateBrandModal open={modalFor === 'brand' || !!editBrand} editing={editBrand} onClose={() => { setModalFor(null); setEditBrand(null); }} categoryId={catId} />
      <CreateModelModal open={modalFor === 'model' || !!editModel} editing={editModel} onClose={() => { setModalFor(null); setEditModel(null); }} brandId={brandId} />
    </>
  );
}

interface PaneItem { id: string; primary: string; secondary: string; selected?: boolean; onSelect?: () => void; onEdit?: () => void }
interface PaneProps {
  title: string;
  onAdd: () => void;
  empty: string;
  isLoading: boolean;
  items: PaneItem[];
  deleteHook: () => { mutateAsync: (id: string) => Promise<unknown>; isPending: boolean };
}
function Pane({ title, onAdd, empty, isLoading, items, deleteHook }: PaneProps) {
  const { t } = useTranslation();
  const del = deleteHook();
  return (
    <div className="card flex flex-col p-0">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h3 className="text-[13px] font-semibold uppercase tracking-wider text-ink-soft">{title}</h3>
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus size={14} />
        </Button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto">
        {isLoading && <div className="px-4 py-8 text-center text-sm text-muted">{t('common.loading')}</div>}
        {!isLoading && items.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-muted">{empty}</div>
        )}
        <ul className="divide-y divide-line">
          {items.map((it) => (
            <li key={it.id} className={cn('group flex items-center gap-2 px-4 py-3', it.selected && 'bg-cream')}>
              <button onClick={it.onSelect}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{it.primary}</div>
                  <div className="truncate text-[11px] text-muted">{it.secondary}</div>
                </div>
                {it.onSelect && <ChevronRight size={14} className="ml-auto shrink-0 text-muted" />}
              </button>
              {it.onEdit && (
                <button onClick={it.onEdit} title={t('common.edit')}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-ink/5">
                  <Pencil size={12} />
                </button>
              )}
              <button
                onClick={async () => {
                  if (!(await confirmDialog({ message: t('platformCatalog.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
                  try { await del.mutateAsync(it.id); }
                  catch (ex) {
                    const e = ex as { response?: { data?: { detail?: string } } };
                    toast.error(e.response?.data?.detail ?? 'failed');
                  }
                }}
                disabled={del.isPending}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40"
              >
                <Trash2 size={12} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function DimPane({ label }: { label: string }) {
  return (
    <div className="card grid place-items-center px-4 py-12 text-sm text-muted">
      {label}
    </div>
  );
}

// ── Create modals ─────────────────────────────────────────────────────────

function CreateCategoryModal({ open, onClose, editing }: { open: boolean; onClose: () => void; editing?: CatItem | null }) {
  const { t } = useTranslation();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const busy = create.isPending || update.isPending;
  const [slug, setSlug] = useState('');
  const [uz, setUz] = useState('');
  const [ru, setRu] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) { setSlug(editing.slug); setUz(editing.name_uz); setRu(editing.name_ru); }
    else { setSlug(''); setUz(''); setRu(''); }
    setErr(null);
  }, [open, editing]);

  const submit = async () => {
    setErr(null);
    try {
      const body = { slug: slug.trim(), name_uz: uz.trim(), name_ru: ru.trim() };
      if (editing) await update.mutateAsync({ id: editing.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? t('common.edit') : t('platformCatalog.newCategory')}
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={busy}>{t('common.save')}</Button>
             </>
           }>
      <div className="grid gap-3">
        <Field label={t('platformCatalog.slug')} required hint="lowercase, dashes only">
          <input className={inputCls} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="phone" />
        </Field>
        <Field label={t('platformCatalog.nameUz')} required>
          <input className={inputCls} value={uz} onChange={(e) => setUz(e.target.value)} placeholder="Telefon" />
        </Field>
        <Field label={t('platformCatalog.nameRu')} required>
          <input className={inputCls} value={ru} onChange={(e) => setRu(e.target.value)} placeholder="Телефон" />
        </Field>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

function CreateBrandModal({ open, onClose, categoryId, editing }: { open: boolean; onClose: () => void; categoryId: string | null; editing?: BrandItem | null }) {
  const { t } = useTranslation();
  const create = useCreateBrand();
  const update = useUpdateBrand();
  const busy = create.isPending || update.isPending;
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    if (editing) { setSlug(editing.slug); setName(editing.name); }
    else { setSlug(''); setName(''); }
    setErr(null);
  }, [open, editing]);

  const submit = async () => {
    setErr(null);
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, body: { category_id: categoryId ?? '', slug: slug.trim(), name: name.trim() } });
      } else {
        if (!categoryId) return;
        await create.mutateAsync({ category_id: categoryId, slug: slug.trim(), name: name.trim() });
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
               <Button variant="primary" size="md" onClick={submit} disabled={busy}>{t('common.save')}</Button>
             </>
           }>
      <div className="grid gap-3">
        <Field label={t('platformCatalog.slug')} required hint="lowercase, dashes only">
          <input className={inputCls} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="apple" />
        </Field>
        <Field label={t('platformCatalog.brandName')} required>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Apple" />
        </Field>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

function CreateModelModal({ open, onClose, brandId, editing }: { open: boolean; onClose: () => void; brandId: string | null; editing?: ModelItem | null }) {
  const { t } = useTranslation();
  const create = useCreateCatalogModel();
  const update = useUpdateCatalogModel();
  const busy = create.isPending || update.isPending;
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [year, setYear] = useState<number | ''>('');
  const [price, setPrice] = useState<number | ''>('');
  const [attrs, setAttrs] = useState<AttrRow[]>(DEFAULT_ATTRS);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (editing) {
      setSlug(editing.slug); setName(editing.name);
      setYear(editing.release_year ?? ''); setPrice(editing.suggested_price ?? '');
      // Preserve attributes_template — the list payload omits it, so fetch the full model.
      api.get(`/catalog/models/${editing.id}`)
        .then((r) => setAttrs(tplToAttrs((r.data as { attributes_template?: unknown }).attributes_template)))
        .catch(() => setAttrs([]));
    } else {
      setSlug(''); setName(''); setYear(''); setPrice('');
      setAttrs(DEFAULT_ATTRS);
    }
  }, [open, editing]);

  const submit = async () => {
    setErr(null);
    const tpl = attrsToTpl(attrs);
    try {
      const body = {
        brand_id: brandId ?? '', slug: slug.trim(), name: name.trim(),
        release_year: year === '' ? null : Number(year),
        suggested_price: price === '' ? null : Number(price),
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
               <Button variant="primary" size="md" onClick={submit} disabled={busy}>{t('common.save')}</Button>
             </>
           }>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t('platformCatalog.slug')} required>
          <input className={inputCls} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="iphone-15-pro" />
        </Field>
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
          <Field label={t('platformCatalog.attributesTemplate')}
                 hint={t('platformCatalog.attributesHint', { defaultValue: "Variantlar: masalan rang, xotira. Tenantlar sotuvda shulardan tanlaydi." })}>
            <AttributeBuilder attrs={attrs} onChange={setAttrs} />
          </Field>
        </div>
        {err && <div className="md:col-span-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

// ── Attribute template builder ───────────────────────────────────────────────
// Catalog models carry an `attributes_template` of variant axes a tenant picks
// from at sale time, e.g. { color: ["Black","White"], storage: ["128GB"] }.
// We edit it as a structured key→chips builder instead of raw JSON so platform
// staff never has to hand-write (or break) JSON.
type AttrRow = { key: string; values: string[] };
const DEFAULT_ATTRS: AttrRow[] = [
  { key: 'color', values: ['Black', 'White'] },
  { key: 'storage', values: ['128GB', '256GB'] },
];

function tplToAttrs(tpl: unknown): AttrRow[] {
  if (!tpl || typeof tpl !== 'object') return [];
  return Object.entries(tpl as Record<string, unknown>).map(([key, v]) => ({
    key,
    values: Array.isArray(v) ? v.map(String) : [],
  }));
}
function attrsToTpl(attrs: AttrRow[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const a of attrs) {
    const k = a.key.trim();
    if (!k) continue;
    const vals = a.values.map((v) => v.trim()).filter(Boolean);
    out[k] = Array.from(new Set(vals));
  }
  return out;
}

function AttributeBuilder({ attrs, onChange }: { attrs: AttrRow[]; onChange: (next: AttrRow[]) => void }) {
  const { t } = useTranslation();
  const setRow = (i: number, patch: Partial<AttrRow>) =>
    onChange(attrs.map((a, idx) => (idx === i ? { ...a, ...patch } : a)));
  const removeRow = (i: number) => onChange(attrs.filter((_, idx) => idx !== i));
  const addRow = () => onChange([...attrs, { key: '', values: [] }]);

  return (
    <div className="grid gap-2.5">
      {attrs.map((row, i) => (
        <div key={i} className="rounded-xl border border-line bg-cream p-2.5">
          <div className="flex items-center gap-2">
            <input
              className={inputCls}
              value={row.key}
              onChange={(e) => setRow(i, { key: e.target.value })}
              placeholder={t('platformCatalog.attrKeyPlaceholder', { defaultValue: 'Xususiyat (rang, xotira…)' })}
            />
            <button type="button" onClick={() => removeRow(i)}
                    title={t('common.delete')}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)]">
              <Trash2 size={14} />
            </button>
          </div>
          <ChipInput values={row.values} onChange={(values) => setRow(i, { values })} />
        </div>
      ))}
      <button type="button" onClick={addRow}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-2 text-[13px] font-medium text-ink-soft hover:border-accent hover:text-accent">
        <Plus size={14} /> {t('platformCatalog.addAttribute', { defaultValue: "Xususiyat qo'shish" })}
      </button>
    </div>
  );
}

function ChipInput({ values, onChange }: { values: string[]; onChange: (next: string[]) => void }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const commit = () => {
    const v = draft.trim();
    if (v && !values.includes(v)) onChange([...values, v]);
    setDraft('');
  };
  const remove = (v: string) => onChange(values.filter((x) => x !== v));
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {values.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-pill border border-line bg-surface px-2.5 py-1 text-[12px]">
          {v}
          <button type="button" onClick={() => remove(v)} className="text-muted hover:text-danger"><X size={12} /></button>
        </span>
      ))}
      <input
        className="min-w-[120px] flex-1 bg-transparent px-1 py-1 text-[13px] outline-none"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); }
          else if (e.key === 'Backspace' && !draft && values.length) remove(values[values.length - 1]!);
        }}
        onBlur={commit}
        placeholder={t('platformCatalog.attrValuePlaceholder', { defaultValue: "Qiymat — Enter bilan qo'shing" })}
      />
    </div>
  );
}
