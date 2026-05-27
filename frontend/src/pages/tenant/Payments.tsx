import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, fileUrl } from "../../lib/api";
import { datetime, money } from "../../lib/format";
import { useT } from "../../lib/i18n";
import type { ClientPayment, Page } from "../../lib/types";
import { Badge, Empty, Field, Modal, PageHeader, Spinner } from "../../components/ui";
import { Icon } from "../../components/icons";

export default function Payments() {
  const t = useT();
  const [status, setStatus] = useState("pending");
  const [active, setActive] = useState<ClientPayment | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["tenant-payments", status],
    queryFn: () => api.get<Page<ClientPayment>>(`/tenant/payments?status=${status}`),
  });

  const labelOf = (s: string) => s === "pending" ? t("status.pending")
    : s === "approved" ? t("status.completed")
    : s === "rejected" ? t("common.reject") : s;

  return (
    <div>
      <PageHeader kicker={t("app.business")} title={t("payments.title")} />
      <div className="mb-4 flex gap-2">
        {["pending", "approved", "rejected"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`rounded-lg px-3 py-1.5 text-sm ${status === s ? "bg-ink text-white" : "bg-surface ring-1 ring-black/5"}`}>{labelOf(s)}</button>
        ))}
      </div>
      {isLoading ? <Spinner /> : !data?.items.length ? <Empty text={t("payments.empty")} /> : (
        <div className="space-y-2">
          {data.items.map((p) => (
            <button key={p.id} onClick={() => setActive(p)} className="card flex w-full items-center gap-3 p-4 text-left transition hover:shadow-lg">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${p.method === "card" ? "bg-indigo-50 text-indigo-600" : "bg-emerald-50 text-emerald-600"}`}>
                {p.method === "card" ? <Icon.card className="h-5 w-5" /> : <Icon.cash className="h-5 w-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{money(p.amount, p.currency)}</div>
                <div className="text-xs text-ink-muted">{p.method} · {datetime(p.created_at)}</div>
              </div>
              {p.receipt_file_id && <Icon.products className="h-4 w-4 text-ink-muted" />}
              <Badge value={p.status} />
            </button>
          ))}
        </div>
      )}
      {active && <ReviewModal payment={active} onClose={() => setActive(null)} />}
    </div>
  );
}

function ReviewModal({ payment, onClose }: { payment: ClientPayment; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const done = () => { qc.invalidateQueries({ queryKey: ["tenant-payments"] }); qc.invalidateQueries({ queryKey: ["tenant-dashboard"] }); onClose(); };
  const approve = useMutation({ mutationFn: () => api.post(`/tenant/payments/${payment.id}/approve`), onSuccess: done });
  const reject = useMutation({ mutationFn: () => api.post(`/tenant/payments/${payment.id}/reject`, { reason }), onSuccess: done });

  return (
    <Modal open onClose={onClose} title={t("payments.review")}>
      <div className="space-y-3">
        <div className="text-sm text-ink-muted">{t("tenants.amount")}: <span className="font-medium text-ink">{money(payment.amount, payment.currency)}</span> · {payment.method}</div>
        {payment.receipt_file_id && (
          <a href={fileUrl(payment.receipt_file_id)} target="_blank" rel="noreferrer">
            <img src={fileUrl(payment.receipt_file_id)} alt="receipt" className="max-h-60 w-full rounded-xl object-contain ring-1 ring-black/5" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
          </a>
        )}
        {payment.status === "pending" ? (
          <>
            <button className="btn-primary w-full" disabled={approve.isPending} onClick={() => approve.mutate()}>{t("common.approve")}</button>
            <Field label={t("payments.reject_reason")}><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <button className="btn-danger w-full" disabled={!reason || reject.isPending} onClick={() => reject.mutate()}>{t("common.reject")}</button>
          </>
        ) : <div className="text-sm text-ink-muted">{payment.status}.</div>}
      </div>
    </Modal>
  );
}
