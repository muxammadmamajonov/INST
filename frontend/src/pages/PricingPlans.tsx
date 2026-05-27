/**
 * Read-only pricing page (tenant or platform admin can view).
 * Designed to look the same on phone / tablet / desktop — same UI rules
 * everywhere, no platform-specific styling.
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useT } from "../lib/i18n";
import { Card, PageHeader, Spinner } from "../components/ui";

interface Plan {
  id: string;
  name: string;
  slug: string;
  price: number;
  currency: string;
  billing_period_days: number;
  description: string | null;
  client_limit: number | null;
  product_limit: number | null;
  active_installment_limit: number | null;
  admin_limit: number | null;
  storage_limit_mb: number | null;
  broadcast_enabled: boolean;
  platform_ads_enabled: boolean;
  is_active: boolean;
  features: Record<string, boolean | string | null> | null;
  sort_order: number;
}

interface MyPlan {
  plan: { id: string; slug: string; name: string } | null;
  features: Record<string, any>;
}

const SHOWN_SLUGS = ["demo", "starter", "business", "pro"];

export default function PricingPlans() {
  const t = useT();
  const plans = useQuery({
    queryKey: ["pricing-plans"],
    queryFn: () => api.get<Plan[]>("/platform/plans"),
  });
  const mine = useQuery({
    queryKey: ["my-plan"],
    queryFn: () => api.get<MyPlan>("/me/plan"),
  });

  if (plans.isLoading) return <Spinner />;
  const tiers = (plans.data ?? [])
    .filter((p) => SHOWN_SLUGS.includes(p.slug) && p.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);

  const currentSlug = mine.data?.plan?.slug ?? null;
  const popular = "business";

  const fmt = (v: number | null) => (v === null ? t("tier.unlimited") : new Intl.NumberFormat().format(v));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title={t("plans.title")} back />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiers.map((p) => {
          const isCurrent = p.slug === currentSlug;
          const isPopular = p.slug === popular;
          const feats = (p.features ?? {}) as Record<string, any>;

          const lines = [
            { k: t("feat.clients"),       v: fmt(p.client_limit) },
            { k: t("feat.installments"),  v: fmt(p.active_installment_limit) },
            { k: t("feat.products"),      v: fmt(p.product_limit) },
            { k: t("feat.admins"),        v: fmt(p.admin_limit) },
            { k: t("feat.storage"),       v: p.storage_limit_mb === null ? t("tier.unlimited") : `${p.storage_limit_mb} MB` },
            { k: t("feat.broadcasts"),    v: p.broadcast_enabled ? "✓" : "—" },
            { k: t("feat.platform_ads"),  v: p.platform_ads_enabled ? t("feat.platform_ads") : "—", muted: !p.platform_ads_enabled },
            { k: t("feat.exports"),       v: feats.exports === "full" ? "✓" : feats.exports === "basic" ? t("status.active").toLowerCase() : "—" },
            { k: t("feat.contract_pdf"),  v: feats.contract_pdf ? "✓" : "—" },
            { k: t("feat.custom_templates"), v: feats.custom_templates ? "✓" : "—" },
            { k: t("feat.risk_scoring"),  v: feats.risk_scoring === "full" ? "✓" : feats.risk_scoring === "basic" ? t("status.active").toLowerCase() : "—" },
            { k: t("feat.audit_log"),     v: feats.audit_log ? "✓" : "—" },
            { k: t("feat.ai_assistant"),  v: feats.ai_assistant ? "✓" : "—" },
            { k: t("feat.multi_branch"),  v: feats.multi_branch ? "✓" : "—" },
            { k: t("feat.priority_support"), v: feats.priority_support ? "✓" : "—" },
          ];

          return (
            <div
              key={p.id}
              className={`card flex flex-col p-5 transition ${
                isCurrent ? "ring-2 ring-accent" : isPopular ? "ring-1 ring-ink/10" : "ring-1 ring-black/5"
              }`}
            >
              <div className="mb-3 flex items-start justify-between">
                <div>
                  <div className="text-base font-semibold">{p.name}</div>
                  <div className="text-xs text-ink-muted">{p.description}</div>
                </div>
                {isCurrent && (
                  <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-accent">
                    {t("tier.current")}
                  </span>
                )}
                {!isCurrent && isPopular && (
                  <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-ink-soft">
                    {t("tier.popular")}
                  </span>
                )}
              </div>

              <div className="mb-4">
                <div className="text-3xl font-bold tabular-nums">
                  {p.price > 0 ? new Intl.NumberFormat().format(p.price) : t("common.none")}
                </div>
                <div className="text-xs text-ink-muted">
                  {p.price > 0 ? `${p.currency} / ${p.billing_period_days} ${t("plans.billing_period").toLowerCase().split(" ")[0]}` : `${p.billing_period_days} ${t("plans.demo_days").toLowerCase().split(" ")[0]}`}
                </div>
              </div>

              <ul className="space-y-1.5 text-sm">
                {lines.map((l, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-2">
                    <span className={l.muted ? "text-ink-muted" : "text-ink-soft"}>{l.k}</span>
                    <span className={`tabular-nums ${l.v === "—" ? "text-ink-muted" : "font-medium text-ink"}`}>{l.v}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <p className="text-center text-xs text-ink-muted">
        {t("tier.includes")} · UZS · 30 {t("plans.billing_period").toLowerCase().split(" ")[0]}
      </p>
    </div>
  );
}
