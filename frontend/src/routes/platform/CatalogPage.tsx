import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageIcon, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  useCatalogCategories, useAllCatalogBrands, useCatalogModelsFlat, useCatalogColors,
  type CatalogCategoryRow, type CatalogBrandRow, type CatalogModelRow, type CatalogColorRow,
} from '@/lib/queries';
import {
  useCreateBrand, useCreateCatalogModel, useUpdateBrand, useUpdateCatalogModel,
  useDeleteCatalogCategory, useDeleteCatalogBrand, useDeleteCatalogModel,
  useCreateColor, useUpdateColor, useDeleteColor,
} from '@/lib/mutations';
import { colorHex, slugify, type AttrField } from '@/lib/catalogSchema';
import { CategorySchemaModal, type CategoryFull } from './_modals/CategorySchemaModal';

type Tab = 'categories' | 'brands' | 'models' | 'colors';

/**
 * Catalog manager — three subpages (Categories / Brands / Models). Each is a
 * card grid; tapping a card opens a read-only detail popup whose footer carries
 * Edit + Delete (the Modal's own X closes it).
 */
export default function PlatformCatalogPage() {
  const { t, i18n } = useTranslation();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const [tab, setTab] = useState<Tab>('categories');

  const cats = useCatalogCategories();
  const catName = (id: string | null | undefined) => {
    const c = cats.data?.find((x) => x.id === id);
    return c ? (lng === 'ru' ? c.name_ru : c.name_uz) : '—';
  };

  const TABS: { key: Tab; label: string }[] = [
    { key: 'categories', label: t('platformCatalog.categories', 'Kategoriyalar') },
    { key: 'brands',     label: t('platformCatalog.brands', 'Brendlar') },
    { key: 'models',     label: t('platformCatalog.models', 'Mahsulotlar') },
    { key: 'colors',     label: t('platformCatalog.colors', 'Ranglar') },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader kicker={`PLATFORM · ${t('nav.catalog').toUpperCase()}`} title={t('nav.catalog')}
                    subtitle={t('platformCatalog.subtitle')} actions={<DesktopActionBar />} />
      </div>
      <div className="md:hidden"><MobileHeader title={t('nav.catalog')} /></div>

      <div className="mb-4 inline-flex rounded-card border border-line bg-surface p-1">
        {TABS.map((tt) => (
          <button key={tt.key} onClick={() => setTab(tt.key)}
                  className={cn('rounded-xl px-4 py-1.5 text-sm font-medium transition',
                    tab === tt.key ? 'bg-ink text-white' : 'text-ink-soft hover:bg-ink/5')}>
            {tt.label}
          </button>
        ))}
      </div>

      {tab === 'categories' && <CategoriesTab cats={cats} lng={lng} />}
      {tab === 'brands' && <BrandsTab cats={cats} lng={lng} catName={catName} />}
      {tab === 'models' && <ModelsTab cats={cats} lng={lng} catName={catName} />}
      {tab === 'colors' && <ColorsTab lng={lng} />}
    </>
  );
}

// ── Colors ─────────────────────────────────────────────────────────────────

function ColorsTab({ lng }: { lng: 'uz' | 'ru' }) {
  const { t } = useTranslation();
  const colors = useCatalogColors();
  const create = useCreateColor();
  const update = useUpdateColor();
  const del = useDeleteColor();
  const [editing, setEditing] = useState<CatalogColorRow | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <>
      <CardGrid loading={colors.isLoading} empty={colors.data?.length === 0} emptyText={t('platformCatalog.noColors', 'Rang yo‘q')}
                onAdd={() => setCreating(true)} addLabel={t('platformCatalog.newColor', 'Yangi rang')}>
        {(colors.data ?? []).map((c) => (
          <Card key={c.id}
                media={<span className="h-12 w-12 rounded-xl border border-black/10" style={{ background: c.hex ?? colorHex(c.slug) }} />}
                title={lng === 'ru' ? c.name_ru : c.name_uz}
                subtitle={c.slug}
                onClick={() => setEditing(c)} />
        ))}
      </CardGrid>
      <ColorModal open={creating || !!editing} editing={editing}
                  onClose={() => { setCreating(false); setEditing(null); }}
                  onDelete={editing ? () => confirmDelete(t, () => del.mutateAsync(editing.id)).then(() => setEditing(null)) : undefined}
                  create={create} update={update} deleting={del.isPending} />
    </>
  );
}

function ColorModal({ open, onClose, editing, onDelete, create, update, deleting }: {
  open: boolean; onClose: () => void; editing: CatalogColorRow | null; onDelete?: () => void;
  create: ReturnType<typeof useCreateColor>; update: ReturnType<typeof useUpdateColor>; deleting: boolean;
}) {
  const { t } = useTranslation();
  const [nameUz, setNameUz] = useState('');
  const [nameRu, setNameRu] = useState('');
  const [hex, setHex] = useState('#000000');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (editing) { setNameUz(editing.name_uz); setNameRu(editing.name_ru); setHex(editing.hex ?? '#000000'); }
    else { setNameUz(''); setNameRu(''); setHex('#000000'); }
  }, [open, editing]);

  const submit = async () => {
    setErr(null);
    const slug = editing?.slug ?? slugify(nameUz);
    try {
      if (editing) await update.mutateAsync({ id: editing.id, body: { slug, name_uz: nameUz.trim(), name_ru: nameRu.trim(), hex } });
      else await create.mutateAsync({ slug, name_uz: nameUz.trim(), name_ru: nameRu.trim(), hex });
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="sm" title={editing ? t('common.edit') : t('platformCatalog.newColor', 'Yangi rang')}
           footer={<>
             {onDelete && (
               <Button variant="outline" size="md" className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
                       disabled={deleting} onClick={onDelete}>
                 {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
               </Button>
             )}
             <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
             <Button variant="primary" size="md" onClick={submit} disabled={create.isPending || update.isPending || !nameUz.trim() || !nameRu.trim()}>{t('common.save')}</Button>
           </>}>
      <div className="grid gap-3">
        <div className="flex items-center gap-3">
          <input type="color" value={hex} onChange={(e) => setHex(e.target.value)}
                 className="h-12 w-12 cursor-pointer rounded-lg border border-line" />
          <input className={inputCls} value={hex} onChange={(e) => setHex(e.target.value)} placeholder="#000000" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('platformCatalog.nameUz', 'Nomi (uz)')} required>
            <input className={inputCls} value={nameUz} onChange={(e) => setNameUz(e.target.value)} placeholder="Qora" />
          </Field>
          <Field label={t('platformCatalog.nameRu', 'Nomi (ru)')} required>
            <input className={inputCls} value={nameRu} onChange={(e) => setNameRu(e.target.value)} placeholder="Чёрный" />
          </Field>
        </div>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

// ── shared card primitives ───────────────────────────────────────────────────

function CardGrid({ loading, empty, emptyText, onAdd, addLabel, children }: {
  loading: boolean; empty?: boolean; emptyText: string; onAdd: () => void; addLabel: string; children: React.ReactNode;
}) {
  const { t } = useTranslation();
  if (loading) return <div className="card p-12 text-center text-sm text-muted">{t('common.loading')}</div>;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {children}
      <button onClick={onAdd}
              className="flex min-h-[8.5rem] flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line p-4 text-ink-soft transition hover:border-accent hover:text-accent">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-cream"><Plus size={18} /></span>
        <span className="text-[12px] font-medium">{addLabel}</span>
      </button>
      {empty && <div className="col-span-full -mt-1 px-1 text-center text-[12px] text-muted">{emptyText}</div>}
    </div>
  );
}

function Card({ media, title, subtitle, onClick }: {
  media: React.ReactNode; title: string; subtitle: string; onClick: () => void;
}) {
  return (
    <button onClick={onClick}
            className="flex min-h-[8.5rem] flex-col items-start gap-2.5 rounded-card border border-line bg-surface p-4 text-left transition hover:border-ink/20 hover:shadow-pop">
      {media}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="block truncate text-[12px] text-muted">{subtitle}</span>
      </span>
    </button>
  );
}

/** Detail popup footer: Delete (bottom-left, danger) + Edit (bottom-right). The
 *  Modal's built-in X is the top-right close. */
function DetailFooter({ onDelete, onEdit, deleting }: { onDelete: () => void; onEdit: () => void; deleting: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <Button variant="outline" size="md" type="button"
              className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
              disabled={deleting} onClick={onDelete}>
        {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} {t('common.delete', "O'chirish")}
      </Button>
      <Button variant="primary" size="md" type="button" onClick={onEdit}>
        <Pencil size={14} /> {t('common.edit', 'Tahrirlash')}
      </Button>
    </>
  );
}

async function confirmDelete(t: ReturnType<typeof useTranslation>['t'], run: () => Promise<unknown>) {
  if (!(await confirmDialog({ message: t('platformCatalog.deleteConfirm'), danger: true, confirmLabel: t('common.delete') }))) return;
  try { await run(); }
  catch (ex) {
    const e = ex as { response?: { data?: { detail?: string } } };
    toast.error(e.response?.data?.detail ?? 'failed');
  }
}

// ── Categories ─────────────────────────────────────────────────────────────

function CategoriesTab({ cats, lng }: { cats: ReturnType<typeof useCatalogCategories>; lng: 'uz' | 'ru' }) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CategoryFull | null>(null);
  const [detail, setDetail] = useState<CatalogCategoryRow | null>(null);
  const del = useDeleteCatalogCategory();

  const toFull = (c: CatalogCategoryRow): CategoryFull => ({
    id: c.id, slug: c.slug, name_uz: c.name_uz, name_ru: c.name_ru,
    icon_emoji: c.icon_emoji, icon_url: c.icon_url,
    attribute_schema: c.attribute_schema ?? [], identifier_schema: c.identifier_schema ?? [],
    business_types: c.business_types ?? [],
  });

  return (
    <>
      <CardGrid loading={cats.isLoading} empty={cats.data?.length === 0} emptyText={t('platformCatalog.noCategories')}
                onAdd={() => setCreating(true)} addLabel={t('platformCatalog.newCategory')}>
        {(cats.data ?? []).map((c) => (
          <Card key={c.id}
                media={<span className="grid h-12 w-12 place-items-center rounded-xl bg-cream text-2xl">{c.icon_emoji || '📦'}</span>}
                title={lng === 'ru' ? c.name_ru : c.name_uz}
                subtitle={`${c.brand_count} ${t('common.brands')} · ${(c.attribute_schema ?? []).length} ${t('platformCatalog.fieldsShort', 'maydon')}`}
                onClick={() => setDetail(c)} />
        ))}
      </CardGrid>

      {detail && (
        <Modal open onClose={() => setDetail(null)} size="md"
               title={`${detail.icon_emoji ?? ''} ${lng === 'ru' ? detail.name_ru : detail.name_uz}`.trim()}
               subtitle={detail.slug}
               footer={<DetailFooter deleting={del.isPending}
                          onDelete={() => confirmDelete(t, () => del.mutateAsync(detail.id)).then(() => setDetail(null))}
                          onEdit={() => { setEditing(toFull(detail)); setDetail(null); }} />}>
          <div className="space-y-3 text-sm">
            <KV k={t('platformCatalog.brands', 'Brendlar')} v={String(detail.brand_count)} />
            <KV k={t('platformCatalog.bizTypes', 'Biznes turlari')} v={(detail.business_types ?? []).join(', ') || t('platformCatalog.allSegments', 'Barchaga')} />
            <div>
              <div className="mb-1 text-[11px] uppercase tracking-wider text-muted">{t('platformCatalog.fields', 'Maydonlar')}</div>
              {(detail.attribute_schema ?? []).length === 0
                ? <div className="text-[13px] text-muted">—</div>
                : <ul className="space-y-1">
                    {detail.attribute_schema.map((f) => (
                      <li key={f.key} className="flex items-center justify-between rounded-lg border border-line px-3 py-1.5">
                        <span>{lng === 'ru' ? f.label_ru : f.label_uz}</span>
                        <span className="text-[11px] text-muted">
                          {t(`platformCatalog.type_${f.type}`, f.type)}
                          {f.required ? ` · ${t('platformCatalog.required', 'majburiy')}` : ''}
                          {` · ${f.filled_by === 'platform' ? t('platformCatalog.byPlatform', 'platforma') : t('platformCatalog.byTenant', 'tenant')}`}
                        </span>
                      </li>
                    ))}
                  </ul>}
            </div>
          </div>
        </Modal>
      )}

      <CategorySchemaModal open={creating || !!editing} editing={editing}
                           onClose={() => { setCreating(false); setEditing(null); }} />
    </>
  );
}

// ── Brands ───────────────────────────────────────────────────────────────────

function BrandsTab({ cats, lng, catName }: {
  cats: ReturnType<typeof useCatalogCategories>; lng: 'uz' | 'ru'; catName: (id: string | null | undefined) => string;
}) {
  const { t } = useTranslation();
  const brands = useAllCatalogBrands();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CatalogBrandRow | null>(null);
  const [detail, setDetail] = useState<CatalogBrandRow | null>(null);
  const del = useDeleteCatalogBrand();

  return (
    <>
      <CardGrid loading={brands.isLoading} empty={brands.data?.length === 0} emptyText={t('platformCatalog.noBrands')}
                onAdd={() => setCreating(true)} addLabel={t('platformCatalog.newBrand')}>
        {(brands.data ?? []).map((b) => (
          <Card key={b.id}
                media={<span className="grid h-12 w-12 place-items-center rounded-xl bg-cream text-lg font-semibold text-ink-soft">{b.name.slice(0, 1)}</span>}
                title={b.name}
                subtitle={`${(b.category_ids ?? []).length} ${t('platformCatalog.categories', 'kategoriya').toLowerCase()}`}
                onClick={() => setDetail(b)} />
        ))}
      </CardGrid>

      {detail && (
        <Modal open onClose={() => setDetail(null)} size="md" title={detail.name}
               footer={<DetailFooter deleting={del.isPending}
                          onDelete={() => confirmDelete(t, () => del.mutateAsync(detail.id)).then(() => setDetail(null))}
                          onEdit={() => { setEditing(detail); setDetail(null); }} />}>
          <div className="space-y-2 text-sm">
            <div className="text-[11px] uppercase tracking-wider text-muted">{t('platformCatalog.inCategories', 'Kategoriyalar')}</div>
            <div className="flex flex-wrap gap-1.5">
              {(detail.category_ids ?? []).map((cid) => (
                <span key={cid} className="rounded-pill border border-line px-3 py-1 text-[12px]">{catName(cid)}</span>
              ))}
            </div>
          </div>
        </Modal>
      )}

      <BrandModal open={creating || !!editing} editing={editing} cats={cats.data ?? []} lng={lng}
                  onClose={() => { setCreating(false); setEditing(null); }} />
    </>
  );
}

function BrandModal({ open, onClose, editing, cats, lng }: {
  open: boolean; onClose: () => void; editing: CatalogBrandRow | null;
  cats: CatalogCategoryRow[]; lng: 'uz' | 'ru';
}) {
  const { t } = useTranslation();
  const create = useCreateBrand();
  const update = useUpdateBrand();
  const busy = create.isPending || update.isPending;
  const [name, setName] = useState('');
  const [catIds, setCatIds] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (editing) { setName(editing.name); setCatIds(editing.category_ids ?? []); }
    else { setName(''); setCatIds([]); }
  }, [open, editing]);

  const submit = async () => {
    setErr(null);
    const slug = slugify(name) || (editing?.slug ?? '');
    if (catIds.length === 0) { setErr(t('platformCatalog.pickCategory', 'Kamida bitta kategoriya tanlang')); return; }
    try {
      if (editing) await update.mutateAsync({ id: editing.id, body: { category_ids: catIds, slug, name: name.trim() } });
      else await create.mutateAsync({ category_ids: catIds, slug, name: name.trim() });
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? t('common.edit') : t('platformCatalog.newBrand')}
           footer={<>
             <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
             <Button variant="primary" size="md" onClick={submit} disabled={busy || !name.trim()}>{t('common.save')}</Button>
           </>}>
      <div className="grid gap-3">
        <Field label={t('platformCatalog.brandName')} required>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Apple" />
        </Field>
        <Field label={t('platformCatalog.brandCategories', 'Kategoriyalar')} required
               hint={t('platformCatalog.brandCategoriesHint', 'Bu brend qaysi kategoriyalarda ishlatiladi (bir nechta)')}>
          <MultiSelect value={catIds} onChange={setCatIds}
                       placeholder={t('platformCatalog.pickCategories', 'Kategoriyalarni tanlang') ?? ''}
                       options={cats.map((c) => ({ value: c.id, label: lng === 'ru' ? c.name_ru : c.name_uz }))} />
        </Field>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

// ── Models (Products) ──────────────────────────────────────────────────────

function ModelsTab({ cats, lng, catName }: {
  cats: ReturnType<typeof useCatalogCategories>; lng: 'uz' | 'ru'; catName: (id: string | null | undefined) => string;
}) {
  const { t } = useTranslation();
  const brands = useAllCatalogBrands();
  const [fCats, setFCats] = useState<string[]>([]);
  const [fBrands, setFBrands] = useState<string[]>([]);
  const [q, setQ] = useState('');
  // The flat endpoint takes a single category/brand; for multi-select we fetch
  // unfiltered and narrow client-side (catalog is small).
  const models = useCatalogModelsFlat({ q });
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CatalogModelRow | null>(null);
  const [detail, setDetail] = useState<CatalogModelRow | null>(null);
  const del = useDeleteCatalogModel();

  const brandName = (id: string) => brands.data?.find((b) => b.id === id)?.name ?? '—';

  const shown = useMemo(() => (models.data ?? []).filter((m) =>
    (fCats.length === 0 || (m.category_id && fCats.includes(m.category_id)))
    && (fBrands.length === 0 || fBrands.includes(m.brand_id)),
  ), [models.data, fCats, fBrands]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div className="min-w-[180px] flex-1">
          <div className="mb-1 text-[11px] uppercase tracking-wider text-muted">{t('platformCatalog.categories', 'Kategoriyalar')}</div>
          <MultiSelect value={fCats} onChange={setFCats} placeholder={t('common.all', 'Hammasi') ?? ''}
                       options={(cats.data ?? []).map((c) => ({ value: c.id, label: lng === 'ru' ? c.name_ru : c.name_uz }))} />
        </div>
        <div className="min-w-[160px] flex-1">
          <div className="mb-1 text-[11px] uppercase tracking-wider text-muted">{t('platformCatalog.brands', 'Brendlar')}</div>
          <MultiSelect value={fBrands} onChange={setFBrands} placeholder={t('common.all', 'Hammasi') ?? ''}
                       options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} />
        </div>
        <div className="min-w-[180px] flex-1">
          <div className="mb-1 text-[11px] uppercase tracking-wider text-muted">{t('common.search', 'Qidirish')}</div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className={cn(inputCls, 'pl-9')} value={q} onChange={(e) => setQ(e.target.value)}
                   placeholder={t('platformCatalog.searchModels', 'Model nomi…') ?? ''} />
          </div>
        </div>
      </div>

      <CardGrid loading={models.isLoading} empty={shown.length === 0} emptyText={t('platformCatalog.noModels')}
                onAdd={() => setCreating(true)} addLabel={t('platformCatalog.newModel')}>
        {shown.map((m) => (
          <Card key={m.id}
                media={m.image_url
                  ? <img src={m.image_url} alt="" className="h-12 w-12 rounded-xl object-contain" />
                  : <span className="grid h-12 w-12 place-items-center rounded-xl bg-cream text-muted"><ImageIcon size={18} /></span>}
                title={m.name}
                subtitle={`${brandName(m.brand_id)} · ${m.release_year ?? '—'}`}
                onClick={() => setDetail(m)} />
        ))}
      </CardGrid>

      {detail && (
        <Modal open onClose={() => setDetail(null)} size="md" title={detail.name}
               subtitle={`${brandName(detail.brand_id)} · ${catName(detail.category_id)}`}
               footer={<DetailFooter deleting={del.isPending}
                          onDelete={() => confirmDelete(t, () => del.mutateAsync(detail.id)).then(() => setDetail(null))}
                          onEdit={() => { setEditing(detail); setDetail(null); }} />}>
          <div className="space-y-2 text-sm">
            <KV k={t('platformCatalog.year', 'Yil')} v={String(detail.release_year ?? '—')} />
            <KV k={t('platformCatalog.brands', 'Brend')} v={brandName(detail.brand_id)} />
            <KV k={t('platformCatalog.categories', 'Kategoriya')} v={catName(detail.category_id)} />
            {Object.keys(detail.attributes_template ?? {}).length > 0 && (
              <div>
                <div className="mb-1 text-[11px] uppercase tracking-wider text-muted">{t('platformCatalog.attributesTemplate', 'Variantlar')}</div>
                {Object.entries(detail.attributes_template).map(([k, vals]) => (
                  <div key={k} className="text-[13px] text-ink-soft"><b>{k}:</b> {(vals as string[]).join(', ')}</div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}

      <ModelModal open={creating || !!editing} editing={editing} cats={cats.data ?? []}
                  allBrands={brands.data ?? []} lng={lng}
                  onClose={() => { setCreating(false); setEditing(null); }} />
    </>
  );
}

function ModelModal({ open, onClose, editing, cats, allBrands, lng }: {
  open: boolean; onClose: () => void; editing: CatalogModelRow | null;
  cats: CatalogCategoryRow[]; allBrands: CatalogBrandRow[]; lng: 'uz' | 'ru';
}) {
  const { t } = useTranslation();
  const create = useCreateCatalogModel();
  const update = useUpdateCatalogModel();
  const colors = useCatalogColors();
  const busy = create.isPending || update.isPending;

  const [catId, setCatId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [name, setName] = useState('');
  const [year, setYear] = useState<number | ''>('');
  const [image, setImage] = useState('');
  const [variants, setVariants] = useState<Record<string, string[]>>({});
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (editing) {
      setCatId(editing.category_id ?? ''); setBrandId(editing.brand_id);
      setName(editing.name); setYear(editing.release_year ?? ''); setImage(editing.image_url ?? '');
      api.get(`/catalog/models/${editing.id}`)
        .then((r) => setVariants((r.data as { attributes_template?: Record<string, string[]> }).attributes_template ?? {}))
        .catch(() => setVariants({}));
    } else {
      setCatId(''); setBrandId(''); setName(''); setYear(''); setImage(''); setVariants({});
    }
  }, [open, editing]);

  const category = cats.find((c) => c.id === catId) ?? null;
  // Brands available for the chosen category.
  const brandOptions = allBrands.filter((b) => !catId || (b.category_ids ?? []).includes(catId));
  const variantAxes: AttrField[] = (category?.attribute_schema ?? []).filter((f) => f.variant);

  const toggleValue = (axis: string, value: string, max?: number | null) => {
    setVariants((prev) => {
      const cur = prev[axis] ?? [];
      if (cur.includes(value)) return { ...prev, [axis]: cur.filter((v) => v !== value) };
      if (max && cur.length >= max) return prev;
      return { ...prev, [axis]: [...cur, value] };
    });
  };

  const submit = async () => {
    setErr(null);
    if (!catId) { setErr(t('platformCatalog.pickCategory', 'Kategoriya tanlang')); return; }
    if (!brandId) { setErr(t('platformCatalog.pickBrand', 'Brend tanlang')); return; }
    const tpl: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(variants)) if (v.length) tpl[k] = v;
    const slug = slugify(name) || (editing?.slug ?? '');
    try {
      const body = {
        brand_id: brandId, category_id: catId, slug, name: name.trim(),
        release_year: year === '' ? null : Number(year),
        image_url: image.trim() || null, attributes_template: tpl,
      };
      if (editing) await update.mutateAsync({ id: editing.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title={editing ? t('common.edit') : t('platformCatalog.newModel')}
           footer={<>
             <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
             <Button variant="primary" size="md" onClick={submit} disabled={busy || !name.trim() || !catId || !brandId}>{t('common.save')}</Button>
           </>}>
      <div className="grid gap-3 md:grid-cols-2">
        {/* Step 1: category, then brand (filtered) — the category drives the fields. */}
        <Field label={t('platformCatalog.categories', 'Kategoriya')} required>
          <Select value={catId} onChange={(v) => { setCatId(v); setBrandId(''); setVariants({}); }}
                  placeholder={t('platformCatalog.pickCategory', 'Tanlang') ?? ''}
                  options={cats.map((c) => ({ value: c.id, label: lng === 'ru' ? c.name_ru : c.name_uz }))} />
        </Field>
        <Field label={t('platformCatalog.brands', 'Brend')} required>
          <Select value={brandId} onChange={setBrandId} disabled={!catId}
                  placeholder={t('platformCatalog.pickBrand', 'Tanlang') ?? ''}
                  options={brandOptions.map((b) => ({ value: b.id, label: b.name }))} />
        </Field>
        <Field label={t('platformCatalog.modelName')} required>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="iPhone 15 Pro" />
        </Field>
        <Field label={t('platformCatalog.year')}>
          <input type="number" className={inputCls} value={year} onChange={(e) => setYear(e.target.value === '' ? '' : Number(e.target.value))} placeholder="2024" />
        </Field>
        <div className="md:col-span-2">
          <Field label={t('platformCatalog.imageUrl', 'Rasm (havola)')}>
            <input className={inputCls} value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://…/iphone-15-pro.png" />
          </Field>
        </div>

        {catId && (
          <div className="md:col-span-2">
            <div className="mb-1.5 text-sm font-medium">{t('platformCatalog.attributesTemplate', 'Variantlar')}</div>
            {variantAxes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-cream p-4 text-[12px] text-muted">
                {t('platformCatalog.noVariantAxes', 'Bu kategoriyada variant maydonlari yo‘q.')}
              </p>
            ) : (
              <div className="grid gap-3">
                {variantAxes.map((axis) => (
                  <VariantAxis key={axis.key} axis={axis} lng={lng} colors={colors.data ?? []}
                               selected={variants[axis.key] ?? []}
                               onToggle={(v) => toggleValue(axis.key, v, axis.max)}
                               onSetValues={(vals) => setVariants((p) => ({ ...p, [axis.key]: vals }))} />
                ))}
              </div>
            )}
          </div>
        )}

        {err && <div className="md:col-span-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

function VariantAxis({ axis, lng, colors, selected, onToggle, onSetValues }: {
  axis: AttrField; lng: 'uz' | 'ru'; colors: CatalogColorRow[];
  selected: string[]; onToggle: (value: string) => void; onSetValues: (vals: string[]) => void;
}) {
  const { t } = useTranslation();
  const label = lng === 'ru' ? axis.label_ru : axis.label_uz;
  return (
    <div className="rounded-xl border border-line bg-cream p-3">
      <div className="mb-2 flex items-center justify-between text-[12px] font-semibold uppercase tracking-wider text-ink-soft">
        <span>{label}{axis.unit ? ` (${axis.unit})` : ''}</span>
        {axis.max ? <span className="text-[10px] normal-case text-muted">max {axis.max}</span> : null}
      </div>
      {axis.type === 'color' ? (
        <div className="flex flex-wrap gap-1.5">
          {colors.map((c) => {
            const sel = selected.includes(c.slug);
            return (
              <button key={c.slug} type="button" onClick={() => onToggle(c.slug)}
                      className={cn('inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-[12px] transition',
                        sel ? 'border-ink bg-ink text-white' : 'border-line bg-surface hover:border-ink/30')}>
                <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: c.hex ?? colorHex(c.slug) }} />
                {lng === 'ru' ? c.name_ru : c.name_uz}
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
        <NumberChips values={selected} onChange={onSetValues} unit={axis.unit ?? ''}
                     placeholder={t('platformCatalog.addValue', 'Qiymat — Enter')} />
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
      <input className="min-w-[80px] flex-1 rounded-pill border border-dashed border-line bg-surface px-3 py-1 text-[12px] outline-none focus:border-accent"
             value={draft} inputMode="numeric" onChange={(e) => setDraft(e.target.value)}
             onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); } }}
             onBlur={commit} placeholder={placeholder} />
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-1.5 last:border-0">
      <span className="text-[13px] text-muted">{k}</span>
      <span className="text-[13px] font-medium">{v}</span>
    </div>
  );
}
