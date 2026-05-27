import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { tg } from "../lib/telegram";
import { useT } from "../lib/i18n";
import { Card, PageHeader, Spinner, Stat } from "../components/ui";

interface Reward {
  id: string; kind: string; is_used: boolean;
  expires_at?: string | null; created_at: string; note?: string | null;
}
interface ReferralData {
  code: string | null;
  link: string | null;
  counts: { pending: number; qualified: number; approved: number; rewarded: number; rejected: number; total: number };
  rewards: Reward[];
}

export default function Referrals() {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["my-referral"],
    queryFn: () => api.get<ReferralData>("/me/referral"),
  });
  if (isLoading || !data) return <Spinner />;

  const copy = async () => {
    if (!data.link) return;
    try { await navigator.clipboard.writeText(data.link); }
    catch { /* ignored */ }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  const share = () => {
    if (!data.link) return;
    const url = `https://t.me/share/url?url=${encodeURIComponent(data.link)}`;
    const w = tg(); if (w && (w as any).openTelegramLink) (w as any).openTelegramLink(url);
    else window.open(url, "_blank");
  };

  const rewardLabel = (k: string) => {
    if (k === "discount_next_month") return "−10% next month";
    if (k === "one_month_free") return "1 month free";
    if (k === "partner_status") return "🤝 Partner";
    return k;
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={t("refer.title")} back />

      <Card className="space-y-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-ink-muted">{t("refer.your_link")}</div>
          {data.link ? (
            <div className="mt-1 break-all rounded-xl bg-surface-subtle px-3 py-2.5 text-sm font-mono">{data.link}</div>
          ) : (
            <div className="text-sm text-ink-muted">{t("common.loading")}</div>
          )}
        </div>
        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={!data.link} onClick={copy}>{copied ? "✓ " + t("common.copied") : t("refer.copy")}</button>
          <button className="btn-ghost flex-1" disabled={!data.link} onClick={share}>{t("refer.share")}</button>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("refer.stats.invited")} value={data.counts.total} />
        <Stat label={t("refer.stats.pending")} value={data.counts.pending} />
        <Stat label={t("refer.stats.approved")} value={data.counts.approved} />
        <Stat label={t("refer.stats.rewarded")} value={data.counts.rewarded} />
      </div>

      <Card>
        <div className="mb-2 text-sm font-medium">{t("refer.rewards")}</div>
        {!data.rewards.length ? (
          <div className="py-6 text-center text-sm text-ink-muted">{t("refer.empty_rewards")}</div>
        ) : (
          <ul className="space-y-2">
            {data.rewards.map((r) => (
              <li key={r.id} className="flex items-center justify-between rounded-lg bg-surface-subtle px-3 py-2 text-sm">
                <span>{rewardLabel(r.kind)}{r.note ? <span className="ml-2 text-xs text-ink-muted">{r.note}</span> : null}</span>
                <span className={r.is_used ? "text-ink-muted" : "font-semibold text-green-600"}>{r.is_used ? "used" : "available"}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="mb-2 text-sm font-medium">{t("refer.rules")}</div>
        <ul className="space-y-1.5 text-sm text-ink-soft">
          <li>• {t("refer.rule.1")}</li>
          <li>• {t("refer.rule.2")}</li>
          <li>• {t("refer.rule.3")}</li>
          <li>• {t("refer.rule.4")}</li>
        </ul>
      </Card>
    </div>
  );
}
