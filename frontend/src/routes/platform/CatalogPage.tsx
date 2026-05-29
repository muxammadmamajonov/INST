import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { cn } from '@/lib/cn';
import {
  useCatalogCategories, useCatalogBrands, useCatalogModels,
} from '@/lib/queries';
import {
  useCreateCategory, useCreateBrand, useCreateCatalogModel,
  useDeleteCatalogCategory, useDeleteCatalogBrand, useDeleteCatalogModel,
} from '@/lib/mutations';

type Pane = 'category' | 'brand' | 'model';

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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* CATEGORIES */}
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
          }))}
          deleteHook={useDeleteCatalogCategory}
        />

        {/* BRANDS */}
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
            }))}
            deleteHook={useDeleteCatalogBrand}
          />
        ) : <DimPane label={t('platformCatalog.selectCategory')} />}

        {/* MODELS */}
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
            }))}
            deleteHook={useDeleteCatalogModel}
          />
        ) : <DimPane label={t('platformCatalog.selectBrand')} />}
      </div>

      <CreateCategoryModal open={modalFor === 'category'} onClose={() => setModalFor(null)} />
      <CreateBrandModal open={modalFor === 'brand'} onClose={() => setModalFor(null)} categoryId={catId} />
      <CreateModelModal open={modalFor === 'model'} onClose={() => setModalFor(null)} brandId={brandId} />
    </>
  );
}

interface PaneItem { id: string; primary: string; secondary: string; selected?: boolean; onSelect?: () => void }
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

function CreateCategoryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const m = useCreateCategory();
  const [slug, setSlug] = useState('');
  const [uz, setUz] = useState('');
  const [ru, setRu] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (!open) { setSlug(''); setUz(''); setRu(''); setErr(null); } }, [open]);

  const submit = async () => {
    setErr(null);
    try {
      await m.mutateAsync({ slug: slug.trim(), name_uz: uz.trim(), name_ru: ru.trim() });
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('platformCatalog.newCategory')}
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={m.isPending}>{t('common.save')}</Button>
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

function CreateBrandModal({ open, onClose, categoryId }: { open: boolean; onClose: () => void; categoryId: string | null }) {
  const { t } = useTranslation();
  const m = useCreateBrand();
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!open) { setSlug(''); setName(''); setErr(null); } }, [open]);

  const submit = async () => {
    if (!categoryId) return;
    setErr(null);
    try { await m.mutateAsync({ category_id: categoryId, slug: slug.trim(), name: name.trim() }); onClose(); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('platformCatalog.newBrand')}
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={m.isPending}>{t('common.save')}</Button>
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

function CreateModelModal({ open, onClose, brandId }: { open: boolean; onClose: () => void; brandId: string | null }) {
  const { t } = useTranslation();
  const m = useCreateCatalogModel();
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [year, setYear] = useState<number | ''>('');
  const [price, setPrice] = useState<number | ''>('');
  const [tplJson, setTplJson] = useState('{"color":["Black","White"],"storage":["128GB","256GB"]}');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!open) { setSlug(''); setName(''); setYear(''); setPrice(''); setErr(null); } }, [open]);

  const submit = async () => {
    if (!brandId) return;
    setErr(null);
    let tpl: Record<string, string[]> = {};
    try { tpl = JSON.parse(tplJson || '{}'); }
    catch { setErr(t('platformCatalog.badJson')); return; }
    try {
      await m.mutateAsync({
        brand_id: brandId, slug: slug.trim(), name: name.trim(),
        release_year: year === '' ? null : Number(year),
        suggested_price: price === '' ? null : Number(price),
        attributes_template: tpl,
      });
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('platformCatalog.newModel')} size="lg"
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={m.isPending}>{t('common.save')}</Button>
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
          <Field label={t('platformCatalog.attributesTemplate')} hint='JSON: {"color":["Black"],"storage":["128GB"]}'>
            <textarea className={inputCls + ' min-h-[110px] resize-y py-2 font-mono text-xs'}
                      value={tplJson} onChange={(e) => setTplJson(e.target.value)} />
          </Field>
        </div>
        {err && <div className="md:col-span-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}
