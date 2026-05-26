import { useState } from "react";
import { authDev, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT, useI18n, LANGS, type Lang } from "../lib/i18n";
import { Field } from "../components/ui";

// Shown when running outside Telegram (dev) or when Telegram auth failed.
// In production inside Telegram, App.tsx authenticates automatically via initData.
export default function Login({ error }: { error?: string | null }) {
  const t = useT();
  const { lang, setLang } = useI18n();
  const setAuth = useAuth((s) => s.setAuth);
  const [scope, setScope] = useState("platform");
  const [tenantId, setTenantId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(error ?? null);

  async function devLogin() {
    setBusy(true);
    setErr(null);
    try {
      const res = await authDev(scope, {
        tenant_id: scope !== "platform" && tenantId ? tenantId : undefined,
        role: scope === "tenant_admin" ? "owner" : "client",
      });
      setAuth(res);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Dev login failed (is the API running?)");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-lg font-semibold tracking-tight">{t("login.title")}</div>
          <select className="rounded-lg bg-surface-subtle px-2 py-1 text-xs ring-1 ring-black/5" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </div>
        <p className="mb-5 text-sm text-ink-muted">{t("login.subtitle")}</p>

        {err && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}

        <div className="space-y-3">
          <Field label={t("login.as")}>
            <select className="input" value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="platform">{t("login.platform")}</option>
              <option value="tenant_admin">{t("login.tenant")}</option>
              <option value="client">{t("login.client")}</option>
            </select>
          </Field>
          {scope !== "platform" && (
            <Field label={t("login.tenant_id")}>
              <input className="input" value={tenantId} onChange={(e) => setTenantId(e.target.value)} placeholder="tenant uuid" />
            </Field>
          )}
          <button className="btn-primary w-full" onClick={devLogin} disabled={busy}>
            {busy ? t("login.signingin") : t("login.continue")}
          </button>
        </div>
      </div>
    </div>
  );
}
