import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { datetime } from "../../lib/format";
import { useT } from "../../lib/i18n";
import { Card, Empty, PageHeader, Spinner } from "../../components/ui";

interface AuditRow {
  id: string;
  action: string;
  actor_type: string;
  actor_id: string | null;
  tenant_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  old_values: any;
  new_values: any;
  created_at: string;
}
interface Page { items: AuditRow[]; total: number; page: number; size: number }

export default function Audit() {
  const t = useT();
  const [action, setAction] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["audit", action],
    queryFn: () => api.get<Page>(`/platform/audit${action ? `?action=${encodeURIComponent(action)}` : ""}`),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader kicker={t("app.superadmin")} title={t("feat.audit_log")} back />
      <Card>
        <input
          className="input"
          placeholder={t("common.search") + " (action prefix)"}
          value={action}
          onChange={(e) => setAction(e.target.value.trim())}
        />
      </Card>
      {isLoading ? <Spinner /> : !data?.items.length ? <Empty text={t("common.empty")} /> : (
        <Card>
          <div className="mb-2 text-xs text-ink-muted">{data.total} {t("dash.total").toLowerCase()}</div>
          <ul className="divide-y divide-black/5">
            {data.items.map((r) => (
              <li key={r.id} className="py-2.5 text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-xs">{r.action}</span>
                  <span className="shrink-0 text-xs text-ink-muted">{datetime(r.created_at)}</span>
                </div>
                <div className="mt-0.5 text-xs text-ink-muted">
                  {r.actor_type} {r.actor_id ?? ""} → {r.entity_type ?? ""} {r.entity_id ?? ""}
                </div>
                {(r.old_values || r.new_values) && (
                  <pre className="mt-1 overflow-x-auto rounded bg-surface-subtle p-2 text-[10px] text-ink-soft">
{JSON.stringify({ old: r.old_values, new: r.new_values }, null, 2)}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
