import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { LoadingSplash } from '@/components/ui/LoadingSplash';
import {
  BOT_USERNAME, isInsideTelegramClient, botDeepLink, SUPPORT_USERNAME,
  getTelegramWebApp,
} from '@/lib/telegram';
import { loginViaWebAppInitData } from '@/hooks/useMe';
import { api } from '@/lib/api';
import { safeInternalPath } from '@/lib/url';
import { apiErrorMessage } from '@/lib/errors';

/**
 * Login page — two flows:
 *
 * 1. **Inside Telegram Mini-App** (initData present):
 *    auto-login via `/auth/telegram/webapp`, never shows a button.
 *
 * 2. **Browser** (no initData):
 *    Renders a brand-styled "Telegram bilan kirish" button. Click hits
 *    `POST /auth/telegram/start` to mint an OIDC state, then
 *    `window.location.href = authorize_url` to Telegram. Telegram redirects
 *    back to `/auth/callback?code=&state=` which `TelegramCallbackPage`
 *    finishes.
 *
 * The legacy `telegram-widget.js` script with `data-telegram-login` is gone —
 * its embed redirected through `oauth.telegram.org/auth?embed=1` which shows
 * a "deprecated" warning unless the bot also has a domain registered via
 * @BotFather's separate /setdomain command. OIDC has its own credentials
 * (client_id + client_secret) registered via @BotFather → Web Login and is
 * the path Telegram is actively maintaining.
 */
export default function LoginPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const next = safeInternalPath(params.get('next'));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const insideTg = isInsideTelegramClient();

  // ── Mini-App auto-login (when launched inside Telegram) ─────────────────
  useEffect(() => {
    if (!insideTg) return;
    let cancelled = false;
    const wa = getTelegramWebApp() ?? window.Telegram?.WebApp;
    type WaExt = {
      ready?: () => void; expand?: () => void; requestFullscreen?: () => void;
      setHeaderColor?: (c: string) => void; setBackgroundColor?: (c: string) => void;
      disableVerticalSwipes?: () => void;
    };
    const tg = wa as unknown as WaExt | undefined;
    try {
      tg?.ready?.(); tg?.expand?.(); tg?.requestFullscreen?.();
      tg?.setHeaderColor?.('#f7f4ef'); tg?.setBackgroundColor?.('#f7f4ef');
      tg?.disableVerticalSwipes?.();
    } catch { /* ignore */ }
    setBusy(true);
    (async () => {
      const r = await loginViaWebAppInitData();
      if (cancelled) return;
      if (r.status === 'logged-in') location.replace(next);
      else if (r.status === 'failed') { setError(r.message); setBusy(false); }
      else { setError(t('auth.errInitData')); setBusy(false); }
    })();
    return () => { cancelled = true; };
  }, [insideTg, next, t]);

  // ── Browser OIDC login click ────────────────────────────────────────────
  // One-shot ref — defends against React firing the click twice (StrictMode
  // double-invoke, fast-double-tap on touch devices, accessibility tools
  // synthesising events). The user reported seeing the Telegram consent
  // prompt twice per click; this guard makes a second `/auth/telegram/start`
  // a no-op, so only one PKCE state is minted per intent.
  const startingRef = useRef(false);
  const onTelegramClick = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    try {
      setBusy(true); setError(null);
      // Stash where the user wanted to go BEFORE leaving the page.
      sessionStorage.setItem('muddato.oidcNext', next);
      const { data } = await api.post<{ authorize_url: string; state: string }>(
        '/auth/telegram/start',
      );
      window.location.href = data.authorize_url;
    } catch (err) {
      setError(apiErrorMessage(err));
      setBusy(false);
      startingRef.current = false; // allow retry after a real failure
    }
  };

  // Inside the Telegram Mini-App we NEVER render the login UI — the user came
  // in already authenticated via initData. Show the branded splash for the
  // whole bootstrap, including any retry-or-error display.
  if (insideTg) {
    if (error) {
      // initData failed — show a compact error on top of the splash
      return (
        <main className="grid min-h-screen place-items-center bg-cream px-6">
          <div className="card w-full max-w-sm p-6 text-center">
            <Logo className="mx-auto mb-4" />
            <AlertCircle size={28} className="mx-auto text-danger" />
            <h1 className="mt-3 text-base font-semibold">{t('auth.errSign')}</h1>
            <p className="mt-1 text-[13px] text-ink-soft">{error}</p>
            <a
              href={botDeepLink('login')}
              className="mt-4 inline-block text-[13px] text-accent hover:underline"
            >{t('auth.openInBot')}</a>
          </div>
        </main>
      );
    }
    return <LoadingSplash label={t('auth.signingInTelegram')} />;
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Link to="/uz" className="text-white"><Logo className="text-white" /></Link>
        <div>
          <div className="kicker text-white/60 mb-3">{t('common.appKicker')}</div>
          <h2 className="text-[44px] font-semibold leading-[1.05] tracking-tight max-w-[480px]">
            {t('auth.brandHeadline')}
          </h2>
          <p className="mt-4 text-white/70 max-w-[440px]">{t('auth.brandSub')}</p>
        </div>
        <div className="text-[12px] text-white/40">© Muddato {new Date().getFullYear()}</div>
      </section>

      <section className="flex flex-col items-center justify-center bg-cream px-6 py-10">
        <div className="w-full max-w-[420px] text-center">
          <Link to="/uz" className="lg:hidden mb-10 inline-block"><Logo /></Link>
          <div className="kicker mb-2">{t('common.appKicker')}</div>
          <h1 className="text-[34px] font-semibold tracking-tight">{t('auth.loginTitle')}</h1>
          <p className="mt-3 text-ink-soft text-left">
            {insideTg ? t('auth.signingInTelegram') : t('auth.clickHint')}
          </p>

          <button
            type="button"
            onClick={onTelegramClick}
            disabled={busy}
            className="mt-8 inline-flex w-full items-center justify-center gap-3 rounded-xl bg-[color:var(--c-brand-telegram)] px-6 py-3 text-[15px] font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <><Loader2 size={18} className="animate-spin" /> {t('auth.checking')}</>
            ) : (
              <>
                <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M21.7 3.3c.4-.2.9.2.8.7L19 19.4c-.2.7-.8.9-1.4.6l-5-3.7-2.4 2.3c-.3.3-.6.4-1 .4l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.3L7.9 11.7l-4.9-1.5c-.7-.2-.7-.7.2-1.1L21.7 3.3z"
                    fill="currentColor"
                  />
                </svg>
                {t('auth.loginButton')}
              </>
            )}
          </button>

          {error && (
            <div role="alert" aria-live="assertive" className="mt-6 flex items-start gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger text-left">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <div>
                <div className="font-medium">{t('auth.errSign')}</div>
                <div className="mt-0.5 opacity-90">{error}</div>
                <a
                  href={botDeepLink('login')}
                  target="_blank" rel="noreferrer"
                  className="mt-2 inline-block underline"
                >{t('auth.openInBot')}</a>
              </div>
            </div>
          )}

          <div className="my-7 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-line" /> {t('auth.or')} <span className="h-px flex-1 bg-line" />
          </div>

          <p className="text-[13px] text-ink-soft">
            {t('auth.helpPrompt')}{' '}
            <a
              href={`https://t.me/${SUPPORT_USERNAME}`}
              target="_blank" rel="noreferrer"
              className="text-accent hover:underline"
            >@{SUPPORT_USERNAME}</a>
          </p>

          {/* Optional secondary entry: open the bot directly (Mini-App). */}
          <p className="mt-3 text-[12px] text-muted">
            {t('auth.orOpenBot')}{' '}
            <a
              href={botDeepLink('login')}
              target="_blank" rel="noreferrer"
              className="text-accent hover:underline"
            >@{BOT_USERNAME}</a>
          </p>

          <Link to="/uz" className="mt-6 block text-sm text-ink-soft hover:text-ink">
            ← {t('auth.backHome')}
          </Link>
        </div>
      </section>
    </main>
  );
}
