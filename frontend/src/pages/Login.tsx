import { useState } from "react";
import { authDev, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT, useI18n, LANGS, type Lang } from "../lib/i18n";
import { Field } from "../components/ui";
import { Lockup, Mark } from "../components/Logo";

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
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden p-5"
      style={{ background: "var(--bg)" }}
    >
      {/* Subtle brand watermark */}
      <div className="pointer-events-none absolute -right-32 -top-24 opacity-[0.05]">
        <Mark size={480} color="var(--primary)" track="var(--ink-300)" />
      </div>
      <div className="pointer-events-none absolute -bottom-32 -left-20 opacity-[0.04]">
        <Mark size={360} color="var(--primary)" track="var(--ink-300)" />
      </div>

      <div className="relative w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center gap-2">
          <Lockup size={26} />
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500">
            Boshqaruv paneli
          </div>
        </div>

        <div className="rounded-3xl bg-white p-7 shadow-soft ring-1 ring-black/[0.04]">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <div className="text-[22px] font-semibold leading-tight tracking-tight">
                {t("login.title")}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-ink-500">{t("login.subtitle")}</p>
            </div>
            <select
              className="shrink-0 rounded-lg bg-surface-subtle px-2 py-1.5 text-xs font-medium ring-1 ring-black/5"
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          {err && (
            <div className="mb-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700 ring-1 ring-red-200">
              {err}
            </div>
          )}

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
                <input
                  className="input"
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  placeholder="tenant uuid"
                />
              </Field>
            )}
            <button className="btn-primary w-full" onClick={devLogin} disabled={busy}>
              {busy ? t("login.signingin") : t("login.continue")}
            </button>
          </div>
        </div>

        <div className="mt-5 text-center font-mono text-[11px] tracking-wider text-ink-500">
          muddato.uz · @MuddatoBot
        </div>
      </div>
    </div>
  );
}
