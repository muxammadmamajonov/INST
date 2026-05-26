import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import { PageHeader, Spinner, Stat } from "../../components/ui";
import { ChartCard, Donut, GroupedBars, Trend, ValueBars } from "../../components/charts";

interface Dash {
  today_expected: number; today_received: number;
  month_expected: number; month_received: number;
  overdue_amount: number; active_installments: number; closed_installments: number;
  total_outstanding: number; expected_profit: number; received_profit: number;
  pending_confirmations: number;
  collection_series: { month: string; amount: number }[];
}

export default function Dashboard() {
  const { data, isLoading, error } = useQuery({ queryKey: ["tenant-dashboard"], queryFn: () => api.get<Dash>("/tenant/dashboard") });
  if (isLoading) return <Spinner />;
  if (error || !data) return <div className="card p-6 text-sm text-ink-muted">No active business selected. Create a bot via the constructor bot first.</div>;

  return (
    <div className="space-y-4">
      <PageHeader title="Dashboard" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Outstanding" value={money(data.total_outstanding)} />
        <Stat label="Overdue" value={money(data.overdue_amount)} />
        <Stat label="Pending confirmations" value={data.pending_confirmations} />
        <Stat label="Active installments" value={data.active_installments} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Expected vs received" hint="Today and this month">
          <GroupedBars data={[
            { name: "Today", a: data.today_expected, b: data.today_received },
            { name: "This month", a: data.month_expected, b: data.month_received },
          ]} />
        </ChartCard>

        <ChartCard title="Installments" hint="Active vs closed">
          <Donut data={[
            { name: "Active", value: data.active_installments, color: "#0a84ff" },
            { name: "Closed", value: data.closed_installments, color: "#34c759" },
          ]} />
        </ChartCard>

        <ChartCard title="Collected (last 6 months)" hint="Approved client payments">
          <Trend data={data.collection_series} />
        </ChartCard>

        <ChartCard title="Profit" hint="Expected vs received markup">
          <ValueBars money data={[
            { name: "Expected", value: data.expected_profit, color: "#c7c7cc" },
            { name: "Received", value: data.received_profit, color: "#34c759" },
          ]} />
        </ChartCard>
      </div>
    </div>
  );
}
