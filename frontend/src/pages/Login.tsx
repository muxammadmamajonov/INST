/**
 * /login — split-screen sign-in matching the v4 design.
 *
 * Left:  dark brand panel with the headline + social proof (desktop only).
 * Right: actual sign-in. Primary action is the Telegram Login Widget
 *        (rendered inline from telegram.org). Secondary action is a fallback
 *        link that opens @MuddatoBot directly — useful if the widget fails
 *        to render (bad domain in BotFather, ad-blocker, etc.).
 *
 * The dev role-switcher (used to be the whole login form) is gated behind
 * `isLocalhost()` so it only shows up on localhost during development.
 * Production users never see it.
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authDev, ApiError, authTelegramWeb } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT, useI18n, LANGS, type Lang } from "../lib/i18n";
import { isLocalhost } from "../lib/telegram";
import { Field } from "../components/ui";
import { Lockup, Mark } from "../components/Logo";
import { Dropdown } from "../components/Dropdown";
import Select from "../components/Select";

const BOT_USERNAME = "MuddatoBot";

declare global {
  interface Window {
    onTelegramAuth?: (user: any) => void;
  }
}

export default function Login({ error: initialError }: { error?: string | null }) {
  const t = useT();
  const { lang, setLang } = useI18n();
  const setAuth = useAuth((s) => s.setAuth);
  const navigate = useNavigate();
  const widgetMountRef = useRef<HTMLDivElement>(null);
  const [widgetLoaded, setWidgetLoaded] = useState(false);
  const [authing, setAuthing] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  // Mount the Telegram Login Widget. The widget calls `onTelegramAuth(user)`
  // globally after the user approves in the popup; we POST that signed payload
  // to /auth/telegram-web for HMAC verification.
  useEffect(() => {
    window.onTelegramAuth = async (user: any) => {
      setAuthing(true);
      setError(null);
      try {
        const res = await authTelegramWeb({
          id: Number(user.id),
          first_name: user.first_name,
          last_name: user.last_name,
          username: user.username,
          photo_url: user.photo_url,
          auth_date: Number(user.auth_date),
          hash: String(user.hash),
        });
        setAuth(res);
        navigate("/");
      } catch (e: any) {
        if (e instanceof ApiError && e.status === 403) {
          setError(t("auth.no_account"));
        } else {
          setError(e?.message || "Auth failed");
        }
        setAuthing(false);
      }
    };

    const node = widgetMountRef.current;
    if (!node) return;
    node.innerHTML = "";
    const s = document.createElement("script");
    s.src = "https://telegram.org/js/telegram-widget.js?22";
    s.async = true;
    s.setAttribute("data-telegram-login", BOT_USERNAME);
    s.setAttribute("data-size", "large");
    s.setAttribute("data-radius", "12");
    s.setAttribute("data-onauth", "onTelegramAuth(user)");
    s.setAttribute("data-request-access", "write");
    s.onload = () => setWidgetLoaded(true);
    node.appendChild(s);

    // Detect a stuck/blocked widget: if no iframe appears in 4 seconds, surface
    // a fallback message + direct bot link. The most common cause is the
    // BotFather domain not matching the page origin.
    const widgetTimeout = window.setTimeout(() => {
      if (!node.querySelector("iframe")) setWidgetLoaded(false);
    }, 4000);

    return () => {
      window.clearTimeout(widgetTimeout);
      window.onTelegramAuth = undefined;
    };
  }, [setAuth, t, navigate]);

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]" style={{ background: "var(--bg)" }}>
      {/* ============== LEFT: brand panel (desktop only) ============== */}
      <div
        className="relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between lg:p-16"
        style={{ background: "var(--ink-900)" }}
      >
        <div className="pointer-events-none absolute -right-32 -top-32 opacity-[0.08]">
          <Mark size={520} color="var(--primary)" track="rgba(255,255,255,0.1)" />
        </div>
        <div className="relative">
          <Lockup size={24} color="#fff" markColor="var(--primary)" track="rgba(255,255,255,0.16)" />
        </div>
        <div className="relative">
          <h1 className="text-5xl font-semibold leading-[1.05] tracking-tighter md:text-[54px]">
            Sotuvni muddatga{" "}
            <span style={{ color: "var(--primary)" }}>bo'lib oling.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-white/70 md:text-[17px]">
            Telegram orqali ishlaydigan nasiya boshqaruv platformasi. Mijoz, mahsulot,
            to'lovlar — bitta botda. Sozlash 3 daqiqada.
          </p>
          <div className="mt-9 flex gap-6 text-xs text-white/55">
            {[
              { v: "42", l: "biznes Muddato'da" },
              { v: "2 416", l: "faol mijozlar" },
              { v: "3.2B", l: "UZS aylanma / oy" },
            ].map((s) => (
              <div key={s.l}>
                <div className="mono text-[22px] font-medium tracking-tight text-white">{s.v}</div>
                <div className="mt-0.5">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative font-mono text-[11px] tracking-wider text-white/40">
          @MuddatoBot · t.me/muddatobot
        </div>
      </div>

      {/* ============== RIGHT: form panel ============== */}
      <div className="flex flex-col items-center justify-center p-6 md:p-12">
        {/* Mobile-only logo (the left panel is hidden on small screens) */}
        <div className="mb-6 flex w-full max-w-md items-center justify-between lg:hidden">
          <Lockup size={20} />
          <Dropdown<Lang>
            value={lang}
            onChange={setLang}
            options={LANGS.map((l) => ({ value: l.code, label: l.label }))}
            size="sm"
            align="end"
            ariaLabel="language"
            buttonClassName="!w-auto !px-2.5"
          />
        </div>

        <div className="w-full max-w-md">
          <div className="hidden justify-end lg:flex">
            <Dropdown<Lang>
              value={lang}
              onChange={setLang}
              options={LANGS.map((l) => ({ value: l.code, label: l.label }))}
              size="sm"
              align="end"
              ariaLabel="language"
              buttonClassName="!w-auto !px-2.5"
            />
          </div>

          <div className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500">
            Welcome
          </div>
          <h2 className="mt-2 text-3xl font-semibold leading-tight tracking-tighter md:text-4xl">
            {t("login.title")}
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-500">
            {t("login.subtitle")}
          </p>

          {error && (
            <div className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
              {error}
            </div>
          )}

          {/* Primary action: Telegram Login Widget */}
          <div className="mt-7">
            {authing ? (
              <div className="rounded-xl bg-surface-subtle px-4 py-3 text-center text-sm">
                {t("auth.signing_in")}
              </div>
            ) : (
              <div
                ref={widgetMountRef}
                className="flex justify-center"
                aria-label={t("land.hero.cta_signin")}
              />
            )}

            {/* Fallback if the widget refuses to render — most common cause is
                the domain not matching the one set in BotFather. */}
            {!widgetLoaded && !authing && (
              <a
                href={`https://t.me/${BOT_USERNAME}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 block w-full rounded-xl border border-black/[0.08] bg-white py-3 text-center text-[13.5px] font-semibold text-ink-900"
              >
                @{BOT_USERNAME} botda kirish →
              </a>
            )}
          </div>

          <div className="mt-6 text-center text-[12px] text-ink-500">
            Akkauntingiz yo'qmi?{" "}
            <a
              href={`https://t.me/${BOT_USERNAME}`}
              target="_blank"
              rel="noreferrer"
              className="font-semibold"
              style={{ color: "var(--primary)" }}
            >
              Demo bot ishga tushiring →
            </a>
          </div>

          {/* Localhost-only developer form. Production users never see this. */}
          {isLocalhost() && <DevForm />}

          <div className="mt-8 text-center font-mono text-[11px] tracking-wider text-ink-muted">
            muddato.uz · @MuddatoBot
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============== Dev-only role-switcher form (localhost) ============== */
function DevForm() {
  const t = useT();
  const setAuth = useAuth((s) => s.setAuth);
  const [scope, setScope] = useState("platform");
  const [tenantId, setTenantId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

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
      setErr(e instanceof ApiError ? e.message : "Dev login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 rounded-2xl border border-dashed border-black/[0.12] p-4">
      <div className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-500">
        Dev login (localhost only)
      </div>
      {err && (
        <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>
      )}
      <div className="space-y-2.5">
        <Field label={t("login.as")}>
          <Select
            value={scope}
            onChange={setScope}
            options={[
              { value: "platform", label: t("login.platform") },
              { value: "tenant_admin", label: t("login.tenant") },
              { value: "client", label: t("login.client") },
            ]}
          />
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
  );
}
