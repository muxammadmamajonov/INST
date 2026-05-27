/**
 * muddato.uz landing page + Telegram Login Widget entry point.
 *
 * Shown when:
 *   - user is on the public web (NOT inside Telegram Mini App)
 *   - and is NOT yet authenticated
 *
 * Includes the official Telegram Login Widget. The widget calls a global
 * `onTelegramAuth(user)` function with a signed payload; we POST it to
 * /auth/telegram-web for HMAC verification.
 *
 * Security:
 *  - Widget loads from telegram.org (whitelisted by CSP `script-src`).
 *  - Server verifies hash + auth_date freshness (5-min window).
 *  - We never trust client-side fields — server is authoritative.
 */
import { useEffect, useRef, useState } from "react";
import { authTelegramWeb, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";

// MuddatoBot's @username — must match the value set via @BotFather /setdomain.
const BOT_USERNAME = "MuddatoBot";

declare global {
  interface Window {
    onTelegramAuth?: (user: any) => void;
  }
}

export default function Landing() {
  const t = useT();
  const setAuth = useAuth((s) => s.setAuth);
  const widgetMountRef = useRef<HTMLDivElement>(null);
  const [authing, setAuthing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Expose the callback that the Telegram widget calls after the user
    // approves in the popup. Idempotent — safe to set multiple times.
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
      } catch (e: any) {
        if (e instanceof ApiError && e.status === 403) {
          setError(t("auth.no_account"));
        } else {
          setError(e?.message || "Auth failed");
        }
        setAuthing(false);
      }
    };

    // Inject the official widget. Recreating it on every mount keeps it
    // in sync with the DOM if React rehydrates.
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
    node.appendChild(s);

    return () => { window.onTelegramAuth = undefined; };
  }, [setAuth, t]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-surface to-surface-subtle">
      <main className="mx-auto max-w-5xl px-5 py-12 lg:py-20">
        {/* Hero */}
        <section className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-2xl">📦</div>
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">MuddatoBot</h1>
          <p className="mt-2 text-base text-ink-soft">{t("landing.tagline")}</p>
          <p className="mx-auto mt-4 max-w-xl text-sm text-ink-muted">
            {t("landing.subtitle")}
          </p>

          {/* Telegram Login Widget mount */}
          <div className="mt-7 flex flex-col items-center gap-3">
            {authing ? (
              <div className="rounded-xl bg-surface-subtle px-4 py-3 text-sm">{t("auth.signing_in")}</div>
            ) : (
              <div ref={widgetMountRef} aria-label={t("landing.cta_signin")} />
            )}
            {error && (
              <div className="max-w-md rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700 ring-1 ring-red-200">
                {error}
              </div>
            )}
            <a
              href={`https://t.me/${BOT_USERNAME}`}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-accent hover:underline"
            >
              {t("landing.cta_signup")} →
            </a>
          </div>
        </section>

        {/* Features */}
        <section className="mt-16 grid gap-4 sm:grid-cols-3">
          {[
            { e: "⏰", k: "feature1" },
            { e: "💳", k: "feature2" },
            { e: "📊", k: "feature3" },
          ].map(({ e, k }) => (
            <div key={k} className="card p-5">
              <div className="text-2xl">{e}</div>
              <div className="mt-2 font-semibold">{t(`landing.${k}.title`)}</div>
              <div className="mt-1 text-sm text-ink-soft">{t(`landing.${k}.body`)}</div>
            </div>
          ))}
        </section>

        {/* How to start */}
        <section className="mt-16">
          <h2 className="text-xl font-semibold">{t("landing.howto.title")}</h2>
          <ol className="mt-4 space-y-2">
            {[1, 2, 3, 4].map((n) => (
              <li key={n} className="flex items-start gap-3 rounded-xl bg-surface p-4 ring-1 ring-black/5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
                  {n}
                </span>
                <span className="text-sm text-ink-soft">{t(`landing.howto.step${n}`)}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Footer */}
        <footer className="mt-16 border-t border-black/5 pt-6 text-center text-xs text-ink-muted">
          © 2026 MuddatoBot · made for Uzbek SMBs
        </footer>
      </main>
    </div>
  );
}
