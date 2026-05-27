import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { money } from "../../lib/format";
import { useT } from "../../lib/i18n";
import type { Page, Plan, Tenant } from "../../lib/types";
import { Badge, Empty, ErrorState, Field, InitialAvatar, Modal, PageHeader, RowCard, SectionLabel, Spinner } from "../../components/ui";
import Select from "../../components/Select";
import { MoneyInput } from "../../components/inputs";
import { Icon } from "../../components/icons";

const STATUS_FILTERS = ["all", "active", "demo_active", "suspended", "blocked", "unlimited"];

export default function Tenants() {
  const t = useT();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<Tenant | null>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["tenants", q, status],
    queryFn: () => api.get<Page<Tenant>>(`/platform/tenants?q=${encodeURIComponent(q)}${status !== "all" ? `&status=${status}` : ""}`),
  });

  const statusLabel = (s: string) => {
    if (s === "all") return t("payments.all");
    if (s === "active") return t("status.active");
    if (s === "demo_active") return t("status.demo");
    if (s === "suspended") return t("status.suspended");
    if (s === "blocked") return t("status.blocked");
    if (s === "unlimited") return "Unlimited";
    return s.replace("_", " ");
  };

  return (
    <div>
      <PageHeader kicker={t("app.superadmin")} title={t("tenants.title")} />
      <input className="input mb-3" placeholder={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`whitespace-nowrap rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              status === s
                ? "bg-ink-900 text-white"
                : "bg-surface text-ink-700 ring-1 ring-black/[0.06] hover:bg-surface-subtle"
            }`}
          >
            {statusLabel(s)}
          </button>
        ))}
      </div>
      {isLoading ? <Spinner /> : error ? <ErrorState message={t("err.load_failed")} onRetry={() => refetch()} /> : !data?.items.length ? (
        <Empty text={t("tenants.empty")} />
      ) : (
        <>
          <SectionLabel>
            {data.items.length} {t("dash.total").toLowerCase()}
          </SectionLabel>
          <div className="grid gap-2 lg:grid-cols-2">
            {data.items.map((tn) => (
              <RowCard
                key={tn.id}
                onClick={() => setSelected(tn)}
                avatar={
                  <InitialAvatar
                    text={tn.business_name}
                    tone={tn.status === "active" || tn.status === "unlimited" ? "primary" : "ink"}
                  />
                }
                title={tn.business_name}
                subtitle={`@${tn.bot_username || "—"} · ${money(tn.balance, tn.billing_currency)}`}
                meta={
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge value={tn.status} />
                    {tn.ads_enabled && (
                      <span
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--primary)" }}
                      >
                        ads
                      </span>
                    )}
                  </div>
                }
              />
            ))}
          </div>
        </>
      )}
      {selected && <TenantDrawer tenant={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function TenantDrawer({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const setActiveTenant = useAuth((s) => s.setActiveTenant);
  const [amount, setAmount] = useState(0);
  const { data: plans } = useQuery({ queryKey: ["plans-active"], queryFn: () => api.get<Plan[]>("/platform/plans") });

  const openPanel = () => { setActiveTenant(tenant.id); navigate("/"); };

  const refresh = () => qc.invalidateQueries({ queryKey: ["tenants"] });
  const status = useMutation({ mutationFn: (s: string) => api.post(`/platform/tenants/${tenant.id}/status`, { status: s }), onSuccess: () => { refresh(); onClose(); } });
  const credit = useMutation({ mutationFn: () => api.post(`/platform/tenants/${tenant.id}/credit`, { amount }), onSuccess: () => { refresh(); onClose(); } });
  const setPlan = useMutation({ mutationFn: (id: string) => api.post(`/platform/tenants/${tenant.id}/plan`, { plan_id: id }), onSuccess: () => { refresh(); onClose(); } });
  const del = useMutation({ mutationFn: () => api.del(`/platform/tenants/${tenant.id}`), onSuccess: () => { refresh(); onClose(); } });

  return (
    <Modal open onClose={onClose} title={tenant.business_name}>
      <div className="space-y-4 text-sm">
        <button className="btn-primary w-full" onClick={openPanel}>📊 {t("app.tenantpanel")}</button>
        <div className="flex items-center justify-between">
          <span className="text-ink-muted">{t("status.active")}</span>
          <Badge value={tenant.status} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-ink-muted">{t("dash.balance")}</span>
          <span className="font-medium">{money(tenant.balance, tenant.billing_currency)}</span>
        </div>

        <Field label={`${t("tenants.confirm_credit")} (${tenant.billing_currency})`}>
          <div className="flex gap-2">
            <MoneyInput value={amount} onChange={setAmount} className="flex-1" />
            <button className="btn-primary" disabled={!amount || credit.isPending} onClick={() => credit.mutate()}>{t("tenants.credit")}</button>
          </div>
        </Field>

        <Field label={t("nav.plans")}>
          <Select
            value={tenant.plan_id ?? ""}
            onChange={(v) => v && setPlan.mutate(v)}
            options={(plans ?? []).map((p) => ({ value: p.id, label: p.name, hint: `${new Intl.NumberFormat().format(Number(p.price))} ${p.currency}` }))}
            placeholder={t("common.search")}
          />
        </Field>

        <div>
          <div className="label">{t("common.actions")}</div>
          <div className="grid grid-cols-2 gap-2">
            <ActionBtn icon={<Icon.check className="h-4 w-4" />} label={t("tenants.reactivate")} tone="green" onClick={() => status.mutate("active")} disabled={tenant.status === "active"} />
            <ActionBtn icon={<Icon.clock className="h-4 w-4" />} label={t("tenants.suspend")} tone="amber" onClick={() => status.mutate("suspended")} disabled={tenant.status === "suspended"} />
            <ActionBtn icon={<Icon.plans className="h-4 w-4" />} label="Unlimited" tone="purple" onClick={() => status.mutate("unlimited")} disabled={tenant.status === "unlimited"} />
            <ActionBtn icon={<Icon.close className="h-4 w-4" />} label={t("tenants.block")} tone="red" onClick={() => status.mutate("blocked")} disabled={tenant.status === "blocked"} />
          </div>
        </div>
        <button className="btn-danger w-full" onClick={() => { if (confirm(t("common.delete") + "?")) del.mutate(); }}>
          🗑 {t("common.delete")}
        </button>
      </div>
    </Modal>
  );
}

function ActionBtn({ icon, label, tone, onClick, disabled }: { icon: React.ReactNode; label: string; tone: "green" | "amber" | "purple" | "red"; onClick: () => void; disabled?: boolean }) {
  const tones: Record<string, string> = {
    green: "bg-green-50 text-green-700 ring-green-600/15 hover:bg-green-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-600/15 hover:bg-amber-100",
    purple: "bg-purple-50 text-purple-700 ring-purple-600/15 hover:bg-purple-100",
    red: "bg-red-50 text-red-700 ring-red-600/15 hover:bg-red-100",
  };
  return (
    <button onClick={onClick} disabled={disabled}
      className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ring-1 transition disabled:opacity-40 ${tones[tone]}`}>
      {icon} {label}
    </button>
  );
}
