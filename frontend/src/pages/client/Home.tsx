import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { date, datetime, money } from "../../lib/format";
import { Badge, Card, Empty, PageHeader, Spinner, Stat } from "../../components/ui";

interface Overview {
  client: { full_name: string; phone?: string | null };
  installments: { id: string; label?: string | null; currency: string; total_payable: number; paid_amount: number; remaining_amount: number; status: string }[];
  next_payment: { amount: number; due_date: string } | null;
  payments: { amount: number; currency: string; status: string; created_at: string }[];
}

export default function Home() {
  const { data, isLoading } = useQuery({ queryKey: ["client-overview"], queryFn: () => api.get<Overview>("/client/overview") });
  if (isLoading || !data) return <Spinner />;

  return (
    <div className="space-y-4">
      <PageHeader title={`Hi, ${data.client.full_name}`} />

      {data.next_payment && (
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Next payment" value={money(data.next_payment.amount)} />
          <Stat label="Due date" value={date(data.next_payment.due_date)} />
        </div>
      )}

      <div>
        <div className="mb-2 text-sm font-medium text-ink-soft">My installments</div>
        {!data.installments.length ? <Empty text="No installments." /> : (
          <div className="space-y-2">
            {data.installments.map((i) => (
              <Card key={i.id}>
                <div className="flex items-center justify-between">
                  <div className="font-medium">{i.label || "Installment"}</div>
                  <Badge value={i.status} />
                </div>
                <div className="mt-1 text-xs text-ink-muted">
                  Remaining {money(i.remaining_amount, i.currency)} of {money(i.total_payable, i.currency)}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="mb-2 text-sm font-medium text-ink-soft">Recent payments</div>
        {!data.payments.length ? <Empty text="No payments yet." /> : (
          <div className="space-y-2">
            {data.payments.map((p, idx) => (
              <div key={idx} className="card flex items-center justify-between p-3 text-sm">
                <span>{money(p.amount, p.currency)}</span>
                <span className="text-xs text-ink-muted">{datetime(p.created_at)}</span>
                <Badge value={p.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-center text-xs text-ink-muted">To make a payment, use the buttons in the bot chat.</p>
    </div>
  );
}
