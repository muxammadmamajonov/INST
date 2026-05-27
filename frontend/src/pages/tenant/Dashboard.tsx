import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { PageHeader, Spinner, Stat } from "../../components/ui";
import { ChartCard, Donut, GroupedBars, Trend, ValueBars } from "../../components/charts";
import OnboardingCard from "../../components/OnboardingCard";

interface Dash {
  today_expected: number; today_received: number;
  month_expected: number; month_received: number;
  overdue_amount: number; active_installments: number; closed_installments: number;
  total_outstanding: number; expected_profit: number; received_profit: number;
  pending_confirmations: number;
  collection_series: { month: string; amount: number }[];
}

export default function Dashboard() {
  const t = useT();
  const { data, isLoading, error } = useQuery({ queryKey: ["tenant-dashboard"], queryFn: () => api.get<Dash>("/tenant/dashboard") });
  if (isLoading) return <Spinner />;
  if (error || !data) return <div className="card p-6 text-sm text-ink-muted">{t("dash.couldnt_load")}</div>;

  return (
    <div className="space-y-4">
      <PageHeader title={t("page.dashboard")} />

      <OnboardingCard />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("dash.outstanding")} value={money(data.total_outstanding)} />
        <Stat label={t("status.overdue")} value={money(data.overdue_amount)} />
        <Stat label={t("dash.pending_payments")} value={data.pending_confirmations} />
        <Stat label={t("dash.active_installments")} value={data.active_installments} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title={t("dash.revenue")} hint={t("dash.revenue_hint")}>
          <GroupedBars data={[
            { name: t("status.active"), a: data.today_expected, b: data.today_received },
            { name: t("status.completed"), a: data.month_expected, b: data.month_received },
          ]} />
        </ChartCard>

        <ChartCard title={t("nav.installments")} hint={`${t("status.active")} / ${t("status.completed")}`}>
          <Donut data={[
            { name: t("status.active"),    value: data.active_installments, color: "#0a84ff" },
            { name: t("status.completed"), value: data.closed_installments, color: "#34c759" },
          ]} />
        </ChartCard>

        <ChartCard title={t("dash.revenue")} hint={t("nav.payments")}>
          <Trend data={data.collection_series} />
        </ChartCard>

        <ChartCard title={t("installments.markup")} hint={`${t("installments.principal")} → ${t("installments.total_payable")}`}>
          <ValueBars money data={[
            { name: t("status.pending"),   value: data.expected_profit, color: "#c7c7cc" },
            { name: t("status.completed"), value: data.received_profit, color: "#34c759" },
          ]} />
        </ChartCard>
      </div>
    </div>
  );
}
