import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { date } from "../../lib/format";
import { tg } from "../../lib/telegram";
import { useT } from "../../lib/i18n";
import type { ClientRow, Page } from "../../lib/types";
import { Badge, Empty, Field, InitialAvatar, Modal, PageHeader, RowCard, Spinner } from "../../components/ui";
import CollectionNotes from "../../components/CollectionNotes";
import { PhoneInput } from "../../components/inputs";
import { Icon } from "../../components/icons";

function initials(c: ClientRow) {
  const a = (c.first_name || c.full_name || "?").trim()[0] || "?";
  const b = (c.last_name || "").trim()[0] || "";
  return (a + b).toUpperCase();
}
const AVATAR_COLORS = ["bg-blue-500", "bg-emerald-500", "bg-rose-500", "bg-amber-500", "bg-indigo-500", "bg-teal-500", "bg-purple-500"];
function avatarColor(id: string) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return AVATAR_COLORS[h % AVATAR_COLORS.length]; }

export default function Clients() {
  const t = useT();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<ClientRow | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["clients", q], queryFn: () => api.get<Page<ClientRow>>(`/tenant/clients?q=${encodeURIComponent(q)}`) });
  // Bulk-fetch risk for visible clients (Q16). Gated tiers return {gated:true}.
  const clientIds = (data?.items ?? []).map((c) => c.id).join(",");
  const risk = useQuery({
    queryKey: ["clients-risk", clientIds],
    queryFn: () => api.get<{ items: Record<string, { level: string }>; gated?: boolean }>(
      `/tenant/clients/risk?ids=${clientIds}`,
    ),
    enabled: !!clientIds,
  });
  const riskOf = (id: string) => risk.data?.items?.[id]?.level ?? null;

  return (
    <div>
      <PageHeader kicker={t("app.business")} title={t("clients.title")} action={<button className="btn-primary" onClick={() => setOpen(true)}><Icon.plus className="h-4 w-4" /> {t("common.new")}</button>} />
      <input className="input mb-4" placeholder={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} />
      {isLoading ? <Spinner /> : !data?.items.length ? <Empty text={t("clients.empty")} /> : (
        <>
          <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">
            {data.items.length} {t("dash.total").toLowerCase()}
          </div>
          <div className="grid gap-2 lg:grid-cols-2">
            {data.items.map((c) => {
              const r = riskOf(c.id);
              const riskTone =
                r === "high"   ? "danger" as const :
                r === "medium" ? "warn"   as const :
                r === "low"    ? "success" as const :
                "ink"  as const;
              return (
                <RowCard
                  key={c.id}
                  onClick={() => setSelected(c)}
                  avatar={<InitialAvatar text={c.full_name} tone={riskTone} />}
                  title={c.full_name}
                  subtitle={
                    <>
                      {c.phone || "—"}
                      {r && <> · <span style={{ color: "var(--ink-700)" }}>{t(`risk.${r}`)}</span></>}
                    </>
                  }
                  meta={
                    c.telegram_id ? (
                      <span className="text-[color:var(--success)]">
                        <Icon.check className="h-4 w-4" />
                      </span>
                    ) : null
                  }
                />
              );
            })}
          </div>
        </>
      )}
      {open && <ClientForm onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["clients"] })} />}
      {selected && <ClientCard client={selected} onClose={() => setSelected(null)} onChanged={() => qc.invalidateQueries({ queryKey: ["clients"] })} />}
    </div>
  );
}

function ClientCard({ client, onClose, onChanged }: { client: ClientRow; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [invite, setInvite] = useState<string | null>(null);
  const makeInvite = useMutation({ mutationFn: () => api.post<{ deep_link: string }>(`/tenant/clients/${client.id}/invite`), onSuccess: (d) => setInvite(d.deep_link) });

  if (editing) return <ClientForm client={client} onClose={() => setEditing(false)} onSaved={() => { onChanged(); onClose(); }} />;
  if (invite) return <InviteModal link={invite} onClose={() => setInvite(null)} />;

  return (
    <Modal open onClose={onClose} title={t("clients.title")}>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <span className={`flex h-16 w-16 items-center justify-center rounded-full text-xl text-white font-semibold ${avatarColor(client.id)}`}>{initials(client)}</span>
          <div className="min-w-0">
            <div className="text-lg font-semibold">{client.full_name}</div>
            <Badge value={client.status} />
          </div>
        </div>
        <div className="space-y-2 text-sm">
          <Row icon={<Icon.phone className="h-4 w-4" />} label={t("clients.phone")} value={client.phone || "—"} />
          <Row icon={<Icon.message className="h-4 w-4" />} label="Telegram" value={client.telegram_id ? "✓" : "—"} />
          <Row icon={<Icon.clock className="h-4 w-4" />} label={t("common.created" as any) || "✦"} value={date(client.created_at)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={() => setEditing(true)}>{t("common.edit")}</button>
          {!client.telegram_id
            ? <button className="btn-primary" onClick={() => makeInvite.mutate()}>{t("clients.invite_link")}</button>
            : <button className="btn-ghost" disabled>✓</button>}
        </div>

        <CollectionNotes clientId={client.id} />
      </div>
    </Modal>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-surface-subtle px-3 py-2.5">
      <span className="text-ink-muted">{icon}</span>
      <span className="text-ink-muted">{label}</span>
      <span className="ml-auto font-medium text-right">{value}</span>
    </div>
  );
}

function ClientForm({ client, onClose, onSaved }: { client?: ClientRow; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const isEdit = !!client;
  const [form, setForm] = useState({
    first_name: client?.first_name ?? "", last_name: client?.last_name ?? "",
    phone: client?.phone ?? "", notes: client?.notes ?? "",
  });
  const save = useMutation({
    mutationFn: () => isEdit ? api.patch(`/tenant/clients/${client!.id}`, form) : api.post("/tenant/clients", form),
    onSuccess: () => { onSaved(); onClose(); },
  });
  return (
    <Modal open onClose={onClose} title={isEdit ? t("common.edit") : t("common.new")}>
      <div className="space-y-3">
        <Field label={t("clients.first_name")}><input className="input" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></Field>
        <Field label={t("clients.last_name") + " (" + t("common.optional") + ")"}><input className="input" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></Field>
        <Field label={t("clients.phone")}><PhoneInput value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} /></Field>
        <Field label={t("common.optional")}><input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={!form.first_name || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t("common.loading") : isEdit ? t("common.save") : t("common.create")}
        </button>
      </div>
    </Modal>
  );
}

function InviteModal({ link, onClose }: { link: string; onClose: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); }
    catch { const ta = document.createElement("textarea"); ta.value = link; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  const share = () => {
    const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("Sizning shaxsiy havolangiz:")}`;
    const w = tg(); if (w && (w as any).openTelegramLink) (w as any).openTelegramLink(url); else window.open(url, "_blank");
  };
  return (
    <Modal open onClose={onClose} title={t("clients.invite_link")}>
      <div className="mb-3 break-all rounded-xl bg-surface-subtle px-3 py-2.5 text-sm">{link}</div>
      <div className="flex gap-2">
        <button className="btn-primary flex-1" onClick={copy}>{copied ? "✓ " + t("common.copied") : t("clients.copy")}</button>
        <button className="btn-ghost flex-1" onClick={share}>{t("clients.share")}</button>
      </div>
    </Modal>
  );
}
