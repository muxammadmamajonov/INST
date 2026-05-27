/**
 * /auth/telegram-callback — fallback handler when Telegram OAuth returns
 * via a redirect (instead of the popup → window.onTelegramAuth callback).
 *
 * Telegram appends the signed user fields to either the query string
 * or the URL hash (`#tgAuthResult=<base64-json>`). We accept both
 * shapes, POST the payload to /auth/telegram-web for HMAC verification,
 * then navigate to / once authenticated. On any error we send the user
 * back to /login with the message inline.
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, authTelegramWeb } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { Mark, Lockup } from "../components/Logo";

function parseHashTgAuth(): Record<string, any> | null {
  const hash = window.location.hash || "";
  const m = hash.match(/tgAuthResult=([^&]+)/);
  if (!m) return null;
  try {
    // Telegram base64-encodes a JSON object containing the user fields.
    const json = atob(decodeURIComponent(m[1]).replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function parseQueryTgAuth(): Record<string, any> | null {
  const q = new URLSearchParams(window.location.search);
  const out: Record<string, any> = {};
  for (const k of ["id", "first_name", "last_name", "username", "photo_url", "auth_date", "hash"]) {
    const v = q.get(k);
    if (v !== null) out[k] = v;
  }
  return out.id ? out : null;
}

export default function TelegramCallback() {
  const t = useT();
  const navigate = useNavigate();
  const setAuth = useAuth((s) => s.setAuth);
  const [error, setError] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const payload = parseHashTgAuth() ?? parseQueryTgAuth();
    if (!payload || !payload.id || !payload.hash) {
      setError(t("auth.no_account"));
      // Bounce back to /login after a beat so the user can re-try.
      window.setTimeout(() => navigate("/login", { replace: true }), 1200);
      return;
    }
    (async () => {
      try {
        const res = await authTelegramWeb({
          id: Number(payload.id),
          first_name: payload.first_name,
          last_name: payload.last_name,
          username: payload.username,
          photo_url: payload.photo_url,
          auth_date: Number(payload.auth_date),
          hash: String(payload.hash),
        });
        setAuth(res);
        navigate("/", { replace: true });
      } catch (e: any) {
        if (e instanceof ApiError && e.status === 403) {
          setError(t("auth.no_account"));
        } else {
          setError(e?.message || "Auth failed");
        }
        window.setTimeout(() => navigate("/login", { replace: true }), 1500);
      }
    })();
  }, [navigate, setAuth, t]);

  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center p-6"
      style={{ background: "var(--bg)" }}
    >
      <div className="pointer-events-none absolute -right-24 -top-16 opacity-[0.05]">
        <Mark size={360} color="var(--primary)" track="var(--ink-300)" />
      </div>
      <div className="relative w-full max-w-sm text-center">
        <div className="mb-6 flex justify-center">
          <Lockup size={20} />
        </div>
        {error ? (
          <>
            <div
              className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-xl"
              style={{ background: "rgba(220,70,55,0.12)", color: "var(--danger)" }}
            >
              ⚠
            </div>
            <div className="text-[15px] font-semibold tracking-tight">{error}</div>
          </>
        ) : (
          <>
            <div className="mx-auto mb-4 h-6 w-6 animate-spin rounded-full border-2 border-ink-muted/30 border-t-[color:var(--primary)]" />
            <div className="text-[13.5px] text-ink-500">{t("auth.signing_in")}</div>
          </>
        )}
      </div>
    </div>
  );
}
