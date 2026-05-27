import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { money, date } from "../../lib/format";
import { localizedName, useI18n, useT } from "../../lib/i18n";
import type { Category, ClientRow, Installment, Page } from "../../lib/types";
import { Badge, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
import Select, { Segmented } from "../../components/Select";
import { MoneyInput, PhoneInput } from "../../components/inputs";
import DatePicker from "../../components/DatePicker";
import { Icon } from "../../components/icons";

interface Brand { id: string; name: string }
interface VariantAxis { key: string; label: string; values: string[] }
interface Model { id: string; name: string; variant_attributes?: VariantAxis[] }
interface ScheduleRow { id: string; seq: number; due_date: string; amount: number; paid_amount: number; status: string }
interface InstallmentDetail extends Installment { schedule: ScheduleRow[] }

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function Installments() {
  const t = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Installment | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["installments"], queryFn: () => api.get<Page<Installment>>("/tenant/installments") });

  const STATUS_TONE: Record<string, string> = { active: "text-accent", overdue: "text-red-600", closed: "text-ink-muted", cancelled: "text-ink-muted" };

  return (
    <div>
      <PageHeader
        kicker={t("app.business")}
        title={t("installments.title")}
        action={
          <div className="flex gap-2">
            <a className="btn-ghost px-3 py-2 text-xs" href={(import.meta.env.VITE_API_BASE_URL || "") + "/api/v1/tenant/reports/installments.xlsx"} target="_blank" rel="noreferrer">{t("report.xlsx")}</a>
            <button className="btn-primary" onClick={() => setOpen(true)}><Icon.plus className="h-4 w-4" /> {t("common.new")}</button>
          </div>
        }
      />
      {isLoading ? <Spinner /> : !data?.items.length ? <Empty text={t("installments.empty")} /> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {data.items.map((i) => {
            const progress = Number(i.total_payable) ? (Number(i.paid_amount) / Number(i.total_payable)) * 100 : 0;
            return (
              <button key={i.id} onClick={() => setDetail(i)} className="card p-4 text-left transition hover:shadow-lg">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"><Icon.products className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <div className="truncate font-medium">{i.product_label || t("nav.installments")}</div>
                      <div className="text-xs text-ink-muted">
                        {i.contract_number ? <span className="font-mono">{i.contract_number}</span> : null}
                        {i.contract_number ? " · " : ""}{i.currency}
                      </div>
                    </div>
                  </div>
                  <Badge value={i.status} />
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, progress)}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-xs">
                  <span className={STATUS_TONE[i.status] ?? "text-ink-muted"}>{t("status.completed")}: {money(i.paid_amount, i.currency)}</span>
                  <span className="font-medium">{t("dash.outstanding")}: {money(i.remaining_amount, i.currency)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {open && <CreateInstallment onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["installments"] })} />}
      {detail && <InstallmentDetailModal installment={detail} onClose={() => setDetail(null)} onChanged={() => qc.invalidateQueries({ queryKey: ["installments"] })} />}
    </div>
  );
}

function InstallmentDetailModal({ installment, onClose, onChanged }: { installment: Installment; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["installment", installment.id], queryFn: () => api.get<InstallmentDetail>(`/tenant/installments/${installment.id}`) });
  const [payAmount, setPayAmount] = useState(0);
  const [paying, setPaying] = useState(false);

  const addCash = useMutation({
    mutationFn: () => api.post("/tenant/payments/manual", { client_id: installment.client_id, installment_id: installment.id, amount: payAmount, method: "cash", currency: installment.currency, auto_approve: true }),
    onSuccess: () => { setPaying(false); setPayAmount(0); qc.invalidateQueries({ queryKey: ["installment", installment.id] }); onChanged(); },
  });

  const SCHED_TONE: Record<string, string> = { paid: "text-green-600", partial: "text-amber-600", overdue: "text-red-600", pending: "text-ink-muted" };

  return (
    <Modal open onClose={onClose} title={installment.product_label || t("nav.installments")}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-surface-subtle p-2"><div className="text-[11px] text-ink-muted">{t("dash.total")}</div><div className="text-sm font-semibold">{money(installment.total_payable, installment.currency)}</div></div>
          <div className="rounded-xl bg-surface-subtle p-2"><div className="text-[11px] text-ink-muted">{t("status.completed")}</div><div className="text-sm font-semibold text-green-600">{money(installment.paid_amount, installment.currency)}</div></div>
          <div className="rounded-xl bg-surface-subtle p-2"><div className="text-[11px] text-ink-muted">{t("dash.outstanding")}</div><div className="text-sm font-semibold">{money(installment.remaining_amount, installment.currency)}</div></div>
        </div>

        {/* Actions */}
        {installment.status !== "closed" && (
          paying ? (
            <div className="space-y-2 rounded-xl bg-surface-subtle p-3">
              <div className="text-xs font-medium text-ink-muted">{t("nav.payments")}</div>
              <MoneyInput value={payAmount} onChange={setPayAmount} />
              <div className="flex gap-2">
                <button className="btn-primary flex-1" disabled={!payAmount || addCash.isPending} onClick={() => addCash.mutate()}>{addCash.isPending ? t("common.loading") : t("common.confirm")}</button>
                <button className="btn-ghost" onClick={() => setPaying(false)}>{t("common.cancel")}</button>
              </div>
            </div>
          ) : (
            <button className="btn-primary w-full" onClick={() => setPaying(true)}><Icon.cash className="h-4 w-4" /> {t("nav.payments")}</button>
          )
        )}

        <div>
          <div className="mb-1.5 text-sm font-medium">{t("installments.schedule")}</div>
          {!data ? <Spinner /> : (
            <div className="max-h-64 space-y-1 overflow-auto">
              {data.schedule.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg bg-surface-subtle px-3 py-2 text-sm">
                  <span className="text-ink-muted">#{r.seq} · {date(r.due_date)}</span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums">{money(r.amount, installment.currency)}</span>
                    <span className={`text-xs ${SCHED_TONE[r.status] ?? "text-ink-muted"}`}>{r.status}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function CreateInstallment({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const lang = useI18n((s) => s.lang);
  const qc = useQueryClient();
  const [clientId, setClientId] = useState("");
  const [newClient, setNewClient] = useState<{ first_name: string; last_name: string; phone: string } | null>(null);
  const [catId, setCatId] = useState(""); const [brandId, setBrandId] = useState(""); const [modelId, setModelId] = useState("");
  const [variants, setVariants] = useState<Record<string, string>>({});
  const [manualLabel, setManualLabel] = useState("");
  const [price, setPrice] = useState(0); const [down, setDown] = useState(0); const [pct, setPct] = useState(0);
  const [term, setTerm] = useState(6); const [customTerm, setCustomTerm] = useState(false);
  const [freq, setFreq] = useState("monthly");
  const [firstDate, setFirstDate] = useState(todayISO());
  const [quote, setQuote] = useState<any>(null);

  const clients = useQuery({ queryKey: ["t-clients-all"], queryFn: () => api.get<Page<ClientRow>>("/tenant/clients?size=300") });
  const cats = useQuery({ queryKey: ["t-cats"], queryFn: () => api.get<Category[]>("/tenant/catalog/categories") });
  const brands = useQuery({ queryKey: ["t-brands", catId], queryFn: () => api.get<Brand[]>(`/tenant/catalog/brands?category_id=${catId}`), enabled: !!catId });
  const models = useQuery({
    queryKey: ["t-models", brandId, catId],
    queryFn: () => api.get<Model[]>(`/tenant/catalog/models?brand_id=${brandId}&category_id=${catId}`),
    enabled: !!brandId && !!catId,
  });
  const selectedModel = models.data?.find((m) => m.id === modelId);
  const axes = selectedModel?.variant_attributes ?? [];

  const productLabel = (() => {
    if (manualLabel.trim()) return manualLabel.trim();
    const brand = brands.data?.find((b) => b.id === brandId)?.name;
    const parts = [brand, selectedModel?.name, ...Object.values(variants)].filter(Boolean);
    return parts.join(" · ");
  })();

  const payload = () => ({
    client_id: clientId, product_id: null, product_label: productLabel,
    product_price: price, down_payment: down, annual_percent: pct, term_months: term,
    frequency: freq, first_payment_date: firstDate,
    dynamic_attrs: variants,
  });

  const createClient = useMutation({
    mutationFn: () => api.post<ClientRow>("/tenant/clients", newClient),
    onSuccess: (c) => { qc.invalidateQueries({ queryKey: ["t-clients-all"] }); setClientId(c.id); setNewClient(null); },
  });
  const doQuote = useMutation({ mutationFn: () => api.post("/tenant/installments/quote", payload()), onSuccess: (d) => setQuote(d) });
  const create = useMutation({ mutationFn: () => api.post("/tenant/installments", payload()), onSuccess: () => { onSaved(); onClose(); } });

  const clientOpts = (clients.data?.items ?? []).map((c) => ({ value: c.id, label: c.full_name, hint: c.phone ?? undefined }));
  const monthOpts = [{ value: "3", label: "3" }, { value: "6", label: "6" }, { value: "12", label: "12" }, { value: "custom", label: t("common.new") }];

  return (
    <Modal open onClose={onClose} title={t("installments.create_new")}>
      <div className="space-y-3">
        {/* Client */}
        <Field label={t("nav.clients")}>
          {!newClient ? (
            <div className="space-y-2">
              <Select value={clientId} onChange={setClientId} options={clientOpts} searchable placeholder={clients.isLoading ? t("common.loading") : t("common.search")} />
              <button className="text-xs font-medium text-accent" onClick={() => setNewClient({ first_name: "", last_name: "", phone: "" })}>+ {t("common.new")} {t("nav.clients").toLowerCase()}</button>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl bg-surface-subtle p-3">
              <input className="input" placeholder={t("clients.first_name")} value={newClient.first_name} onChange={(e) => setNewClient({ ...newClient, first_name: e.target.value })} />
              <input className="input" placeholder={t("clients.last_name")} value={newClient.last_name} onChange={(e) => setNewClient({ ...newClient, last_name: e.target.value })} />
              <PhoneInput value={newClient.phone} onChange={(v) => setNewClient({ ...newClient, phone: v })} />
              <div className="flex gap-2">
                <button className="btn-primary flex-1" disabled={!newClient.first_name || createClient.isPending} onClick={() => createClient.mutate()}>{createClient.isPending ? t("common.loading") : t("common.add")}</button>
                <button className="btn-ghost" onClick={() => setNewClient(null)}>{t("common.cancel")}</button>
              </div>
            </div>
          )}
        </Field>

        {/* Product from catalog */}
        <div className="rounded-xl bg-surface-subtle p-3">
          <div className="mb-2 text-xs font-medium text-ink-muted">{t("installment.product")} ({t("nav.catalog").toLowerCase()})</div>
          <div className="space-y-2">
            <Select value={catId} onChange={(v) => { setCatId(v); setBrandId(""); setModelId(""); setVariants({}); }} options={(cats.data ?? []).map((c: any) => ({ value: c.id, label: localizedName(lang, c.name, c.name_ru) }))} placeholder={t("catalog.pick_category")} />
            {catId && <Select value={brandId} onChange={(v) => { setBrandId(v); setModelId(""); setVariants({}); }} options={(brands.data ?? []).map((b: any) => ({ value: b.id, label: localizedName(lang, b.name, b.name_ru) }))} placeholder={t("catalog.pick_brand")} searchable />}
            {brandId && <Select value={modelId} onChange={(v) => { setModelId(v); setVariants({}); }} options={(models.data ?? []).map((m: any) => ({ value: m.id, label: localizedName(lang, m.name, m.name_ru) }))} placeholder={t("catalog.pick_model")} searchable />}
            {axes.map((ax) => (
              <Select key={ax.key} value={variants[ax.key] ?? ""} onChange={(v) => setVariants({ ...variants, [ax.key]: v })} options={ax.values.map((x) => ({ value: x, label: x }))} placeholder={ax.label} />
            ))}
            <input className="input" placeholder={t("installment.product_manual")} value={manualLabel} onChange={(e) => setManualLabel(e.target.value)} />
            {productLabel && <div className="text-xs text-ink-muted">→ {productLabel}</div>}
          </div>
        </div>

        {/* Terms */}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("installment.price")}><MoneyInput value={price} onChange={setPrice} /></Field>
          <Field label={t("installment.down_payment")}><MoneyInput value={down} onChange={setDown} /></Field>
          <Field label={t("installment.percent")}><input className="input tabular-nums" inputMode="decimal" value={pct || ""} onChange={(e) => setPct(parseFloat(e.target.value.replace(",", ".")) || 0)} placeholder="0" /></Field>
          <Field label={t("installment.frequency")}><Select value={freq} onChange={setFreq} options={[
            { value: "monthly", label: t("installments.frequency_monthly") },
            { value: "biweekly", label: t("installments.frequency_biweekly") },
            { value: "weekly", label: t("installments.frequency_weekly") },
          ]} /></Field>
        </div>

        <Field label={t("installment.term_months")}>
          <div className="flex items-center gap-2">
            <Segmented value={customTerm ? "custom" : String(term)} onChange={(v) => { if (v === "custom") setCustomTerm(true); else { setCustomTerm(false); setTerm(parseInt(v)); } }} options={monthOpts} />
            {customTerm && <input className="input w-20 tabular-nums" inputMode="numeric" value={term} onChange={(e) => setTerm(parseInt(e.target.value.replace(/\D/g, "")) || 1)} />}
          </div>
        </Field>

        <Field label={t("installment.first_payment")}><DatePicker value={firstDate} onChange={setFirstDate} min={todayISO()} /></Field>

        <button className="btn-ghost w-full" onClick={() => doQuote.mutate()} disabled={!price}>{t("installment.quote")}</button>
        {quote && (
          <div className="space-y-1 rounded-xl bg-surface-subtle p-3 text-sm">
            <div className="flex justify-between"><span className="text-ink-muted">{t("installments.total_payable")}</span><span className="font-semibold">{money(quote.total_payable)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">{t("installments.markup")}</span><span>{money(quote.markup)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">{t("installments.periodic_payment")} × {quote.periods}</span><span>{money(quote.periodic_payment)}</span></div>
          </div>
        )}

        <button className="btn-primary w-full" disabled={!clientId || !price || create.isPending} onClick={() => create.mutate()}>{create.isPending ? t("common.loading") : t("installment.create")}</button>
      </div>
    </Modal>
  );
}
