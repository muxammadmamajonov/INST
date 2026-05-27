import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import { money } from "../../lib/format";
import type { Category, Page, Product, ProductTypeSchema } from "../../lib/types";
import { Badge, Empty, Field, InitialAvatar, Modal, PageHeader, RowCard, SectionLabel, Spinner } from "../../components/ui";
import Select from "../../components/Select";
import { MoneyInput } from "../../components/inputs";
import { Icon } from "../../components/icons";
import { useT } from "../../lib/i18n";

export default function Products() {
  const t = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["products"], queryFn: () => api.get<Page<Product>>("/tenant/products") });

  return (
    <div>
      <PageHeader kicker={t("app.business")} title={t("nav.products")} back action={<button className="btn-primary" onClick={() => setOpen(true)}>{t("common.new")}</button>} />
      {isLoading ? <Spinner /> : !data?.items.length ? <Empty text={t("common.empty")} /> : (
        <>
          <SectionLabel>{data.items.length} {t("dash.total").toLowerCase()}</SectionLabel>
          <div className="grid gap-2 lg:grid-cols-2">
            {data.items.map((p) => (
              <RowCard
                key={p.id}
                avatar={<InitialAvatar text={p.name} tone="primary" />}
                title={p.name}
                subtitle={
                  <>
                    {money(p.base_price, p.currency)}
                    {Object.entries(p.dynamic_attrs || {}).slice(0, 2).map(([k, v]) => ` · ${k}: ${v}`)}
                  </>
                }
                meta={<Badge value={p.status} />}
              />
            ))}
          </div>
        </>
      )}
      <CreateProduct open={open} onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["products"] })} />
    </div>
  );
}

interface Brand { id: string; name: string }
interface VariantAxis { key: string; label: string; values: string[] }
interface Model { id: string; name: string; variant_attributes?: VariantAxis[] }

function CreateProduct({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState(0);
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [modelId, setModelId] = useState("");
  const [attrs, setAttrs] = useState<Record<string, any>>({});
  const [err, setErr] = useState<string | null>(null);

  const cats = useQuery({ queryKey: ["t-cats"], queryFn: () => api.get<Category[]>("/tenant/catalog/categories"), enabled: open });
  // Brands are filtered by the selected category (catalog hierarchy).
  const brands = useQuery({
    queryKey: ["t-brands", categoryId],
    queryFn: () => api.get<Brand[]>(`/tenant/catalog/brands${categoryId ? `?category_id=${categoryId}` : ""}`),
    enabled: open && !!categoryId,
  });
  const models = useQuery({
    queryKey: ["t-models", brandId, categoryId],
    queryFn: () => api.get<Model[]>(`/tenant/catalog/models?brand_id=${brandId}&category_id=${categoryId}`),
    enabled: open && !!brandId && !!categoryId,
  });
  const schema = useQuery({
    queryKey: ["t-schema", categoryId, modelId],
    queryFn: () => api.get<ProductTypeSchema | null>(`/tenant/catalog/schema?category_id=${categoryId}${modelId ? `&model_id=${modelId}` : ""}`),
    enabled: open && !!categoryId,
  });

  const selectedModel = models.data?.find((m) => m.id === modelId);
  const variantAxes = selectedModel?.variant_attributes ?? [];
  const [variants, setVariants] = useState<Record<string, string>>({});

  const create = useMutation({
    mutationFn: () => api.post("/tenant/products", {
      name, base_price: price, category_id: categoryId || null, brand_id: brandId || null, model_id: modelId || null,
      dynamic_attrs: { ...variants, ...attrs },  // variant selections + schema fields
    }),
    onSuccess: () => { onSaved(); onClose(); reset(); },
    onError: (e) => setErr(e instanceof ApiError ? e.message : "Failed"),
  });

  function reset() { setName(""); setPrice(0); setCategoryId(""); setBrandId(""); setModelId(""); setAttrs({}); setVariants({}); setErr(null); }

  return (
    <Modal open={open} onClose={() => { onClose(); reset(); }} title="New product">
      <div className="space-y-3">
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Base price"><MoneyInput value={price} onChange={setPrice} /></Field>
        <Field label="Category">
          <Select value={categoryId} onChange={(v) => { setCategoryId(v); setBrandId(""); setModelId(""); setAttrs({}); setVariants({}); }}
            options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))} placeholder="Select category" />
        </Field>
        {categoryId && (
          <Field label="Brand">
            <Select value={brandId} onChange={(v) => { setBrandId(v); setModelId(""); setVariants({}); }}
              options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} placeholder="Select brand" searchable />
          </Field>
        )}
        {brandId && (
          <Field label="Model">
            <Select value={modelId} onChange={(v) => { setModelId(v); setVariants({}); }}
              options={(models.data ?? []).map((m) => ({ value: m.id, label: m.name }))} placeholder="Select model" searchable />
          </Field>
        )}

        {variantAxes.length > 0 && (
          <div className="rounded-xl bg-surface-subtle p-3">
            <div className="mb-2 text-xs font-medium text-ink-muted">{selectedModel?.name} variants</div>
            <div className="grid grid-cols-2 gap-2">
              {variantAxes.map((ax) => (
                <Field key={ax.key} label={ax.label}>
                  <Select value={variants[ax.key] ?? ""} onChange={(v) => setVariants({ ...variants, [ax.key]: v })}
                    options={ax.values.map((v) => ({ value: v, label: v }))} placeholder="—" />
                </Field>
              ))}
            </div>
          </div>
        )}

        {schema.data?.fields?.length ? (
          <div className="rounded-xl bg-surface-subtle p-3">
            <div className="mb-2 text-xs font-medium text-ink-muted">{schema.data.name} attributes</div>
            <div className="space-y-2">
              {schema.data.fields.map((f) => (
                <Field key={f.field_key} label={`${f.field_label}${f.required ? " *" : ""}${f.is_identity ? " (unique)" : ""}`}>
                  {f.field_type === "select" ? (
                    <Select value={attrs[f.field_key] ?? ""} onChange={(v) => setAttrs({ ...attrs, [f.field_key]: v })}
                      options={(f.options as any[]).map((o) => ({ value: String(o), label: String(o) }))} placeholder="—" />
                  ) : (
                    <input
                      className="input"
                      type={f.field_type === "number" ? "number" : f.field_type === "date" ? "date" : "text"}
                      value={attrs[f.field_key] ?? ""}
                      onChange={(e) => setAttrs({ ...attrs, [f.field_key]: e.target.value })}
                    />
                  )}
                </Field>
              ))}
            </div>
          </div>
        ) : null}

        <button className="btn-primary w-full" disabled={!name || create.isPending} onClick={() => { setErr(null); create.mutate(); }}>
          {create.isPending ? "Saving…" : "Create product"}
        </button>
      </div>
    </Modal>
  );
}
