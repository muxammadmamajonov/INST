import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { date } from "../../lib/format";
import { tg } from "../../lib/telegram";
import type { ClientRow, Page } from "../../lib/types";
import { Badge, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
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
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<ClientRow | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["clients", q], queryFn: () => api.get<Page<ClientRow>>(`/tenant/clients?q=${encodeURIComponent(q)}`) });

  return (
    <div>
      <PageHeader title="Clients" action={<button className="btn-primary" onClick={() => setOpen(true)}><Icon.plus className="h-4 w-4" /> New</button>} />
      <input className="input mb-4" placeholder="Search name / phone" value={q} onChange={(e) => setQ(e.target.value)} />
      {isLoading ? <Spinner /> : !data?.items.length ? <Empty text="No clients yet." /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((c) => (
            <button key={c.id} onClick={() => setSelected(c)} className="card flex items-center gap-3 p-4 text-left transition hover:shadow-lg">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white font-semibold ${avatarColor(c.id)}`}>{initials(c)}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{c.full_name}</div>
                <div className="truncate text-xs text-ink-muted">{c.phone || "—"}</div>
              </div>
              {c.telegram_id ? <span className="text-green-500"><Icon.check className="h-4 w-4" /></span> : null}
            </button>
          ))}
        </div>
      )}
      {open && <ClientForm onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["clients"] })} />}
      {selected && <ClientCard client={selected} onClose={() => setSelected(null)} onChanged={() => qc.invalidateQueries({ queryKey: ["clients"] })} />}
    </div>
  );
}

function ClientCard({ client, onClose, onChanged }: { client: ClientRow; onClose: () => void; onChanged: () => void }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [invite, setInvite] = useState<string | null>(null);
  const makeInvite = useMutation({ mutationFn: () => api.post<{ deep_link: string }>(`/tenant/clients/${client.id}/invite`), onSuccess: (d) => setInvite(d.deep_link) });

  if (editing) return <ClientForm client={client} onClose={() => setEditing(false)} onSaved={() => { onChanged(); onClose(); }} />;
  if (invite) return <InviteModal link={invite} onClose={() => setInvite(null)} />;

  return (
    <Modal open onClose={onClose} title="Client">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <span className={`flex h-16 w-16 items-center justify-center rounded-full text-xl text-white font-semibold ${avatarColor(client.id)}`}>{initials(client)}</span>
          <div className="min-w-0">
            <div className="text-lg font-semibold">{client.full_name}</div>
            <Badge value={client.status} />
          </div>
        </div>
        <div className="space-y-2 text-sm">
          <Row icon={<Icon.phone className="h-4 w-4" />} label="Phone" value={client.phone || "—"} />
          <Row icon={<Icon.message className="h-4 w-4" />} label="Telegram" value={client.telegram_id ? "Linked ✓" : "Not linked"} />
          <Row icon={<Icon.clock className="h-4 w-4" />} label="Joined" value={date(client.created_at)} />
          {client.notes && <Row icon={<Icon.products className="h-4 w-4" />} label="Notes" value={client.notes} />}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={() => setEditing(true)}>Edit</button>
          {!client.telegram_id
            ? <button className="btn-primary" onClick={() => makeInvite.mutate()}>Invite link</button>
            : <button className="btn-ghost" disabled>Linked</button>}
        </div>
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
    <Modal open onClose={onClose} title={isEdit ? "Edit client" : "New client"}>
      <div className="space-y-3">
        <Field label="First name"><input className="input" placeholder="Ism" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></Field>
        <Field label="Last name (optional)"><input className="input" placeholder="Familiya" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></Field>
        <Field label="Phone"><PhoneInput value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} /></Field>
        <Field label="Notes"><input className="input" placeholder="Optional" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={!form.first_name || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : isEdit ? "Save changes" : "Create client"}
        </button>
      </div>
    </Modal>
  );
}

function InviteModal({ link, onClose }: { link: string; onClose: () => void }) {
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
    <Modal open onClose={onClose} title="Invite link">
      <p className="mb-3 text-sm text-ink-muted">Send this link to the client. Opening it links their Telegram account to this profile.</p>
      <div className="mb-3 break-all rounded-xl bg-surface-subtle px-3 py-2.5 text-sm">{link}</div>
      <div className="flex gap-2">
        <button className="btn-primary flex-1" onClick={copy}>{copied ? "✓ Copied" : "Copy link"}</button>
        <button className="btn-ghost flex-1" onClick={share}>Share via Telegram</button>
      </div>
    </Modal>
  );
}
