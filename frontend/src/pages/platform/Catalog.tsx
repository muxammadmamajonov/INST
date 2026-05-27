import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { Category } from "../../lib/types";
import { Empty, Field, Modal, PageHeader, Spinner, Toggle } from "../../components/ui";
import Select from "../../components/Select";
import { Icon } from "../../components/icons";
import { localizedName, useI18n, useT } from "../../lib/i18n";

interface Brand { id: string; name: string; name_ru?: string | null }
interface VariantAxis { key: string; label: string; values: string[] }
interface Model { id: string; name: string; name_ru?: string | null; variant_attributes: VariantAxis[] }
interface CategoryFull extends Category { name_ru?: string | null }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function Catalog() {
  const qc = useQueryClient();
  const t = useT();
  const lang = useI18n((s) => s.lang);

  // Drill-down: null = categories; category set = brands; brand set = models.
  const [cat, setCat] = useState<CategoryFull | null>(null);
  const [brand, setBrand] = useState<Brand | null>(null);
  const [newCat, setNewCat] = useState(false);
  const [viewModel, setViewModel] = useState<Model | null>(null);
  const [editModel, setEditModel] = useState<Model | null>(null);

  const cats = useQuery({ queryKey: ["cats"], queryFn: () => api.get<CategoryFull[]>("/platform/catalog/categories") });
  const brands = useQuery({ queryKey: ["brands", cat?.id], queryFn: () => api.get<Brand[]>(`/platform/catalog/brands?category_id=${cat!.id}`), enabled: !!cat && !brand });
  const models = useQuery({ queryKey: ["models", brand?.id, cat?.id], queryFn: () => api.get<Model[]>(`/platform/catalog/models?brand_id=${brand!.id}&category_id=${cat!.id}`), enabled: !!brand && !!cat });

  const addBrand = useMutation({
    mutationFn: (name: string) => api.post("/platform/catalog/brands", { name, category_ids: [cat!.id] }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["brands", cat?.id] }),
  });
  const addModel = useMutation({
    mutationFn: (name: string) => api.post("/platform/catalog/models", { brand_id: brand!.id, name, default_category_id: cat!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["models", brand?.id, cat?.id] }),
  });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        kicker={t("app.superadmin")}
        title={t("nav.catalog")}
        subtitle={cat ? localizedName(lang, cat.name, cat.name_ru) : undefined}
        action={!cat ? <button className="btn-primary" onClick={() => setNewCat(true)}><Icon.plus className="h-4 w-4" /> {t("common.new")}</button> : undefined}
      />

      {/* Breadcrumb */}
      <div className="mb-4 flex items-center gap-1.5 text-sm">
        <button className={`rounded-lg px-2 py-1 ${!cat ? "font-semibold text-ink" : "text-accent"}`} onClick={() => { setCat(null); setBrand(null); }}>{t("catalog.categories")}</button>
        {cat && <><span className="text-ink-muted">/</span>
          <button className={`rounded-lg px-2 py-1 ${cat && !brand ? "font-semibold text-ink" : "text-accent"}`} onClick={() => setBrand(null)}>{localizedName(lang, cat.name, cat.name_ru)}</button></>}
        {brand && <><span className="text-ink-muted">/</span><span className="px-2 py-1 font-semibold">{localizedName(lang, brand.name, brand.name_ru)}</span></>}
      </div>

      {/* Level 1: categories */}
      {!cat && (cats.isLoading ? <Spinner /> : !cats.data?.length ? <Empty text={t("catalog.no_brands")} /> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {cats.data.map((c) => (
            <button key={c.id} onClick={() => setCat(c)} className="card flex items-center gap-3 p-4 text-left transition hover:shadow-lg">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent"><Icon.catalog className="h-5 w-5" /></span>
              <div className="flex-1"><div className="font-medium">{localizedName(lang, c.name, c.name_ru)}</div><div className="text-xs text-ink-muted">{t("catalog.brands")} & {t("catalog.models")} →</div></div>
            </button>
          ))}
        </div>
      ))}

      {/* Level 2: brands */}
      {cat && !brand && (
        <div className="space-y-3">
          {brands.isLoading ? <Spinner /> : !brands.data?.length ? <Empty text={t("catalog.no_brands")} /> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {brands.data.map((b) => (
                <button key={b.id} onClick={() => setBrand(b)} className="card flex items-center gap-3 p-4 text-left transition hover:shadow-lg">
                  <span className="text-lg">🏷</span>
                  <div className="flex-1"><div className="font-medium">{localizedName(lang, b.name, b.name_ru)}</div><div className="text-xs text-ink-muted">{t("catalog.models")} →</div></div>
                </button>
              ))}
            </div>
          )}
          <AddRow placeholder={t("common.add") + ": " + t("catalog.brands").toLowerCase()} onAdd={(n) => addBrand.mutate(n)} pending={addBrand.isPending} />
        </div>
      )}

      {/* Level 3: models — click = VIEW, ⚙ = EDIT */}
      {brand && (
        <div className="space-y-3">
          {models.isLoading ? <Spinner /> : !models.data?.length ? <Empty text={t("catalog.no_models")} /> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {models.data.map((m) => (
                <div key={m.id} className="card flex items-center justify-between p-4 transition hover:shadow-lg">
                  <button onClick={() => setViewModel(m)} className="flex-1 text-left">
                    <div className="font-medium">{localizedName(lang, m.name, m.name_ru)}</div>
                    <div className="text-xs text-ink-muted">
                      {m.variant_attributes?.length ? m.variant_attributes.map((v) => `${v.label} (${v.values.length})`).join(" · ") : t("common.none")}
                    </div>
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setEditModel(m); }}
                    title={t("common.settings")}
                    className="ml-2 rounded-lg p-2 text-ink-muted transition hover:bg-surface-subtle hover:text-ink"
                  >
                    <Icon.settings className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <AddRow placeholder={t("common.add") + ": " + t("catalog.models").toLowerCase()} onAdd={(n) => addModel.mutate(n)} pending={addModel.isPending} />
        </div>
      )}

      {newCat && <NewCategoryModal onClose={() => setNewCat(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["cats"] })} />}
      {viewModel && <ModelView model={viewModel} lang={lang} onClose={() => setViewModel(null)} onEdit={() => { const m = viewModel; setViewModel(null); setEditModel(m); }} />}
      {editModel && <ModelEditor model={editModel} onClose={() => setEditModel(null)} onSaved={() => qc.invalidateQueries({ queryKey: ["models", brand?.id, cat?.id] })} />}
    </div>
  );
}

// ---- VIEW modal: read-only ----
function ModelView({ model, lang, onClose, onEdit }: { model: Model; lang: "uz" | "ru"; onClose: () => void; onEdit: () => void }) {
  const t = useT();
  return (
    <Modal open onClose={onClose} title={t("catalog.model_details")}>
      <div className="space-y-4">
        <div>
          <div className="text-xs uppercase tracking-wide text-ink-muted">{t("installment.product_label")}</div>
          <div className="text-lg font-medium">{localizedName(lang, model.name, model.name_ru)}</div>
        </div>

        <div>
          <div className="text-xs uppercase tracking-wide text-ink-muted mb-1">{t("catalog.variant_attributes")}</div>
          {model.variant_attributes?.length ? (
            <div className="space-y-2">
              {model.variant_attributes.map((a, i) => (
                <div key={i} className="rounded-xl bg-surface-subtle p-3">
                  <div className="text-sm font-medium">{a.label}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {a.values.length ? a.values.map((v) => (
                      <span key={v} className="rounded-full bg-surface px-2.5 py-1 text-xs ring-1 ring-black/5">{v}</span>
                    )) : <span className="text-xs text-ink-muted">{t("common.empty")}</span>}
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="text-sm text-ink-muted">{t("common.none")}</div>}
        </div>

        <div className="text-xs text-ink-muted">{t("catalog.click_settings")}</div>

        <div className="flex gap-2">
          <button className="btn-secondary flex-1" onClick={onClose}>{t("common.close")}</button>
          <button className="btn-primary flex-1" onClick={onEdit}><Icon.settings className="h-4 w-4" /> {t("common.edit")}</button>
        </div>
      </div>
    </Modal>
  );
}

// ---- Model editor: rename, manage variant axes (color/storage/region…), delete ----
function ModelEditor({ model, onClose, onSaved }: { model: Model; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [name, setName] = useState(model.name);
  const [nameRu, setNameRu] = useState(model.name_ru ?? "");
  const [axes, setAxes] = useState<VariantAxis[]>(model.variant_attributes ?? []);

  const save = useMutation({
    mutationFn: () => api.patch(`/platform/catalog/models/${model.id}`, {
      name,
      name_ru: nameRu.trim() || null,
      variant_attributes: axes
        .filter((a) => a.label.trim())
        .map((a) => ({ key: slug(a.label) || a.key, label: a.label.trim(), values: a.values.filter((v) => v.trim()) })),
    }),
    onSuccess: () => { onSaved(); onClose(); },
  });
  const del = useMutation({ mutationFn: () => api.del(`/platform/catalog/models/${model.id}`), onSuccess: () => { onSaved(); onClose(); } });

  const setAxis = (i: number, patch: Partial<VariantAxis>) => setAxes((a) => a.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  const addAxis = (preset?: string) => setAxes((a) => [...a, { key: preset ?? "", label: preset ? preset[0].toUpperCase() + preset.slice(1) : "", values: [] }]);

  return (
    <Modal open onClose={onClose} title={t("common.edit") + " — " + model.name}>
      <div className="space-y-4">
        <Field label={t("installment.product_label") + " (UZ)"}><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t("installment.product_label") + " (RU)"}><input className="input" value={nameRu} onChange={(e) => setNameRu(e.target.value)} placeholder={t("common.optional")} /></Field>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-sm font-medium">{t("catalog.variant_attributes")}</span>
            <div className="flex gap-1.5">
              {["color", "storage", "region"].filter((p) => !axes.some((a) => a.key === p)).map((p) => (
                <button key={p} className="rounded-full bg-surface-subtle px-2.5 py-1 text-xs text-ink-soft ring-1 ring-black/5" onClick={() => addAxis(p)}>+ {p}</button>
              ))}
              <button className="rounded-full bg-surface-subtle px-2.5 py-1 text-xs text-ink-soft ring-1 ring-black/5" onClick={() => addAxis()}>+ {t("common.new")}</button>
            </div>
          </div>
          <div className="space-y-3">
            {axes.map((a, i) => (
              <div key={i} className="rounded-xl bg-surface-subtle p-3">
                <div className="flex items-center gap-2">
                  <input className="input" placeholder={t("catalog.variant_attributes")} value={a.label} onChange={(e) => setAxis(i, { label: e.target.value })} />
                  <button className="px-2 text-ink-muted hover:text-red-600" onClick={() => setAxes((x) => x.filter((_, idx) => idx !== i))}>✕</button>
                </div>
                <ValuesEditor values={a.values} onChange={(values) => setAxis(i, { values })} />
              </div>
            ))}
            {!axes.length && <div className="text-sm text-ink-muted">{t("common.empty")}</div>}
          </div>
        </div>

        <button className="btn-primary w-full" disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t("common.loading") : t("common.save")}
        </button>
        <button className="btn-danger w-full" onClick={() => { if (confirm(t("common.delete") + "?")) del.mutate(); }}>{t("common.delete")}</button>
      </div>
    </Modal>
  );
}

function ValuesEditor({ values, onChange }: { values: string[]; onChange: (v: string[]) => void }) {
  const t = useT();
  const [val, setVal] = useState("");
  const add = () => { const v = val.trim(); if (v && !values.includes(v)) { onChange([...values, v]); setVal(""); } };
  return (
    <div className="mt-2">
      <div className="mb-2 flex flex-wrap gap-1.5">
        {values.map((v) => (
          <span key={v} className="flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs ring-1 ring-black/5">
            {v}<button className="text-ink-muted hover:text-red-600" onClick={() => onChange(values.filter((x) => x !== v))}>×</button>
          </span>
        ))}
        {!values.length && <span className="text-xs text-ink-muted">{t("common.empty")}</span>}
      </div>
      <div className="flex gap-2">
        <input className="input py-1.5 text-sm" placeholder={t("common.add")} value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button className="btn-ghost px-3 py-1.5 text-sm" onClick={add}>{t("common.add")}</button>
      </div>
    </div>
  );
}

function AddRow({ placeholder, onAdd, pending }: { placeholder: string; onAdd: (n: string) => void; pending?: boolean }) {
  const t = useT();
  const [name, setName] = useState("");
  const go = () => { if (name.trim()) { onAdd(name.trim()); setName(""); } };
  return (
    <div className="flex gap-2">
      <input className="input" placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
      <button className="btn-primary px-4" disabled={!name.trim() || pending} onClick={go}>{t("common.add")}</button>
    </div>
  );
}

// ---- Detailed category creation: name + dynamic field definitions ----
type FieldDef = { label: string; type: string; required: boolean; unique: boolean; options: string };
const FIELD_TYPES = ["text", "number", "date", "select", "boolean", "file"];

function NewCategoryModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [nameRu, setNameRu] = useState("");
  const [fields, setFields] = useState<FieldDef[]>([{ label: "", type: "text", required: true, unique: false, options: "" }]);

  const create = useMutation({
    mutationFn: async () => {
      const valid = fields.filter((f) => f.label.trim());
      let schemaId: string | undefined;
      if (valid.length) {
        const schema = await api.post<{ id: string }>("/platform/catalog/schemas", {
          name: `${name} attributes`,
          code: `${slug(name)}-${Math.random().toString(36).slice(2, 6)}`,
          fields: valid.map((f, i) => ({
            field_key: slug(f.label) || `f${i}`,
            field_label: f.label.trim(),
            field_type: f.type,
            required: f.required,
            is_identity: f.unique,
            uniqueness_scope: f.unique ? "tenant" : "none",
            options: f.type === "select" ? f.options.split(",").map((o) => o.trim()).filter(Boolean) : [],
            display_order: i,
          })),
        });
        schemaId = schema.id;
      }
      return api.post("/platform/catalog/categories", { name, name_ru: nameRu.trim() || null, schema_id: schemaId ?? null });
    },
    onSuccess: () => { onSaved(); onClose(); },
  });

  const setF = (i: number, patch: Partial<FieldDef>) => setFields((fs) => fs.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));
  const addField = () => setFields((fs) => [...fs, { label: "", type: "text", required: false, unique: false, options: "" }]);
  const removeField = (i: number) => setFields((fs) => fs.filter((_, idx) => idx !== i));

  return (
    <Modal open onClose={onClose} title={t("common.new") + " " + t("catalog.categories").toLowerCase()}>
      <div className="space-y-4">
        <Field label={t("catalog.categories") + " (UZ)"}><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t("catalog.categories") + " (RU)"}><input className="input" value={nameRu} onChange={(e) => setNameRu(e.target.value)} placeholder={t("common.optional")} /></Field>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium">{t("installment.product")}</span>
            <button className="text-xs font-medium text-accent" onClick={addField}>+ {t("common.add")}</button>
          </div>
          <div className="space-y-3">
            {fields.map((f, i) => (
              <div key={i} className="space-y-2 rounded-xl bg-surface-subtle p-3">
                <div className="flex gap-2">
                  <input className="input flex-1" placeholder={t("installment.product_label")} value={f.label} onChange={(e) => setF(i, { label: e.target.value })} />
                  <div className="w-32"><Select value={f.type} onChange={(v) => setF(i, { type: v })} options={FIELD_TYPES.map((tt) => ({ value: tt, label: tt }))} /></div>
                  {fields.length > 1 && <button className="px-1 text-ink-muted hover:text-red-600" onClick={() => removeField(i)}><Icon.close className="h-4 w-4" /></button>}
                </div>
                {f.type === "select" && (
                  <input className="input" placeholder={t("common.add")} value={f.options} onChange={(e) => setF(i, { options: e.target.value })} />
                )}
                <Toggle label={t("common.required")} checked={f.required} onChange={(v) => setF(i, { required: v })} />
                <Toggle label="IMEI / VIN / serial" hint={t("common.optional")} checked={f.unique} onChange={(v) => setF(i, { unique: v })} />
              </div>
            ))}
          </div>
        </div>

        <button className="btn-primary w-full" disabled={!name.trim() || create.isPending} onClick={() => create.mutate()}>
          {create.isPending ? t("common.loading") : t("common.create")}
        </button>
      </div>
    </Modal>
  );
}
