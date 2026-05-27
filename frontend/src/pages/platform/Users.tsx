import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { datetime } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Card, Empty, InitialAvatar, PageHeader, RowCard, SectionLabel, Spinner, Toggle } from "../../components/ui";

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
        <>
          <SectionLabel>{data.total} {t("dash.total").toLowerCase()}</SectionLabel>
          <div className="grid gap-2">
            {data.items.map((u) => {
              const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || (u.username ? `@${u.username}` : `tg ${u.telegram_id}`);
              return (
                <RowCard
                  key={u.telegram_id}
                  avatar={<InitialAvatar text={name} tone="ink" />}
                  title={name}
                  subtitle={`tg ${u.telegram_id}${u.phone ? ` · ${u.phone}` : ""} · ${u.language}`}
                  meta={<span className="font-mono text-[11px] text-ink-muted">{datetime(u.last_seen_at || u.created_at)}</span>}
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
