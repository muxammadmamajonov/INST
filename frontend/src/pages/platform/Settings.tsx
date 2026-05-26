import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Card, Field, PageHeader, Spinner } from "../../components/ui";
import CardForm from "../../components/CardForm";
import { BankLogo } from "../../components/BankSelect";
import { NumberInput } from "../../components/inputs";
import { cardTypeMeta } from "../../lib/cards";

const NUM_LIMITS: Record<string, number> = {
  demo_days_default: 90,
  billing_period_default_days: 365,
  max_file_size_mb: 100,
};

interface PlatformCard { id: string; title?: string | null; card_last4?: string | null; card_holder?: string | null; card_type?: string | null; bank?: string | null; currency: string }

export default function Settings() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["platform-settings"], queryFn: () => api.get<Record<string, any>>("/platform/settings") });
  const [form, setForm] = useState<Record<string, any>>({});

  useEffect(() => { if (data) setForm(data); }, [data]);

  const save = useMutation({
    mutationFn: () => api.put("/platform/settings", { values: form }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-settings"] }),
  });

  if (isLoading) return <Spinner />;

  const text = (k: string, label: string) => (
    <Field label={label}>
      <input className="input" value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </Field>
  );
  const num = (k: string, label: string) => (
    <Field label={label}>
      <NumberInput value={form[k] ?? 0} min={0} max={NUM_LIMITS[k]} onChange={(n) => setForm({ ...form, [k]: n ?? 0 })} />
    </Field>
  );

  return (
    <div>
      <PageHeader title="System settings" back action={<button className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save"}</button>} />
      <Card className="space-y-3">
        {text("platform_support_username", "Support username")}
        {num("demo_days_default", "Default demo days")}
        {num("billing_period_default_days", "Default billing period (days)")}
        {num("max_file_size_mb", "Max receipt size (MB)")}
        <Field label="Ad notice text (ad-supported plans)">
          <textarea className="input min-h-[80px]" value={form.ad_notice_text ?? ""} onChange={(e) => setForm({ ...form, ad_notice_text: e.target.value })} />
        </Field>
        <Field label="Legal text">
          <textarea className="input min-h-[80px]" value={form.legal_text ?? ""} onChange={(e) => setForm({ ...form, legal_text: e.target.value })} />
        </Field>
      </Card>

      <PlatformCards />

      <p className="mt-3 text-xs text-ink-muted">These business settings live in the database and are editable here — not in .env.</p>
    </div>
  );
}

function PlatformCards() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["platform-cards"], queryFn: () => api.get<PlatformCard[]>("/platform/settings/cards") });
  const refresh = () => qc.invalidateQueries({ queryKey: ["platform-cards"] });
  const add = useMutation({ mutationFn: (p: any) => api.post("/platform/settings/cards", p), onSuccess: refresh });
  const del = useMutation({ mutationFn: (id: string) => api.del(`/platform/settings/cards/${id}`), onSuccess: refresh });

  return (
    <Card className="mt-4">
      <div className="mb-3 text-sm font-medium">Platform payment cards <span className="text-ink-muted">(shown to tenants when they pay)</span></div>
      <div className="mb-4 space-y-2">
        {data?.map((c) => {
          const meta = cardTypeMeta(c.card_type);
          return (
            <div key={c.id} className="flex items-center justify-between rounded-lg bg-surface-subtle px-3 py-2 text-sm">
              <span className="flex items-center gap-2">
                {c.bank ? <BankLogo name={c.bank} className="h-6 w-6 text-[9px]" /> : null}
                {meta && <span className={`rounded bg-gradient-to-br ${meta.cls} px-1.5 py-0.5 text-[10px] font-medium text-white`}>{meta.label}</span>}
                •••• {c.card_last4} · {c.card_holder || "—"} <span className="text-ink-muted">({c.bank || c.currency})</span>
              </span>
              <button className="text-xs text-red-600 hover:underline" onClick={() => del.mutate(c.id)}>Remove</button>
            </div>
          );
        })}
        {!data?.length && <div className="text-sm text-ink-muted">No cards yet.</div>}
      </div>
      <CardForm withTitle submitting={add.isPending} onSubmit={(p) => add.mutate(p)} />
    </Card>
  );
}
