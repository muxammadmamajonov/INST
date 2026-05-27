/**
 * Activation checklist — surfaces on dashboard if any step is incomplete.
 * Reads the same data the dashboard already loads, no extra round-trips.
 *
 * Steps (tenant_admin surface):
 *   1. Create first client
 *   2. Create first installment
 *   3. Receive first payment
 *   4. Customize business name in settings
 *
 * Hidden once all four are done, or on a per-user dismiss (localStorage).
 */
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useT } from "../lib/i18n";
import { Card } from "./ui";
import { Icon } from "./icons";

interface OnboardingState {
  has_clients: boolean;
  has_installments: boolean;
  has_payments: boolean;
  has_business_name: boolean;
}

const DISMISS_KEY = "muddato-onboarding-dismissed";

export default function OnboardingCard() {
  const t = useT();
  const dismissed = typeof window !== "undefined" && window.localStorage.getItem(DISMISS_KEY) === "1";

  const { data } = useQuery({
    queryKey: ["onboarding-state"],
    queryFn: async () => {
      const [clients, insts, payments, settings] = await Promise.all([
        api.get<{ items?: any[]; total?: number }>("/tenant/clients?size=1").catch(() => null),
        api.get<{ items?: any[]; total?: number }>("/tenant/installments?size=1").catch(() => null),
        api.get<{ items?: any[]; total?: number }>("/tenant/payments?status=approved&size=1").catch(() => null),
        api.get<{ business_name?: string }>("/tenant/settings").catch(() => null),
      ]);
      const s: OnboardingState = {
        has_clients: !!(clients && (clients.total ?? clients.items?.length ?? 0) > 0),
        has_installments: !!(insts && (insts.total ?? insts.items?.length ?? 0) > 0),
        has_payments: !!(payments && (payments.total ?? payments.items?.length ?? 0) > 0),
        has_business_name: !!(settings && settings.business_name && settings.business_name.trim().length > 0),
      };
      return s;
    },
  });

  if (dismissed || !data) return null;
  const steps = [
    { ok: data.has_business_name, label: t("settings.business_name"), to: "/settings" },
    { ok: data.has_clients,        label: t("clients.title"),         to: "/clients" },
    { ok: data.has_installments,   label: t("installments.title"),    to: "/installments" },
    { ok: data.has_payments,       label: t("payments.title"),        to: "/payments" },
  ];
  const done = steps.filter((s) => s.ok).length;
  if (done === steps.length) return null;

  return (
    <Card className="mb-4 bg-accent/5 ring-accent/10">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold">{t("common.start")} 🚀</div>
          <div className="text-xs text-ink-muted">{done} / {steps.length}</div>
        </div>
        <button
          onClick={() => { window.localStorage.setItem(DISMISS_KEY, "1"); location.reload(); }}
          className="text-xs text-ink-muted hover:text-ink"
        >
          {t("common.close")}
        </button>
      </div>
      <ul className="space-y-1.5">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            <span className={`flex h-5 w-5 items-center justify-center rounded-full ${s.ok ? "bg-green-500 text-white" : "bg-surface-subtle text-ink-muted"}`}>
              {s.ok ? <Icon.check className="h-3.5 w-3.5" /> : <span className="text-[10px]">{i + 1}</span>}
            </span>
            <Link to={s.to} className={`${s.ok ? "text-ink-muted line-through" : "text-accent"}`}>
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
