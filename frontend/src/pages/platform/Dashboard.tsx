import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import { ErrorState, PageHeader, Spinner, Stat } from "../../components/ui";
import { Segmented } from "../../components/Select";
import { ChartCard, Donut, Trend, ValueBars } from "../../components/charts";

interface Dash {
  tenants: { total: number; active: number; demo: number; suspended: number; blocked: number };
  ad_supported_tenants: number;
  ad_supported_end_clients: number;
  pending_platform_payments: number;
  approved_payments_this_month: number;
  mrr_estimate: number;
  active_installments: number;
  revenue_series: { month: string; amount: number }[];
}

export default function Dashboard() {
  const [months, setMonths] = useState("6");
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["platform-dashboard", months],
    queryFn: () => api.get<Dash>(`/platform/dashboard?months=${months}`),
  });

  if (isLoading) return <Spinner />;
  if (error || !data) return <><PageHeader title="Dashboard" /><ErrorState message="Couldn't load the dashboard." onRetry={() => refetch()} /></>;

  const statusData = [
    { name: "Active", value: data.tenants.active, color: "#34c759" },
    { name: "Demo", value: data.tenants.demo, color: "#0a84ff" },
    { name: "Suspended", value: data.tenants.suspended, color: "#ff9f0a" },
    { name: "Blocked", value: data.tenants.blocked, color: "#ff3b30" },
  ];
  const hasTenants = data.tenants.total > 0;

  return (
    <div className="space-y-4">
      <PageHeader title="Dashboard" />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="MRR estimate" value={money(data.mrr_estimate)} />
        <Stat label="Approved this month" value={money(data.approved_payments_this_month)} />
        <Stat label="Pending payments" value={data.pending_platform_payments} />
        <Stat label="Active installments" value={data.active_installments} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Tenants by status" hint={`${data.tenants.total} total`}>
          {hasTenants ? <Donut data={statusData} /> : <div className="py-10 text-center text-sm text-ink-muted">No tenants yet.</div>}
        </ChartCard>

        <ChartCard title="Revenue" hint="Approved platform payments">
          <div className="mb-2">
            <Segmented value={months} onChange={setMonths} options={[{ value: "3", label: "3M" }, { value: "6", label: "6M" }, { value: "12", label: "12M" }]} />
          </div>
          <Trend data={data.revenue_series} />
        </ChartCard>
      </div>

      <ChartCard title="Advertising reach">
        <ValueBars data={[
          { name: "Ad tenants", value: data.ad_supported_tenants, color: "#af52de" },
          { name: "Ad-reachable clients", value: data.ad_supported_end_clients, color: "#5ac8fa" },
        ]} />
      </ChartCard>
    </div>
  );
}
