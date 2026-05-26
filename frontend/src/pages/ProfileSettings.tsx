import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { Card, Field, PageHeader } from "../components/ui";

// Dedicated page (reached from Profile). Save is the page action (top-right),
// not crammed next to a single field.
export default function ProfileSettings() {
  const t = useT();
  const navigate = useNavigate();
  const { principal, setAuth } = useAuth();
  const [name, setName] = useState(principal?.name ?? "");

  const save = useMutation({
    mutationFn: () => api.patch<any>("/auth/me", { full_name: name.trim() }),
    onSuccess: (res) => { setAuth(res); navigate("/profile"); },
  });

  const dirty = name.trim() !== (principal?.name ?? "") && !!name.trim();

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader
        title={`${t("nav.profile")} ${t("nav.settings").toLowerCase()}`}
        back
        action={<button className="btn-primary" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "…" : t("common.save")}</button>}
      />

      <Card className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/10 text-3xl">👤</div>
          <div>
            <div className="text-sm text-ink-muted">{principal?.role || principal?.type}</div>
            {principal?.telegram_id ? <div className="text-xs text-ink-muted">Telegram ID · {principal.telegram_id}</div> : null}
          </div>
        </div>
        <Field label="Display name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
        </Field>
      </Card>
    </div>
  );
}
