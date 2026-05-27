import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, fileUrl } from "../../lib/api";
import { datetime, money } from "../../lib/format";
import { useT } from "../../lib/i18n";
import type { Page, PlatformPayment } from "../../lib/types";
import { Badge, Empty, ErrorState, Field, Modal, PageHeader, RowCard, SectionLabel, Spinner } from "../../components/ui";
import { Icon } from "../../components/icons";

const STATUS_AVATAR: Record<string, { bg: string; color: string; icon: JSX.Element }> = {
  pending:  { bg: "rgba(212,162,58,0.18)", color: "#9c7416",            icon: <Icon.clock className="h-5 w-5" /> },
  approved: { bg: "rgba(74,154,114,0.16)", color: "var(--success)",     icon: <Icon.check className="h-5 w-5" /> },
  rejected: { bg: "rgba(220,70,55,0.14)",  color: "var(--danger)",      icon: <Icon.close className="h-5 w-5" /> },
};

export default function Payments() {
  const t = useT();
  const [status, setStatus] = useState("pending");
  const [active, setActive] = useState<PlatformPayment | null>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["platform-payments", status],
    queryFn: () => api.get<Page<PlatformPayment>>(`/platform/payments?status=${status}`),
  });

  const labelOf = (s: string) => s === "pending" ? t("status.pending")
    : s === "approved" ? t("status.completed")
    : s === "rejected" ? t("common.reject")
    : s;

  return (
    <div>
      <PageHeader kicker={t("app.superadmin")} title={t("payments.title")} />
      <div className="mb-4 flex gap-2">
        {["pending", "approved", "rejected"].map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              status === s ? "bg-ink-900 text-white" : "bg-surface text-ink-700 ring-1 ring-black/[0.06] hover:bg-surface-subtle"
            }`}
          >
            {labelOf(s)}
          </button>
        ))}
      </div>
      {isLoading ? <Spinner /> : error ? <ErrorState message={t("err.load_failed")} onRetry={() => refetch()} /> : !data?.items.length ? (
        <Empty text={t("payments.empty")} />
      ) : (
        <>
          <SectionLabel>{data.items.length} {t("dash.total").toLowerCase()}</SectionLabel>
          <div className="grid gap-2 lg:grid-cols-2">
            {data.items.map((p) => {
              const m = STATUS_AVATAR[p.status] ?? STATUS_AVATAR.pending;
              return (
                <RowCard
                  key={p.id}
                  onClick={() => setActive(p)}
                  avatar={
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{ background: m.bg, color: m.color }}
                    >
                      {m.icon}
                    </div>
                  }
                  title={money(p.approved_amount ?? p.declared_amount, p.currency)}
                  subtitle={`tg ${p.submitted_by_telegram_id ?? "—"} · ${datetime(p.created_at)}`}
                  meta={
                    <>
                      {p.receipt_file_id && <Icon.card className="h-4 w-4 text-ink-muted" />}
                      <Badge value={p.status} />
                    </>
                  }
                />
              );
            })}
          </div>
        </>
      )}
      {active && <ReviewModal payment={active} onClose={() => setActive(null)} />}
    </div>
  );
}

function ReviewModal({ payment, onClose }: { payment: PlatformPayment; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [amount, setAmount] = useState<number>(Number(payment.declared_amount ?? 0));
  const [reason, setReason] = useState("");
  const done = () => { qc.invalidateQueries({ queryKey: ["platform-payments"] }); onClose(); };
  const approve = useMutation({ mutationFn: () => api.post(`/platform/payments/${payment.id}/approve`, { amount }), onSuccess: done });
  const reject = useMutation({ mutationFn: () => api.post(`/platform/payments/${payment.id}/reject`, { reason }), onSuccess: done });

  return (
    <Modal open onClose={onClose} title={t("payments.review")}>
      <div className="space-y-3">
        {payment.receipt_file_id && (
          <a href={fileUrl(payment.receipt_file_id)} target="_blank" rel="noreferrer" className="block">
            <img src={fileUrl(payment.receipt_file_id)} alt="receipt" className="max-h-60 w-full rounded-xl object-contain ring-1 ring-black/5" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
            <span className="mt-1 block text-xs text-accent">{t("payments.receipt")}</span>
          </a>
        )}
        {payment.status === "pending" ? (
          <>
            <Field label={t("payments.approved_amount")}>
              <input type="number" className="input" value={amount} onChange={(e) => setAmount(+e.target.value)} />
            </Field>
            <button className="btn-primary w-full" disabled={!amount || approve.isPending} onClick={() => approve.mutate()}>{t("common.approve")}</button>
            <div className="pt-2">
              <Field label={t("payments.reject_reason")}>
                <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("tenants.reason")} />
              </Field>
              <button className="btn-danger mt-2 w-full" disabled={!reason || reject.isPending} onClick={() => reject.mutate()}>{t("common.reject")}</button>
            </div>
          </>
        ) : (
          <div className="text-sm text-ink-muted">{payment.status}.</div>
        )}
      </div>
    </Modal>
  );
}
