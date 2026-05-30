import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Plus, Trash2, X } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { ImageUploadField } from '@/components/ui/ImageUploadField';
import { cn } from '@/lib/cn';
import { useCreateCategory, useUpdateCategory } from '@/lib/mutations';
import { useOnboardingOptions } from '@/lib/queries';
import {
  ATTR_PRESETS, CATEGORY_EMOJIS, COLOR_POOL, FIELD_TYPES, ID_PRESETS, slugify,
  type AttrField, type FieldType, type IdField,
} from '@/lib/catalogSchema';

export interface CategoryFull {
  id: string;
  slug: string;
  name_uz: string;
  name_ru: string;
  icon_emoji: string | null;
  icon_url: string | null;
  attribute_schema: AttrField[];
  identifier_schema: IdField[];
  business_types?: string[];
}

/** The category builder = "design the schema": name, icon, the variant/attribute
 *  fields, and the per-unit identifiers. All buttons, no JSON. */
export function CategorySchemaModal({ open, onClose, editing }: {
  open: boolean; onClose: () => void; editing?: CategoryFull | null;
}) {
  const { t, i18n } = useTranslation();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const busy = create.isPending || update.isPending;

  const [nameUz, setNameUz] = useState('');
  const [nameRu, setNameRu] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [emoji, setEmoji] = useState<string>('');
  const [iconUrl, setIconUrl] = useState('');
  const [fields, setFields] = useState<AttrField[]>([]);
  const [ids, setIds] = useState<IdField[]>([]);
  const [bizTypes, setBizTypes] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const options = useOnboardingOptions();

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (editing) {
      setNameUz(editing.name_uz); setNameRu(editing.name_ru); setSlug(editing.slug);
      setSlugTouched(true);
      setEmoji(editing.icon_emoji ?? ''); setIconUrl(editing.icon_url ?? '');
      setFields(editing.attribute_schema ?? []);
      setIds(editing.identifier_schema ?? []);
      setBizTypes(editing.business_types ?? []);
    } else {
      setNameUz(''); setNameRu(''); setSlug(''); setSlugTouched(false);
      setEmoji(''); setIconUrl(''); setFields([]); setIds([]); setBizTypes([]);
    }
  }, [open, editing]);

  const toggleBizType = (slugKey: string) =>
    setBizTypes((arr) => arr.includes(slugKey) ? arr.filter((x) => x !== slugKey) : [...arr, slugKey]);

  // Auto-slug from the Uzbek name until the user edits the slug manually.
  useEffect(() => { if (!slugTouched) setSlug(slugify(nameUz)); }, [nameUz, slugTouched]);

  const setField = (i: number, patch: Partial<AttrField>) =>
    setFields((f) => f.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  const removeField = (i: number) => setFields((f) => f.filter((_, idx) => idx !== i));
  const addPreset = (key: keyof typeof ATTR_PRESETS) => setFields((f) => [...f, { ...ATTR_PRESETS[key] }]);
  const addCustomField = () => setFields((f) => [...f, {
    key: '', label_uz: '', label_ru: '', type: 'text', variant: false, required: false,
  }]);

  const setId = (i: number, patch: Partial<IdField>) =>
    setIds((s) => s.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  const removeId = (i: number) => setIds((s) => s.filter((_, idx) => idx !== i));
  const addIdPreset = (key: keyof typeof ID_PRESETS) =>
    setIds((s) => [...s, ...ID_PRESETS[key].map((x) => ({ ...x }))]);
  const addCustomId = () => setIds((s) => [...s, {
    key: '', label_uz: '', label_ru: '', type: 'text', required: false, max_len: 32,
  }]);

  const submit = async () => {
    setErr(null);
    // Derive stable keys from labels; ensure uniqueness.
    const usedKeys = new Set<string>();
    const keyFor = (raw: string, fallback: string) => {
      let k = slugify(raw).replace(/-/g, '_') || fallback;
      let n = 1; const base = k;
      while (usedKeys.has(k)) { k = `${base}_${n++}`; }
      usedKeys.add(k);
      return k;
    };
    const attribute_schema = fields
      .filter((f) => f.label_uz.trim())
      .map((f) => ({ ...f, key: f.key || keyFor(f.label_uz, 'field') }));
    const usedIds = new Set<string>();
    const idKeyFor = (raw: string, fallback: string) => {
      let k = slugify(raw).replace(/-/g, '_') || fallback;
      let n = 1; const base = k;
      while (usedIds.has(k)) { k = `${base}_${n++}`; }
      usedIds.add(k);
      return k;
    };
    const identifier_schema = ids
      .filter((s) => s.label_uz.trim())
      .map((s) => ({ ...s, key: s.key || idKeyFor(s.label_uz, 'id') }));

    const body = {
      slug: slug.trim(), name_uz: nameUz.trim(), name_ru: nameRu.trim(),
      icon_emoji: emoji || null, icon_url: iconUrl.trim() || null,
      attribute_schema, identifier_schema, business_types: bizTypes,
    };
    try {
      if (editing) await update.mutateAsync({ id: editing.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="lg"
           title={editing ? t('platformCatalog.editCategory', 'Kategoriyani tahrirlash') : t('platformCatalog.newCategory')}
           subtitle={t('platformCatalog.schemaSub', 'Bu kategoriyaning maydonlari va variantlarini belgilang')}
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={busy || !nameUz.trim() || !nameRu.trim() || !slug.trim()}>{t('common.save')}</Button>
             </>
           }>
      <div className="grid gap-5">
        {/* ── Identity + icon ─────────────────────────────────────────── */}
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t('platformCatalog.nameUz')} required>
            <input className={inputCls} value={nameUz} onChange={(e) => setNameUz(e.target.value)} placeholder="Telefon" />
          </Field>
          <Field label={t('platformCatalog.nameRu')} required>
            <input className={inputCls} value={nameRu} onChange={(e) => setNameRu(e.target.value)} placeholder="Телефон" />
          </Field>
          <Field label={t('platformCatalog.iconImage', 'Rasm (emoji o‘rniga, ixtiyoriy)')}>
            <ImageUploadField value={iconUrl} onChange={setIconUrl} placeholder="https://…" />
          </Field>
        </div>

        <div>
          <div className="mb-1.5 text-[12px] uppercase tracking-wider text-muted">{t('platformCatalog.icon', 'Belgi (emoji)')}</div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_EMOJIS.map((em) => (
              <button key={em} type="button" onClick={() => setEmoji(emoji === em ? '' : em)}
                      className={cn('grid h-9 w-9 place-items-center rounded-lg border text-lg',
                        emoji === em ? 'border-ink bg-ink/5' : 'border-line hover:bg-ink/5')}>
                {em}
              </button>
            ))}
          </div>
        </div>

        {/* ── Business types (segment tags) ───────────────────────────── */}
        <div>
          <div className="mb-1.5 text-[12px] uppercase tracking-wider text-muted">
            {t('platformCatalog.bizTypes', 'Biznes turlari')}
          </div>
          <p className="mb-2 text-[12px] text-muted">
            {t('platformCatalog.bizTypesHint', 'Bu toifa qaysi biznes turlariga ko‘rinadi. Bo‘sh = barchaga.')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(options.data?.business_types ?? []).map((bt) => (
              <button key={bt.slug} type="button" onClick={() => toggleBizType(bt.slug)}
                      className={cn('inline-flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-[12px] transition',
                        bizTypes.includes(bt.slug) ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:border-ink/30')}>
                <span>{bt.emoji ?? '📦'}</span>{lng === 'ru' ? bt.name_ru : bt.name_uz}
              </button>
            ))}
          </div>
        </div>

        {/* ── Fields / variants ───────────────────────────────────────── */}
        <div className="rounded-card border border-line p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="text-sm font-semibold">{t('platformCatalog.fields', 'Maydonlar va variantlar')}</div>
          </div>
          <p className="mb-3 text-[12px] text-muted">{t('platformCatalog.fieldsHint', 'Variant — model menyusida qiymat tanlanadigan o‘q (rang, xotira). Qiymatlarni model ichida belgilaysiz.')}</p>

          <div className="space-y-2.5">
            {fields.map((f, i) => (
              <AttrEditor key={i} field={f} lng={lng} onChange={(p) => setField(i, p)} onRemove={() => removeField(i)} t={t} />
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(['color', 'storage', 'ram', 'size'] as const).map((p) => (
              <button key={p} type="button" onClick={() => addPreset(p)}
                      className="inline-flex items-center gap-1 rounded-pill border border-dashed border-line px-3 py-1.5 text-[12px] text-ink-soft hover:border-accent hover:text-accent">
                <Plus size={12} /> {lng === 'ru' ? ATTR_PRESETS[p].label_ru : ATTR_PRESETS[p].label_uz}
              </button>
            ))}
            <button type="button" onClick={addCustomField}
                    className="inline-flex items-center gap-1 rounded-pill border border-dashed border-line px-3 py-1.5 text-[12px] text-ink-soft hover:border-accent hover:text-accent">
              <Plus size={12} /> {t('platformCatalog.customField', 'Boshqa maydon')}
            </button>
          </div>
        </div>

        {/* ── Identifiers ─────────────────────────────────────────────── */}
        <div className="rounded-card border border-line p-3">
          <div className="text-sm font-semibold">{t('platformCatalog.identifiers', 'Noyob identifikatorlar')}</div>
          <p className="mb-3 mt-0.5 text-[12px] text-muted">{t('platformCatalog.identifiersHint', 'Sotuvchi sotuv paytida to‘ldiradi — masalan IMEI, VIN. Har bir dona uchun noyob.')}</p>

          <div className="space-y-2.5">
            {ids.map((s, i) => (
              <IdEditor key={i} field={s} onChange={(p) => setId(i, p)} onRemove={() => removeId(i)} t={t} />
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(['imei', 'vin', 'serial'] as const).map((p) => (
              <button key={p} type="button" onClick={() => addIdPreset(p)}
                      className="inline-flex items-center gap-1 rounded-pill border border-dashed border-line px-3 py-1.5 text-[12px] text-ink-soft hover:border-accent hover:text-accent">
                <Plus size={12} /> {p.toUpperCase()}
              </button>
            ))}
            <button type="button" onClick={addCustomId}
                    className="inline-flex items-center gap-1 rounded-pill border border-dashed border-line px-3 py-1.5 text-[12px] text-ink-soft hover:border-accent hover:text-accent">
              <Plus size={12} /> {t('platformCatalog.customField', 'Boshqa maydon')}
            </button>
          </div>
        </div>

        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}

type TFn = TFunction;

function AttrEditor({ field, lng, onChange, onRemove, t }: {
  field: AttrField; lng: 'uz' | 'ru'; onChange: (p: Partial<AttrField>) => void; onRemove: () => void; t: TFn;
}) {
  const isNum = field.type === 'number' || field.type === 'decimal';
  return (
    <div className="rounded-xl border border-line bg-cream p-2.5">
      <div className="flex items-center gap-2">
        <input className={cn(inputCls, 'h-9')} value={field.label_uz}
               onChange={(e) => onChange({ label_uz: e.target.value })} placeholder={t('platformCatalog.fieldNameUz', 'Maydon (UZ)')} />
        <input className={cn(inputCls, 'h-9')} value={field.label_ru}
               onChange={(e) => onChange({ label_ru: e.target.value })} placeholder={t('platformCatalog.fieldNameRu', 'Maydon (RU)')} />
        <button type="button" onClick={onRemove} title={t('common.delete', 'O‘chirish')}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)]">
          <Trash2 size={14} />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select
          className="w-36"
          value={field.type}
          onChange={(v) => onChange({ type: v as FieldType })}
          options={FIELD_TYPES.map((ty) => ({ value: ty, label: t(`platformCatalog.type_${ty}`, ty) }))}
        />
        <label className="inline-flex items-center gap-1.5 text-[12px] font-medium">
          <input type="checkbox" checked={field.variant} onChange={(e) => onChange({ variant: e.target.checked })} />
          {t('platformCatalog.variant', 'Variant')}
        </label>
        <label className="inline-flex items-center gap-1.5 text-[12px] font-medium">
          <input type="checkbox" checked={field.required} onChange={(e) => onChange({ required: e.target.checked })} />
          {t('platformCatalog.required', 'Majburiy')}
        </label>
        {isNum && (
          <>
            <input className={cn(inputCls, 'h-9 w-24')} value={field.unit ?? ''}
                   onChange={(e) => onChange({ unit: e.target.value })} placeholder={t('platformCatalog.unit', 'Birlik')} />
            <input className={cn(inputCls, 'h-9 w-28')} inputMode="numeric" value={field.max_len ?? ''}
                   onChange={(e) => onChange({ max_len: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })}
                   placeholder={t('platformCatalog.maxLen', 'Maks. uzunlik')} />
          </>
        )}
        {field.type === 'text' && (
          <input className={cn(inputCls, 'h-9 w-28')} inputMode="numeric" value={field.max_len ?? ''}
                 onChange={(e) => onChange({ max_len: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })}
                 placeholder={t('platformCatalog.maxLen', 'Maks. uzunlik')} />
        )}
      </div>
      {field.type === 'color' && (
        <div className="mt-2 flex items-center gap-1.5">
          <span className="text-[11px] text-muted">{t('platformCatalog.colorPoolNote', 'Global rang palitrasidan:')}</span>
          <div className="flex flex-wrap gap-1">
            {COLOR_POOL.slice(0, 10).map((c) => (
              <span key={c.key} className="h-4 w-4 rounded-full border border-line" style={{ background: c.hex }} title={c[lng]} />
            ))}
            <span className="text-[11px] text-muted">+{COLOR_POOL.length - 10}</span>
          </div>
        </div>
      )}
      {field.type === 'enum' && (
        <EnumValues field={field} lng={lng} onChange={onChange} t={t} />
      )}
    </div>
  );
}

function EnumValues({ field, onChange, t }: {
  field: AttrField; lng: 'uz' | 'ru'; onChange: (p: Partial<AttrField>) => void; t: TFn;
}) {
  const [draft, setDraft] = useState('');
  const vals = field.values ?? [];
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    if (!vals.some((x) => x.value === slugify(v))) {
      onChange({ values: [...vals, { value: slugify(v) || v, label_uz: v, label_ru: v }] });
    }
    setDraft('');
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {vals.map((v) => (
        <span key={v.value} className="inline-flex items-center gap-1 rounded-pill border border-line bg-surface px-2.5 py-1 text-[12px]">
          {v.label_uz}
          <button type="button" onClick={() => onChange({ values: vals.filter((x) => x.value !== v.value) })} className="text-muted hover:text-danger"><X size={11} /></button>
        </span>
      ))}
      <input className="min-w-[100px] flex-1 bg-transparent px-1 py-1 text-[13px] outline-none" value={draft}
             onChange={(e) => setDraft(e.target.value)}
             onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }}
             onBlur={add} placeholder={t('platformCatalog.addValue', 'Qiymat — Enter')} />
    </div>
  );
}

function IdEditor({ field, onChange, onRemove, t }: {
  field: IdField; onChange: (p: Partial<IdField>) => void; onRemove: () => void; t: TFn;
}) {
  return (
    <div className="rounded-xl border border-line bg-cream p-2.5">
      <div className="flex items-center gap-2">
        <input className={cn(inputCls, 'h-9')} value={field.label_uz}
               onChange={(e) => onChange({ label_uz: e.target.value, label_ru: e.target.value })} placeholder="IMEI 1" />
        <Select
          className="w-28 shrink-0"
          value={field.type}
          onChange={(v) => onChange({ type: v as 'text' | 'number' })}
          options={[
            { value: 'text', label: t('platformCatalog.type_text', 'Matn') },
            { value: 'number', label: t('platformCatalog.type_number', 'Raqam') },
          ]}
        />
        <label className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium">
          <input type="checkbox" checked={field.required} onChange={(e) => onChange({ required: e.target.checked })} />
          {t('platformCatalog.required', 'Majburiy')}
        </label>
        <button type="button" onClick={onRemove} title={t('common.delete', 'O‘chirish')}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line text-danger hover:bg-[color:var(--c-danger-soft)]">
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}
