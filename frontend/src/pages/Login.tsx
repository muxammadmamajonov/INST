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
// New BotFather OAuth: the public client_id is the bot's numeric prefix.
// Safe to ship — only the client_secret stays server-side (Fly).
const TELEGRAM_CLIENT_ID = "8820628022";

declare global {
  interface Window {
    onTelegramAuth?: (user: any) => void;
  }
}

export default function Login({ error: initialError }: { error?: string | null }) {
  const t = useT();
  const { lang, setLang } = useI18n();
  const setAuth = useAuth((s) => s.setAuth);
  const accessToken = useAuth((s) => s.accessToken);
  const principal = useAuth((s) => s.principal);
  const navigate = useNavigate();
  const widgetMountRef = useRef<HTMLDivElement>(null);
  const [widgetLoaded, setWidgetLoaded] = useState(false);
  const [authing, setAuthing] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  // If we ever land on /login while already authenticated, just leave.
  // This catches the case where the Telegram popup callback ran async after
  // a router/effect boundary and the dashboard didn't take over by itself.
  useEffect(() => {
    if (accessToken && principal) {
      navigate("/", { replace: true });
    }
  }, [accessToken, principal, navigate]);

  // Refs keep the auth handler's closures fresh without re-running the
  // mount effect. `t` is a new function instance on every render, so we
  // can't list it as a dep — we'd thrash the script tag on every state
  // change and the widget iframe would never get to render.
  const tRef = useRef(t);
  const setAuthRef = useRef(setAuth);
  const navigateRef = useRef(navigate);
  tRef.current = t;
  setAuthRef.current = setAuth;
  navigateRef.current = navigate;

  // Mount the Telegram Login Widget exactly once. The widget script comes
  // from telegram.org; on load it inserts an <iframe> right after itself
  // inside our mount node. The widget calls window.onTelegramAuth(user)
  // after the user approves in the popup.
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
        setAuthRef.current(res);
        navigateRef.current("/");
      } catch (e: any) {
        if (e instanceof ApiError && e.status === 403) {
          setError(tRef.current("auth.no_account"));
        } else {
          setError(e?.message || "Auth failed");
        }
        setAuthing(false);
      }
    };

    const node = widgetMountRef.current;
    if (!node) return;
    // Don't wipe and re-inject if the widget is already there.
    if (node.querySelector("script[src*='telegram-login']") || node.querySelector(".tg-auth-button")) {
      setWidgetLoaded(true);
      return;
    }

    // Telegram's NEW OAuth flow (BotFather Native Login). The widget
    // script lives on oauth.telegram.org, is keyed by data-client-id, and
    // requires a sibling <button class="tg-auth-button"> that the script
    // upgrades into the live login button on load.
    const s = document.createElement("script");
    s.src = "https://oauth.telegram.org/js/telegram-login.js?5";
    s.async = true;
    s.setAttribute("data-client-id", TELEGRAM_CLIENT_ID);
    s.setAttribute("data-onauth", "onTelegramAuth(user)");
    s.setAttribute("data-request-access", "write");
    node.appendChild(s);

    const btn = document.createElement("button");
    btn.className = "tg-auth-button";
    btn.setAttribute("data-style", "shine");
    btn.textContent = "Sign In with Telegram";
    node.appendChild(btn);

    // Detect a stuck/blocked widget: if the button isn't upgraded into
    // the live OAuth one within 5 seconds, surface the fallback CTA.
    // Common causes: client_id wrong, Trusted Origins not whitelisted in
    // BotFather, ad-blocker.
    const widgetTimeout = window.setTimeout(() => {
      // The OAuth script either swaps the button or appends an iframe.
      if (node.querySelector("iframe") || (btn.dataset.upgraded === "true")) {
        setWidgetLoaded(true);
      }
    }, 5000);

    return () => {
      window.clearTimeout(widgetTimeout);
      // Intentionally do NOT clear window.onTelegramAuth or remove the
      // injected script — if React unmounts/remounts (StrictMode in dev,
      // route transitions), we want the existing widget iframe to remain
      // usable.
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
              <>
                <div
                  ref={widgetMountRef}
                  className="flex min-h-[48px] justify-center"
                  aria-label={t("land.hero.cta_signin")}
                />
                {/* Fallback / extra option — always visible so the user has a
                    way in even if the widget hasn't rendered yet or is blocked. */}
                <a
                  href={`https://t.me/${BOT_USERNAME}?start=login`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-black/[0.08] bg-white py-3 text-[13.5px] font-semibold text-ink-900 hover:bg-surface-subtle"
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white"
                    style={{ background: "#229ED9" }}
                  >
                    ✈
                  </span>
                  @{BOT_USERNAME} botda ochish
                </a>
                {!widgetLoaded && (
                  <div className="mt-2.5 text-center text-[11px] text-ink-muted">
                    Tugma ko'rinmadimi? Yuqoridagi @{BOT_USERNAME} ni bosing
                  </div>
                )}
              </>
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
