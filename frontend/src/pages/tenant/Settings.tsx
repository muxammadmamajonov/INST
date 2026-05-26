import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Card, Field, PageHeader, Spinner } from "../../components/ui";
import CardForm from "../../components/CardForm";
import Select from "../../components/Select";
import { BankLogo } from "../../components/BankSelect";
import { cardTypeMeta } from "../../lib/cards";

interface TSettings {
  business_name?: string; welcome_text?: string; support_contact?: string; language: string;
  default_annual_percent: number; default_currency: string; allowed_currencies: string[];
}
const ALL_CURRENCIES = ["UZS", "USD", "RUB", "EUR"];
interface Card { id: string; title?: string | null; card_last4?: string | null; card_holder?: string | null; card_type?: string | null; bank?: string | null; currency: string }

export default function Settings() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["t-settings"], queryFn: () => api.get<TSettings>("/tenant/settings") });
  const cards = useQuery({ queryKey: ["t-cards"], queryFn: () => api.get<Card[]>("/tenant/settings/cards") });
  const [form, setForm] = useState<Partial<TSettings>>({});

  useEffect(() => { if (data) setForm(data); }, [data]);

  const save = useMutation({ mutationFn: () => api.put("/tenant/settings", form), onSuccess: () => qc.invalidateQueries({ queryKey: ["t-settings"] }) });
  const addCard = useMutation({ mutationFn: (p: any) => api.post("/tenant/settings/cards", p), onSuccess: () => qc.invalidateQueries({ queryKey: ["t-cards"] }) });

  if (isLoading) return <Spinner />;

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" back action={<button className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Save</button>} />
      <Card className="space-y-3">
        <Field label="Business name"><input className="input" value={form.business_name ?? ""} onChange={(e) => setForm({ ...form, business_name: e.target.value })} /></Field>
        <Field label="Welcome text"><textarea className="input min-h-[80px]" value={form.welcome_text ?? ""} onChange={(e) => setForm({ ...form, welcome_text: e.target.value })} /></Field>
        <Field label="Support contact"><input className="input" value={form.support_contact ?? ""} onChange={(e) => setForm({ ...form, support_contact: e.target.value })} /></Field>
        <Field label="Currencies accepted">
          <div className="flex flex-wrap gap-2">
            {ALL_CURRENCIES.map((c) => {
              const on = (form.allowed_currencies ?? ["UZS"]).includes(c);
              return (
                <button key={c} type="button"
                  onClick={() => {
                    const cur = form.allowed_currencies ?? ["UZS"];
                    const next = on ? cur.filter((x) => x !== c) : [...cur, c];
                    if (!next.length) return;
                    setForm({ ...form, allowed_currencies: next, default_currency: next.includes(form.default_currency ?? "UZS") ? form.default_currency : next[0] });
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition ${on ? "bg-accent text-white ring-accent" : "bg-surface-subtle text-ink-soft ring-black/5"}`}>
                  {c}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">Default: <b>{form.default_currency ?? "UZS"}</b>. Tap a currency to set default · more (e.g. RUB) can be added anytime.</p>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Default annual %"><input className="input tabular-nums" inputMode="decimal" value={form.default_annual_percent ?? 0} onChange={(e) => setForm({ ...form, default_annual_percent: parseFloat(e.target.value.replace(",", ".")) || 0 })} /></Field>
          <Field label="Bot language">
            <Select value={form.language ?? "uz"} onChange={(v) => setForm({ ...form, language: v })}
              options={[{ value: "uz", label: "O‘zbekcha" }, { value: "ru", label: "Русский" }]} />
          </Field>
        </div>
      </Card>

      <Card>
        <div className="mb-3 text-sm font-medium">Payment cards <span className="text-ink-muted">(shown to your clients on card payment)</span></div>
        <div className="mb-4 space-y-2">
          {cards.data?.map((c) => {
            const meta = cardTypeMeta(c.card_type);
            return (
              <div key={c.id} className="flex items-center justify-between rounded-lg bg-surface-subtle px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  {c.bank ? <BankLogo name={c.bank} className="h-6 w-6 text-[9px]" /> : null}
                  {meta && <span className={`rounded bg-gradient-to-br ${meta.cls} px-1.5 py-0.5 text-[10px] font-medium text-white`}>{meta.label}</span>}
                  •••• {c.card_last4} · {c.card_holder || "—"}
                </span>
                <span className="text-ink-muted">{c.bank || c.currency}</span>
              </div>
            );
          })}
          {!cards.data?.length && <div className="text-sm text-ink-muted">No cards yet.</div>}
        </div>
        <CardForm withTitle submitting={addCard.isPending} onSubmit={(p) => addCard.mutate(p)} />
      </Card>
    </div>
  );
}
