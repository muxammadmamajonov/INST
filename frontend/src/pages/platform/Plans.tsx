import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import { useT } from "../../lib/i18n";
import type { Plan } from "../../lib/types";
import { Badge, Empty, Field, Modal, PageHeader, Spinner, Toggle } from "../../components/ui";
import { MoneyInput, NumberInput } from "../../components/inputs";

const EMPTY: Partial<Plan> = {
  name: "", description: "", price: 0, billing_period_days: 30, demo_available: false,
  demo_days: 1, client_limit: null, product_limit: null, active_installment_limit: null,
  broadcast_enabled: false, platform_ads_enabled: false, is_active: true,
};

export default function Plans() {
  const t = useT();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<Plan> | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["plans"],
    queryFn: () => api.get<Plan[]>("/platform/plans?include_inactive=true"),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["plans"] });

  if (isLoading) return <Spinner />;

  return (
    <div>
      <PageHeader kicker={t("app.superadmin")} title={t("plans.title")} back action={<button className="btn-primary" onClick={() => setEditing({ ...EMPTY })}>{t("common.new")}</button>} />
      {!data?.length ? (
        <Empty text={t("common.empty")} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {data.map((p) => (
            <button key={p.id} onClick={() => setEditing(p)} className="card p-5 text-left transition hover:shadow-lg">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold">{p.name}</div>
                  <div className="text-sm text-ink-muted">{money(p.price, p.currency)} / {p.billing_period_days}d</div>
                </div>
                <Badge value={p.is_active ? "active" : "closed"} />
              </div>
              {p.description && <p className="mt-2 text-sm text-ink-soft">{p.description}</p>}
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-ink-muted">
                <span>{t("nav.clients")}: {p.client_limit ?? "∞"}</span>
                <span>· {t("nav.products")}: {p.product_limit ?? "∞"}</span>
                {p.broadcast_enabled && <span>· {t("plans.broadcast")}</span>}
                {p.platform_ads_enabled && <span className="font-medium text-accent">· {t("plans.platform_ads")}</span>}
              </div>
              <div className="mt-3 text-xs text-accent">{t("common.edit")} →</div>
            </button>
          ))}
        </div>
      )}
      {editing && <PlanModal plan={editing} onClose={() => setEditing(null)} onSaved={refresh} />}
    </div>
  );
}

function PlanModal({ plan, onClose, onSaved }: { plan: Partial<Plan>; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const isEdit = !!plan.id;
  const [form, setForm] = useState<Partial<Plan>>(plan);
  const done = () => { onSaved(); onClose(); };

  const save = useMutation({
    mutationFn: () =>
      isEdit
        ? api.patch(`/platform/plans/${plan.id}`, form)
        : api.post("/platform/plans", form),
    onSuccess: done,
  });
  const toggle = useMutation({ mutationFn: () => api.patch(`/platform/plans/${plan.id}`, { is_active: !plan.is_active }), onSuccess: done });
  const del = useMutation({ mutationFn: () => api.del(`/platform/plans/${plan.id}?hard=true`), onSuccess: done });

  const set = (k: keyof Plan, v: any) => setForm({ ...form, [k]: v });

  return (
    <Modal open onClose={onClose} title={isEdit ? t("common.edit") + " " + t("plans.title").toLowerCase() : t("common.new") + " " + t("plans.title").toLowerCase()}>
      <div className="space-y-3">
        <Field label={t("plans.name")}><input className="input" value={form.name ?? ""} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label={t("plans.description")}><textarea className="input min-h-[60px]" value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("plans.price")}><MoneyInput value={Number(form.price ?? 0)} onChange={(n) => set("price", n)} /></Field>
          <Field label={t("plans.billing_period")}><NumberInput value={form.billing_period_days ?? 30} min={1} max={365} onChange={(n) => set("billing_period_days", n ?? 30)} /></Field>
          <Field label={t("plans.client_limit")}><NumberInput value={form.client_limit ?? null} min={0} max={1000000} onChange={(n) => set("client_limit", n)} /></Field>
          <Field label={t("plans.product_limit")}><NumberInput value={form.product_limit ?? null} min={0} max={1000000} onChange={(n) => set("product_limit", n)} /></Field>
        </div>

        <div className="space-y-3 rounded-xl bg-surface-subtle p-3">
          <Toggle label={t("plans.demo_available")} checked={!!form.demo_available} onChange={(v) => set("demo_available", v)} />
          {form.demo_available && (
            <Field label={t("plans.demo_days")}><NumberInput value={form.demo_days ?? 1} min={1} max={90} onChange={(n) => set("demo_days", n ?? 1)} /></Field>
          )}
          <Toggle label={t("plans.broadcast")} checked={!!form.broadcast_enabled} onChange={(v) => set("broadcast_enabled", v)} />
          <Toggle label={t("plans.platform_ads")} checked={!!form.platform_ads_enabled} onChange={(v) => set("platform_ads_enabled", v)} />
        </div>

        <button className="btn-primary w-full" disabled={!form.name || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t("common.loading") : isEdit ? t("common.save") : t("common.create")}
        </button>
        {isEdit && (
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => toggle.mutate()}>{plan.is_active ? t("tenants.suspend") : t("tenants.reactivate")}</button>
            <button className="btn-danger flex-1" onClick={() => { if (confirm(t("common.delete") + "?")) del.mutate(); }}>{t("common.delete")}</button>
          </div>
        )}
      </div>
    </Modal>
  );
}
