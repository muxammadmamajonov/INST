import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { datetime } from "../../lib/format";
import { useT } from "../../lib/i18n";
import type { Page, Plan, Tenant } from "../../lib/types";
import { Badge, Empty, Field, Modal, PageHeader, Spinner, Toggle } from "../../components/ui";
import Select from "../../components/Select";

interface Campaign {
  id: string; title: string; message_text: string; is_service_notice: boolean;
  status: string; total_targets: number; sent_count: number; failed_count: number; created_at: string;
}

export default function Ads() {
  const t = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["campaigns"], queryFn: () => api.get<Campaign[]>("/platform/ads/campaigns") });
  const start = useMutation({ mutationFn: (id: string) => api.post(`/platform/ads/campaigns/${id}/start`), onSuccess: () => qc.invalidateQueries({ queryKey: ["campaigns"] }) });

  return (
    <div>
      <PageHeader kicker={t("app.superadmin")} title={t("ads.title")} back action={<button className="btn-primary" onClick={() => setOpen(true)}>{t("ads.create")}</button>} />
      {isLoading ? <Spinner /> : !data?.length ? <Empty text={t("ads.empty")} /> : (
        <div className="space-y-2">
          {data.map((c) => (
            <div key={c.id} className="card p-4">
              <div className="flex items-center justify-between">
                <div className="font-medium">{c.title}</div>
                <Badge value={c.status} />
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{c.message_text}</p>
              <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
                <span>📤 {c.sent_count}/{c.total_targets} · {datetime(c.created_at)}</span>
                {(c.status === "draft") && <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => start.mutate(c.id)}>{t("ads.start")}</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {open && <CreateModal onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["campaigns"] })} />}
    </div>
  );
}

function CreateModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [form, setForm] = useState({
    title: "", message_text: "", target_mode: "all_ad_supported",
    target_plan_ids: [] as string[], target_tenant_ids: [] as string[],
    client_filters: {} as Record<string, boolean>, is_service_notice: false,
  });
  const [preview, setPreview] = useState<number | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const plans = useQuery({ queryKey: ["ads-plans"], queryFn: () => api.get<Plan[]>("/platform/plans?include_inactive=true") });
  const tenants = useQuery({ queryKey: ["ads-tenants"], queryFn: () => api.get<Page<Tenant>>("/platform/tenants?size=100") });

  const create = useMutation({
    mutationFn: () => api.post<{ id: string }>("/platform/ads/campaigns", form),
    onSuccess: (c) => { setCreatedId(c.id); onSaved(); },
  });
  const doPreview = useMutation({
    mutationFn: async () => {
      const id = createdId ?? (await api.post<{ id: string }>("/platform/ads/campaigns", form)).id;
      setCreatedId(id);
      onSaved();
      return api.get<{ count: number }>(`/platform/ads/campaigns/${id}/preview`);
    },
    onSuccess: (d) => setPreview(d.count),
  });
  const start = useMutation({
    mutationFn: async () => {
      const id = createdId ?? (await api.post<{ id: string }>("/platform/ads/campaigns", form)).id;
      return api.post(`/platform/ads/campaigns/${id}/start`);
    },
    onSuccess: () => { onSaved(); onClose(); },
  });

  const toggleFilter = (k: string) => setForm({ ...form, client_filters: { ...form.client_filters, [k]: !form.client_filters[k] } });
  const toggleId = (key: "target_plan_ids" | "target_tenant_ids", id: string) =>
    setForm({ ...form, [key]: form[key].includes(id) ? form[key].filter((x) => x !== id) : [...form[key], id] });

  return (
    <Modal open onClose={onClose} title={t("ads.create")}>
      <div className="space-y-3">
        <Field label={t("ads.name")}><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label={t("ads.message")}><textarea className="input min-h-[90px]" value={form.message_text} onChange={(e) => setForm({ ...form, message_text: e.target.value })} /></Field>

        <Field label={t("ads.target_segment")}>
          <Select value={form.target_mode} onChange={(v) => setForm({ ...form, target_mode: v })} options={[
            { value: "all_ad_supported", label: t("plans.platform_ads") },
            { value: "by_plan", label: t("nav.plans") },
            { value: "by_tenant", label: t("nav.tenants") },
          ]} />
        </Field>

        {form.target_mode === "by_plan" && (
          <div className="flex flex-wrap gap-2">
            {plans.data?.filter((p) => p.platform_ads_enabled || form.is_service_notice).map((p) => (
              <button key={p.id} type="button" onClick={() => toggleId("target_plan_ids", p.id)}
                className={`rounded-full px-3 py-1.5 text-xs ring-1 ${form.target_plan_ids.includes(p.id) ? "bg-accent text-white ring-accent" : "bg-surface-subtle ring-black/5"}`}>{p.name}</button>
            ))}
          </div>
        )}
        {form.target_mode === "by_tenant" && (
          <div className="max-h-32 overflow-y-auto rounded-xl bg-surface-subtle p-2">
            {tenants.data?.items.map((tn) => (
              <label key={tn.id} className="flex items-center gap-2 px-1 py-1 text-sm">
                <input type="checkbox" checked={form.target_tenant_ids.includes(tn.id)} onChange={() => toggleId("target_tenant_ids", tn.id)} />
                {tn.business_name}
              </label>
            ))}
          </div>
        )}

        <div className="space-y-2 rounded-xl bg-surface-subtle p-3">
          <Toggle label={t("nav.installments")} checked={!!form.client_filters.has_active_installment} onChange={() => toggleFilter("has_active_installment")} />
          <Toggle label={t("status.overdue")} checked={!!form.client_filters.overdue} onChange={() => toggleFilter("overdue")} />
          <Toggle label={t("settings.title")} checked={form.is_service_notice} onChange={(v) => setForm({ ...form, is_service_notice: v })} />
        </div>

        {preview !== null && <div className="rounded-lg bg-accent/10 px-3 py-2 text-sm text-accent">{t("ads.preview")}: <b>{preview}</b></div>}

        <div className="flex gap-2">
          <button className="btn-ghost flex-1" disabled={!form.title || !form.message_text || doPreview.isPending} onClick={() => doPreview.mutate()}>{t("common.preview")}</button>
          <button className="btn-primary flex-1" disabled={!form.title || !form.message_text || start.isPending} onClick={() => start.mutate()}>{start.isPending ? t("common.loading") : t("ads.start")}</button>
        </div>
      </div>
    </Modal>
  );
}
