import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import { useT } from "../../lib/i18n";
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
  const t = useT();
  const [months, setMonths] = useState("6");
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["platform-dashboard", months],
    queryFn: () => api.get<Dash>(`/platform/dashboard?months=${months}`),
  });

  if (isLoading) return <Spinner />;
  if (error || !data) return <><PageHeader title={t("page.dashboard")} /><ErrorState message={t("dash.couldnt_load")} onRetry={() => refetch()} /></>;

  const statusData = [
    { name: t("status.active"),    value: data.tenants.active,    color: "#4a9a72" },
    { name: t("status.demo"),      value: data.tenants.demo,      color: "#e07347" },
    { name: t("status.suspended"), value: data.tenants.suspended, color: "#d4a23a" },
    { name: t("status.blocked"),   value: data.tenants.blocked,   color: "#cf3f30" },
  ];
  const hasTenants = data.tenants.total > 0;

  return (
    <div className="space-y-4">
      <PageHeader title={t("page.dashboard")} />

      {/* Hero metric — MRR is the platform's North Star */}
      <Stat
        label={t("dash.mrr")}
        value={money(data.mrr_estimate)}
        sub={`${data.tenants.total} ${t("dash.total").toLowerCase()} · ${data.tenants.active} ${t("status.active").toLowerCase()}`}
        tone="hero"
      />

      <div className="grid grid-cols-3 gap-3">
        <Stat label={t("dash.approved_month")} value={money(data.approved_payments_this_month)} />
        <Stat label={t("dash.pending_payments")} value={data.pending_platform_payments} />
        <Stat label={t("dash.active_installments")} value={data.active_installments} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title={t("dash.tenants_by_status")} hint={`${data.tenants.total} ${t("dash.total").toLowerCase()}`}>
          {hasTenants ? <Donut data={statusData} /> : <div className="py-10 text-center text-sm text-ink-muted">{t("dash.no_tenants")}</div>}
        </ChartCard>

        <ChartCard title={t("dash.revenue")} hint={t("dash.revenue_hint")}>
          <div className="mb-2">
            <Segmented value={months} onChange={setMonths} options={[{ value: "3", label: "3M" }, { value: "6", label: "6M" }, { value: "12", label: "12M" }]} />
          </div>
          <Trend data={data.revenue_series} />
        </ChartCard>
      </div>

      <ChartCard title={t("dash.ad_reach")}>
        <ValueBars data={[
          { name: t("dash.ad_tenants"), value: data.ad_supported_tenants, color: "#e07347" },
          { name: t("dash.ad_clients"), value: data.ad_supported_end_clients, color: "#3a3d49" },
        ]} />
      </ChartCard>
    </div>
  );
}
