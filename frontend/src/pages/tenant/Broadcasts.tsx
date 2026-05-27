import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import { datetime } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Badge, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
import Select from "../../components/Select";

interface Broadcast { id: string; message_text: string; audience: string; status: string; total_targets: number; sent_count: number; created_at: string }

export default function Broadcasts() {
  const t = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ["broadcasts"], queryFn: () => api.get<Broadcast[]>("/tenant/broadcasts") });
  const start = useMutation({ mutationFn: (id: string) => api.post(`/tenant/broadcasts/${id}/start`), onSuccess: () => qc.invalidateQueries({ queryKey: ["broadcasts"] }) });

  return (
    <div>
      <PageHeader kicker={t("app.business")} title={t("broadcasts.title")} back action={<button className="btn-primary" onClick={() => setOpen(true)}>{t("broadcasts.new")}</button>} />
      {isLoading ? <Spinner /> : !data?.length ? <Empty text={t("broadcasts.empty")} /> : (
        <div className="space-y-2">
          {data.map((b) => (
            <div key={b.id} className="card p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium">{b.audience}</div>
                <Badge value={b.status} />
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{b.message_text}</p>
              <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
                <span>{b.sent_count}/{b.total_targets} · {datetime(b.created_at)}</span>
                {b.status === "draft" && <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => start.mutate(b.id)}>{t("common.start")}</button>}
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
  const t = useT();
  const [form, setForm] = useState({ message_text: "", audience: "all" });
  const [err, setErr] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => api.post("/tenant/broadcasts", form),
    onSuccess: () => { onSaved(); onClose(); },
    onError: (e) => setErr(e instanceof ApiError ? e.message : t("err.load_failed")),
  });
  return (
    <Modal open={open} onClose={onClose} title={t("broadcasts.new")}>
      <div className="space-y-3">
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
        <Field label={t("ads.target_segment")}>
          <Select
            value={form.audience}
            onChange={(v) => setForm({ ...form, audience: v })}
            options={[
              { value: "all", label: t("nav.clients") },
              { value: "active_installments", label: t("dash.active_installments") },
              { value: "overdue", label: t("status.overdue") },
            ]}
          />
        </Field>
        <Field label={t("broadcasts.message")}><textarea className="input min-h-[100px]" value={form.message_text} onChange={(e) => setForm({ ...form, message_text: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={!form.message_text || create.isPending} onClick={() => { setErr(null); create.mutate(); }}>{t("common.create")}</button>
      </div>
    </Modal>
  );
}
