/**
 * Platform Overview — v4 layout.
 *
 * Top: PageHeader (kicker + title + subtitle).
 * Optional crash alert banner (if client_errors_24h > 0).
 * 4 StatCards (MRR / approved month / pending / active installments).
 * 2-col chart row: revenue trend (60%) + tenants donut (40%).
 * 2-col bottom row: dark "Awaiting approval" card + Ad reach card.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { money, moneyNum } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { ErrorState, PageHeader, Spinner, Stat } from "../../components/ui";
import { Segmented } from "../../components/Select";
import { ChartCard, Donut, Trend } from "../../components/charts";

interface Dash {
  tenants: { total: number; active: number; demo: number; suspended: number; blocked: number };
  ad_supported_tenants: number;
  ad_supported_end_clients: number;
  pending_platform_payments: number;
  approved_payments_this_month: number;
  mrr_estimate: number;
  active_installments: number;
  revenue_series: { month: string; amount: number }[];
  client_errors_24h?: number;
}

export default function Dashboard() {
  const t = useT();
  const navigate = useNavigate();
  const [months, setMonths] = useState("6");
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["platform-dashboard", months],
    queryFn: () => api.get<Dash>(`/platform/dashboard?months=${months}`),
  });

  if (isLoading) return <Spinner />;
  if (error || !data) {
    return (
      <>
        <PageHeader kicker={t("app.superadmin")} title={t("page.dashboard")} />
        <ErrorState message={t("dash.couldnt_load")} onRetry={() => refetch()} />
      </>
    );
  }

  const statusData = [
    { name: t("status.active"),    value: data.tenants.active,    color: "#4a9a72" },
    { name: t("status.demo"),      value: data.tenants.demo,      color: "#e07347" },
    { name: t("status.suspended"), value: data.tenants.suspended, color: "#d4a23a" },
    { name: t("status.blocked"),   value: data.tenants.blocked,   color: "#cf3f30" },
  ];
  const hasTenants = data.tenants.total > 0;
  const errors24h = data.client_errors_24h ?? 0;

  return (
    <div className="space-y-4">
      <PageHeader
        kicker={`${t("app.superadmin")} · ${t("page.dashboard")}`}
        title={t("page.dashboard")}
        subtitle={`${data.tenants.total} ${t("dash.total").toLowerCase()} · ${data.active_installments} ${t("dash.active_installments").toLowerCase()}`}
      />

      {errors24h > 0 && (
        <a
          href="/audit?action=client_error"
          className="flex items-center justify-between rounded-xl2 px-4 py-3 ring-1 ring-inset"
          style={{ background: "rgba(207,63,48,0.06)", color: "var(--danger)", borderColor: "rgba(207,63,48,0.2)" }}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl text-base" style={{ background: "rgba(207,63,48,0.12)" }}>⚠</div>
            <div>
              <div className="text-[13.5px] font-semibold">{t("dash.client_errors_title")}</div>
              <div className="text-[11.5px] opacity-80">{t("dash.client_errors_hint", { n: errors24h })}</div>
            </div>
          </div>
          <div className="font-mono text-base font-semibold">{errors24h}</div>
        </a>
      )}

      {/* 4-stat row (v4 design row 1) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label={t("dash.mrr")}
          value={moneyNum(data.mrr_estimate)}
          currency="UZS"
          sub={`${data.tenants.active} ${t("status.active").toLowerCase()}`}
          toneColor="var(--primary)"
        />
        <Stat
          label={t("dash.approved_month")}
          value={moneyNum(data.approved_payments_this_month)}
          currency="UZS"
          sub={t("dash.revenue_hint")}
          toneColor="var(--success)"
        />
        <Stat
          label={t("dash.pending_payments")}
          value={data.pending_platform_payments}
          sub={t("payments.review")}
          toneColor="var(--warn)"
        />
        <Stat
          label={t("dash.active_installments")}
          value={data.active_installments}
          sub={t("status.active").toLowerCase()}
          toneColor="var(--ink-900)"
        />
      </div>

      {/* Revenue trend (60%) + Tenants donut (40%) */}
      <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <ChartCard
          title={t("dash.revenue")}
          hint={t("dash.revenue_hint")}
          action={
            <Segmented
              value={months}
              onChange={setMonths}
              options={[{ value: "3", label: "3M" }, { value: "6", label: "6M" }, { value: "12", label: "12M" }]}
            />
          }
        >
          <Trend data={data.revenue_series} />
        </ChartCard>

        <ChartCard
          title={t("dash.tenants_by_status")}
          hint={`${data.tenants.total} ${t("dash.total").toLowerCase()}`}
        >
          {hasTenants ? (
            <Donut data={statusData} />
          ) : (
            <div className="py-10 text-center text-sm text-ink-muted">{t("dash.no_tenants")}</div>
          )}
        </ChartCard>
      </div>

      {/* Dark "Awaiting approval" + Ad reach */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div
          className="flex items-center justify-between gap-3 rounded-xl2 px-6 py-5 text-white"
          style={{ background: "var(--ink-900)" }}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] opacity-60">
              {t("payments.review")}
            </div>
            <div className="mt-1.5 truncate text-xl font-semibold tracking-tight">
              {data.pending_platform_payments} {t("dash.pending_payments").toLowerCase()}
            </div>
          </div>
          <button
            onClick={() => navigate("/payments")}
            className="shrink-0 rounded-xl px-4 py-2.5 text-[12.5px] font-semibold text-white"
            style={{ background: "var(--primary)" }}
          >
            {t("common.view")} →
          </button>
        </div>

        <div className="card p-5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
            {t("dash.ad_reach")}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-4">
            <div>
              <div className="text-[11px] text-ink-muted">{t("dash.ad_tenants")}</div>
              <div className="mono mt-1 text-2xl font-medium tracking-tighter">
                {data.ad_supported_tenants}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-ink-muted">{t("dash.ad_clients")}</div>
              <div className="mono mt-1 text-2xl font-medium tracking-tighter">
                {data.ad_supported_end_clients}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
