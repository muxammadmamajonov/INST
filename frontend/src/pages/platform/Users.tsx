import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { datetime } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Card, Empty, PageHeader, Spinner, Toggle } from "../../components/ui";

interface BotUser {
  telegram_id: number; first_name?: string | null; last_name?: string | null;
  username?: string | null; phone?: string | null; language: string;
  last_seen_at?: string | null; created_at: string;
}
interface Page { items: BotUser[]; total: number; page: number; size: number }

export default function PlatformUsers() {
  const t = useT();
  const [q, setQ] = useState("");
  const [onlyNon, setOnlyNon] = useState(true);
  const { data, isLoading } = useQuery({
    queryKey: ["bot-users", q, onlyNon],
    queryFn: () => api.get<Page>(`/platform/users?q=${encodeURIComponent(q)}&only_non_tenant=${onlyNon}`),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader kicker={t("app.superadmin")} title={t("plusers.title")} back />
      <Card className="space-y-2">
        <input className="input" placeholder={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Toggle label={t("plusers.only_non_tenant")} checked={onlyNon} onChange={setOnlyNon} />
      </Card>

      {isLoading ? <Spinner /> : !data?.items.length ? <Empty text={t("common.empty")} /> : (
        <Card>
          <div className="mb-2 text-xs text-ink-muted">{data.total} {t("dash.total").toLowerCase()}</div>
          <ul className="divide-y divide-black/5">
            {data.items.map((u) => {
              const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || (u.username ? `@${u.username}` : `tg ${u.telegram_id}`);
              return (
                <li key={u.telegram_id} className="flex items-center gap-3 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent text-sm font-semibold">
                    {(u.first_name || u.username || "?")[0].toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{name}</div>
                    <div className="truncate text-xs text-ink-muted">
                      tg {u.telegram_id}{u.phone ? ` · ${u.phone}` : ""} · {u.language}
                    </div>
                  </div>
                  <span className="text-xs text-ink-muted">{datetime(u.last_seen_at || u.created_at)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
