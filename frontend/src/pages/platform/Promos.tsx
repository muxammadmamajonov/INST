import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { datetime } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Badge, Card, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
import Select from "../../components/Select";

interface Promo {
  id: string; code: string; kind: string; value: string;
  currency?: string | null; audience: string;
  max_redemptions?: number | null; max_per_user: number;
  starts_at?: string | null; expires_at?: string | null;
  is_active: boolean; note?: string | null; created_at: string;
}

export default function Promos() {
  const t = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["promos"], queryFn: () => api.get<Promo[]>("/platform/promos") });
  const toggle = useMutation({
    mutationFn: (p: Promo) => api.patch(`/platform/promos/${p.id}`, { is_active: !p.is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["promos"] }),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader kicker={t("app.superadmin")} title={t("promos.title")} back
        action={<button className="btn-primary" onClick={() => setOpen(true)}>{t("promos.new")}</button>} />
      {isLoading ? <Spinner /> : !data?.length ? <Empty text={t("common.empty")} /> : (
        <Card>
          <ul className="divide-y divide-black/5">
            {data.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-surface-subtle px-2 py-0.5 font-mono text-sm">{p.code}</span>
                    <span className="text-xs text-ink-muted">{p.kind} {p.value}{p.currency ? ` ${p.currency}` : p.kind === "percent" ? "%" : ""}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted">
                    {p.audience} · max {p.max_per_user}/user{p.max_redemptions ? ` · cap ${p.max_redemptions}` : ""}
                    {p.expires_at ? ` · until ${datetime(p.expires_at)}` : ""}
                  </div>
                </div>
                <Badge value={p.is_active ? "active" : "closed"} />
                <button className="text-xs text-accent hover:underline" onClick={() => toggle.mutate(p)}>
                  {p.is_active ? t("tenants.suspend") : t("tenants.reactivate")}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {open && <PromoModal onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["promos"] })} />}
    </div>
  );
}

function PromoModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [form, setForm] = useState({
    code: "", kind: "percent", value: "10", currency: "",
    audience: "all", max_redemptions: "", max_per_user: "1",
    starts_at: "", expires_at: "", note: "",
  });
  const create = useMutation({
    mutationFn: () => api.post("/platform/promos", {
      code: form.code,
      kind: form.kind,
      value: parseFloat(form.value) || 0,
      currency: form.currency || null,
      audience: form.audience,
      max_redemptions: form.max_redemptions ? parseInt(form.max_redemptions, 10) : null,
      max_per_user: parseInt(form.max_per_user, 10) || 1,
      starts_at: form.starts_at || null,
      expires_at: form.expires_at || null,
      note: form.note || null,
    }),
    onSuccess: () => { onSaved(); onClose(); },
  });
  return (
    <Modal open onClose={onClose} title={t("promos.new")}>
      <div className="space-y-3">
        <Field label={t("promos.code")}>
          <input className="input font-mono uppercase" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("promos.kind")}>
            <Select value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={[
              { value: "percent", label: "Percent" }, { value: "fixed", label: "Fixed" }, { value: "free_days", label: "Free days" },
            ]} />
          </Field>
          <Field label={t("promos.value")}>
            <input className="input tabular-nums" inputMode="decimal" value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value.replace(",", ".") })} />
          </Field>
        </div>
        <Field label={t("promos.audience")}>
          <Select value={form.audience} onChange={(v) => setForm({ ...form, audience: v })} options={[
            { value: "all", label: t("payments.all") },
            { value: "non_tenant", label: t("plusers.only_non_tenant") },
            { value: "active_tenants", label: t("status.active") },
            { value: "new_signups", label: t("common.new") },
          ]} />
        </Field>
        <button className="btn-primary w-full" disabled={!form.code || create.isPending} onClick={() => create.mutate()}>
          {create.isPending ? t("common.loading") : t("common.create")}
        </button>
      </div>
    </Modal>
  );
}
