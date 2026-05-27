/**
 * Tenant (business owner) Overview — v4 layout.
 *
 * Top: kicker + title + subtitle.
 * 4 StatCards (outstanding / overdue / today expected / pending approvals).
 * 2-col chart row: revenue trend (60%) + installments donut (40%).
 * 2-col bottom: recent activity hint + onboarding checklist.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { money, moneyNum } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { PageHeader, Spinner, Stat } from "../../components/ui";
import { ChartCard, Donut, GroupedBars, Trend } from "../../components/charts";
import OnboardingCard from "../../components/OnboardingCard";

interface Dash {
  today_expected: number;
  today_received: number;
  month_expected: number;
  month_received: number;
  overdue_amount: number;
  active_installments: number;
  closed_installments: number;
  total_outstanding: number;
  expected_profit: number;
  received_profit: number;
  pending_confirmations: number;
  collection_series: { month: string; amount: number }[];
}

export default function Dashboard() {
  const t = useT();
  const { data, isLoading, error } = useQuery({
    queryKey: ["tenant-dashboard"],
    queryFn: () => api.get<Dash>("/tenant/dashboard"),
  });

  if (isLoading) return <Spinner />;
  if (error || !data) {
    const msg = (error as any)?.message ?? t("dash.couldnt_load");
    return (
      <div className="card mx-auto max-w-md p-6 text-center text-sm">
        <div className="mb-2 text-2xl">⚠</div>
        <div className="font-semibold tracking-tight">{t("dash.couldnt_load")}</div>
        <div className="mt-1.5 text-xs text-ink-muted">{msg}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        kicker={`${t("app.business")} · ${t("page.dashboard")}`}
        title={t("page.dashboard")}
        subtitle={`${data.active_installments} ${t("dash.active_installments").toLowerCase()}`}
      />

      <OnboardingCard />

      {/* 4-stat row matching the design */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label={t("dash.outstanding")}
          value={moneyNum(data.total_outstanding)}
          currency="UZS"
          sub={`${data.active_installments} ${t("dash.active_installments").toLowerCase()}`}
          toneColor="var(--ink-900)"
        />
        <Stat
          label={t("status.overdue")}
          value={moneyNum(data.overdue_amount)}
          currency="UZS"
          sub={t("status.overdue").toLowerCase()}
          toneColor="var(--primary)"
        />
        <Stat
          label={t("dash.today_expected")}
          value={moneyNum(data.today_expected)}
          currency="UZS"
          sub={`${t("dash.today_received").toLowerCase()}: ${money(data.today_received)}`}
          toneColor="var(--warn)"
        />
        <Stat
          label={t("dash.pending_payments")}
          value={data.pending_confirmations}
          sub={t("payments.review")}
          toneColor="var(--success)"
        />
      </div>

      {/* Revenue (60%) + Installments donut (40%) */}
      <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <ChartCard
          title={t("dash.revenue")}
          hint={t("dash.revenue_hint")}
        >
          <GroupedBars
            data={[
              { name: t("dash.today_expected"), a: data.today_expected, b: data.today_received },
              { name: t("dash.month_expected"), a: data.month_expected, b: data.month_received },
            ]}
          />
        </ChartCard>

        <ChartCard
          title={t("nav.installments")}
          hint={`${data.active_installments} ${t("status.active").toLowerCase()} · ${data.closed_installments} ${t("status.completed").toLowerCase()}`}
        >
          <Donut
            data={[
              { name: t("status.active"),    value: data.active_installments, color: "#e07347" },
              { name: t("status.completed"), value: data.closed_installments, color: "#4a9a72" },
            ]}
          />
        </ChartCard>
      </div>

      {/* Collection trend (full width) + markup snapshot */}
      <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <ChartCard
          title={t("dash.revenue")}
          hint={t("nav.payments")}
        >
          <Trend data={data.collection_series} />
        </ChartCard>

        <div className="card p-5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
            {t("installments.markup")}
          </div>
          <div className="mt-3 space-y-2.5">
            <div>
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-ink-muted">{t("status.pending")}</span>
                <span className="mono font-medium">{money(data.expected_profit)} UZS</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-subtle">
                <div className="h-full rounded-full" style={{ width: "100%", background: "var(--ink-300)" }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-ink-muted">{t("status.completed")}</span>
                <span className="mono font-medium">{money(data.received_profit)} UZS</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, data.expected_profit > 0 ? (data.received_profit / data.expected_profit) * 100 : 0)}%`,
                    background: "var(--success)",
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
