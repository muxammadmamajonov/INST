import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import { datetime } from "../../lib/format";
import { Badge, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";

interface Broadcast { id: string; message_text: string; audience: string; status: string; total_targets: number; sent_count: number; created_at: string }

export default function Broadcasts() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["broadcasts"], queryFn: () => api.get<Broadcast[]>("/tenant/broadcasts") });
  const start = useMutation({ mutationFn: (id: string) => api.post(`/tenant/broadcasts/${id}/start`), onSuccess: () => qc.invalidateQueries({ queryKey: ["broadcasts"] }) });

  return (
    <div>
      <PageHeader title="Broadcasts" back action={<button className="btn-primary" onClick={() => setOpen(true)}>New broadcast</button>} />
      {isLoading ? <Spinner /> : !data?.length ? <Empty text="No broadcasts. (Requires a plan with broadcasts enabled.)" /> : (
        <div className="space-y-2">
          {data.map((b) => (
            <div key={b.id} className="card p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium">{b.audience}</div>
                <Badge value={b.status} />
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{b.message_text}</p>
              <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
                <span>sent {b.sent_count}/{b.total_targets} · {datetime(b.created_at)}</span>
                {b.status === "draft" && <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => start.mutate(b.id)}>Start</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      <CreateModal open={open} onClose={() => setOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["broadcasts"] })} />
    </div>
  );
}

function CreateModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ message_text: "", audience: "all" });
  const [err, setErr] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => api.post("/tenant/broadcasts", form),
    onSuccess: () => { onSaved(); onClose(); },
    onError: (e) => setErr(e instanceof ApiError ? e.message : "Failed"),
  });
  return (
    <Modal open={open} onClose={onClose} title="New broadcast">
      <div className="space-y-3">
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
        <Field label="Audience">
          <select className="input" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
            <option value="all">All clients</option>
            <option value="active_installments">Active installments</option>
            <option value="overdue">Overdue clients</option>
          </select>
        </Field>
        <Field label="Message"><textarea className="input min-h-[100px]" value={form.message_text} onChange={(e) => setForm({ ...form, message_text: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={!form.message_text || create.isPending} onClick={() => { setErr(null); create.mutate(); }}>Create</button>
      </div>
    </Modal>
  );
}
