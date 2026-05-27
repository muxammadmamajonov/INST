/**
 * Telegram Mini App fallback when auto-auth fails. Real error screen — not
 * the dev login form. Most common cause is the Telegram account not being
 * linked to any platform user / tenant admin / client record.
 */
import { useT } from "../lib/i18n";
import { Lockup, Mark } from "../components/Logo";

const BOT_USERNAME = "MuddatoBot";

export default function TelegramAuthError({ error }: { error?: string | null }) {
  const t = useT();
  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-6"
      style={{ background: "var(--bg)" }}
    >
      <div className="pointer-events-none absolute -right-24 -top-16 opacity-[0.05]">
        <Mark size={360} color="var(--primary)" track="var(--ink-300)" />
      </div>
      <div className="relative w-full max-w-sm text-center">
        <div className="mb-6 flex justify-center">
          <Lockup size={22} />
        </div>
        <div
          className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl text-2xl"
          style={{ background: "var(--primary-soft)" }}
        >
          🔒
        </div>
        <h1 className="text-[22px] font-semibold leading-tight tracking-tight">
          {t("auth.no_account")}
        </h1>
        {error && (
          <div
            className="mt-4 rounded-xl px-3.5 py-2.5 text-[12px]"
            style={{ background: "rgba(207,63,48,0.08)", color: "var(--danger)" }}
          >
            {error}
          </div>
        )}
        <div className="mt-7 flex flex-col gap-2.5">
          <a
            href={`https://t.me/${BOT_USERNAME}`}
            className="block rounded-xl px-4 py-3.5 text-[14px] font-semibold text-white"
            style={{ background: "var(--ink-900)" }}
          >
            @{BOT_USERNAME} →
          </a>
          <button
            onClick={() => window.location.reload()}
            className="block rounded-xl px-4 py-3.5 text-[13.5px] font-semibold text-ink-700 ring-1 ring-black/[0.06] hover:bg-surface-subtle"
          >
            {t("dash.couldnt_load") /* "Retry" — reusing existing key */}
          </button>
        </div>
        <div className="mt-6 font-mono text-[11px] tracking-wider text-ink-muted">
          muddato.uz · @MuddatoBot
        </div>
      </div>
    </div>
  );
}
