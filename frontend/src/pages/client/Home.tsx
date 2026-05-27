import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { date, datetime, money } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Badge, Empty, PageHeader, Spinner } from "../../components/ui";

interface Overview {
  client: { full_name: string; phone?: string | null };
  installments: { id: string; label?: string | null; currency: string; total_payable: number; paid_amount: number; remaining_amount: number; status: string }[];
  next_payment: { amount: number; due_date: string } | null;
  payments: { amount: number; currency: string; status: string; created_at: string }[];
}

export default function Home() {
  const t = useT();
  const { data, isLoading } = useQuery({ queryKey: ["client-overview"], queryFn: () => api.get<Overview>("/client/overview") });
  if (isLoading || !data) return <Spinner />;

  // Days until next payment (signed; negative = overdue)
  const nextDays = data.next_payment
    ? Math.ceil((new Date(data.next_payment.due_date).getTime() - Date.now()) / 86400000)
    : null;

  return (
    <div className="space-y-4">
      <PageHeader kicker={t("app.client")} title={t("client.greeting").replace("{name}", data.client.full_name)} />

      {/* Hero — the next payment is the most important thing on screen */}
      {data.next_payment && (
        <div
          className="rounded-xl2 p-5 text-white shadow-soft"
          style={{ background: "var(--primary)" }}
        >
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] opacity-85">
            {t("client.next_payment")}
          </div>
          <div className="mono mt-2 text-3xl font-medium tracking-tighter">
            {money(data.next_payment.amount)}
          </div>
          <div className="mt-1.5 text-[13px] font-medium opacity-90">
            {date(data.next_payment.due_date)}
            {nextDays !== null && (
              <span className="ml-2 opacity-80">
                {nextDays < 0
                  ? `· ${Math.abs(nextDays)} ${t("client.days_overdue")}`
                  : nextDays === 0
                  ? `· ${t("client.today")}`
                  : `· ${nextDays} ${t("client.days_left")}`}
              </span>
            )}
          </div>
          <div className="mt-3 text-[12px] opacity-80">
            {t("client.pay_via_bot")}
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          {t("client.my_installments")}
        </div>
        {!data.installments.length ? <Empty text={t("client.no_installments")} /> : (
          <div className="space-y-2">
            {data.installments.map((i) => {
              const progress = i.total_payable > 0
                ? Math.min(100, Math.round((i.paid_amount / i.total_payable) * 100))
                : 0;
              return (
                <div key={i.id} className="card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate text-[14px] font-semibold tracking-tight">
                      {i.label || t("client.installment")}
                    </div>
                    <Badge value={i.status} />
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${progress}%`, background: "var(--primary)" }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11.5px]">
                    <span className="font-mono text-ink-700">
                      {money(i.paid_amount, i.currency)} / {money(i.total_payable, i.currency)}
                    </span>
                    <span className="text-ink-muted">{progress}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          {t("client.recent_payments")}
        </div>
        {!data.payments.length ? <Empty text={t("client.no_payments")} /> : (
          <div className="space-y-2">
            {data.payments.map((p, idx) => (
              <div key={idx} className="card flex items-center justify-between gap-2 p-3 text-sm">
                <span className="mono font-medium">{money(p.amount, p.currency)}</span>
                <span className="text-xs text-ink-muted">{datetime(p.created_at)}</span>
                <Badge value={p.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-center text-xs text-ink-muted">{t("client.payment_hint")}</p>
    </div>
  );
}
