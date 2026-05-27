import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { datetime } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Badge, Card, Empty, Field, PageHeader, Spinner, Toggle } from "../../components/ui";
import Select from "../../components/Select";

interface ReferralRow {
  id: string; inviter_telegram_id: number; invitee_telegram_id: number;
  status: string; reject_reason?: string | null; source?: string | null;
  qualified_at?: string | null; approved_at?: string | null;
  rewarded_at?: string | null; created_at: string;
}

const STATUS_OPTS = ["all", "pending", "qualified", "approved", "rewarded", "rejected"];

export default function PlatformReferrals() {
  const t = useT();
  const qc = useQueryClient();
  const [status, setStatus] = useState("all");

  const stats = useQuery({ queryKey: ["ref-stats"], queryFn: () => api.get<any>("/platform/referrals/stats") });
  const list = useQuery({
    queryKey: ["ref-list", status],
    queryFn: () => api.get<ReferralRow[]>(`/platform/referrals${status !== "all" ? `?status=${status}` : ""}`),
  });

  const approve = useMutation({ mutationFn: (id: string) => api.post(`/platform/referrals/${id}/approve`), onSuccess: () => { qc.invalidateQueries({ queryKey: ["ref-list"] }); qc.invalidateQueries({ queryKey: ["ref-stats"] }); } });
  const reject = useMutation({ mutationFn: (id: string) => api.post(`/platform/referrals/${id}/reject`, { reason: "manual" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["ref-list"] }); qc.invalidateQueries({ queryKey: ["ref-stats"] }); } });

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader kicker={t("app.superadmin")} title={t("refadmin.title")} back />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {(["pending", "qualified", "approved", "rewarded", "rejected"] as const).map((s) => (
          <div key={s} className="card p-3">
            <div className="text-[11px] uppercase text-ink-muted">{t(`refer.stats.${s}`)}</div>
            <div className="text-xl font-semibold tabular-nums">{stats.data?.by_status?.[s] ?? 0}</div>
          </div>
        ))}
      </div>

      {/* Settings panel */}
      <SettingsPanel />

      {/* List */}
      <Card>
        <div className="mb-3 flex flex-wrap gap-2">
          {STATUS_OPTS.map((s) => (
            <button key={s} onClick={() => setStatus(s)}
              className={`rounded-lg px-3 py-1.5 text-sm ${status === s ? "bg-ink text-white" : "bg-surface ring-1 ring-black/5"}`}>
              {s === "all" ? t("payments.all") : t(`refer.stats.${s}`)}
            </button>
          ))}
        </div>
        {list.isLoading ? <Spinner /> : !list.data?.length ? <Empty text={t("common.empty")} /> : (
          <ul className="space-y-2">
            {list.data.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">tg {r.inviter_telegram_id} → tg {r.invitee_telegram_id}</div>
                  <div className="text-xs text-ink-muted">{datetime(r.created_at)} · {r.source || "—"}{r.reject_reason ? ` · ${r.reject_reason}` : ""}</div>
                </div>
                <Badge value={r.status} />
                {(r.status === "pending" || r.status === "qualified") && (
                  <button className="rounded-md bg-green-50 px-2 py-1 text-xs text-green-700 ring-1 ring-green-600/15" onClick={() => approve.mutate(r.id)}>{t("common.approve")}</button>
                )}
                {r.status !== "rejected" && (
                  <button className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-700 ring-1 ring-red-600/15" onClick={() => reject.mutate(r.id)}>{t("common.reject")}</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function SettingsPanel() {
  const t = useT();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["ref-settings"], queryFn: () => api.get<Record<string, string | null>>("/platform/referrals/settings") });
  const [form, setForm] = useState<Record<string, string>>({});
  useEffect(() => {
    if (data) setForm(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? ""])));
  }, [data]);
  const save = useMutation({
    mutationFn: () => api.put("/platform/referrals/settings", { values: form }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ref-settings"] }),
  });

  const KIND_OPTS = [
    { value: "discount_next_month", label: "discount_next_month" },
    { value: "one_month_free",      label: "one_month_free" },
    { value: "partner_status",      label: "partner_status" },
  ];

  return (
    <Card className="space-y-3">
      <div className="mb-1 text-sm font-medium">{t("refadmin.settings")}</div>
      <Toggle label={t("refadmin.enabled")} checked={(form.ref_enabled ?? "true").toLowerCase() === "true"}
        onChange={(v) => setForm({ ...form, ref_enabled: v ? "true" : "false" })} />
      <Field label={t("refadmin.qualifying_days")}>
        <input className="input tabular-nums" inputMode="numeric" value={form.ref_qualifying_days ?? "14"}
          onChange={(e) => setForm({ ...form, ref_qualifying_days: e.target.value.replace(/\D/g, "") })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("refadmin.tier1_count")}>
          <input className="input tabular-nums" inputMode="numeric" value={form.ref_tier1_threshold ?? "1"}
            onChange={(e) => setForm({ ...form, ref_tier1_threshold: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label={t("refadmin.tier1_kind")}>
          <Select value={form.ref_tier1_kind ?? "discount_next_month"} onChange={(v) => setForm({ ...form, ref_tier1_kind: v })} options={KIND_OPTS} />
        </Field>
        <Field label={t("refadmin.tier2_count")}>
          <input className="input tabular-nums" inputMode="numeric" value={form.ref_tier2_threshold ?? "2"}
            onChange={(e) => setForm({ ...form, ref_tier2_threshold: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label={t("refadmin.tier2_kind")}>
          <Select value={form.ref_tier2_kind ?? "one_month_free"} onChange={(v) => setForm({ ...form, ref_tier2_kind: v })} options={KIND_OPTS} />
        </Field>
        <Field label={t("refadmin.tier3_count")}>
          <input className="input tabular-nums" inputMode="numeric" value={form.ref_tier3_threshold ?? "5"}
            onChange={(e) => setForm({ ...form, ref_tier3_threshold: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label={t("refadmin.tier3_kind")}>
          <Select value={form.ref_tier3_kind ?? "partner_status"} onChange={(v) => setForm({ ...form, ref_tier3_kind: v })} options={KIND_OPTS} />
        </Field>
      </div>
      <Field label="Constructor bot @username (for referral links)">
        <input className="input" placeholder="MuddatoBot" value={form.constructor_bot_username ?? ""} onChange={(e) => setForm({ ...form, constructor_bot_username: e.target.value })} />
      </Field>
      <button className="btn-primary w-full" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? t("common.loading") : t("common.save")}</button>
    </Card>
  );
}
