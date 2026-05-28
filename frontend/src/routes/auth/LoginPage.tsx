import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import {
  BOT_USERNAME, isInsideTelegramClient, botDeepLink, SUPPORT_USERNAME,
  getTelegramWebApp,
} from '@/lib/telegram';
import { loginViaWebAppInitData } from '@/hooks/useMe';
import { api, setSessionToken } from '@/lib/api';

const CALLBACK_NAME = 'onTelegramAuth';

interface TgAuthData {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

declare global {
  interface Window { [k: string]: unknown }
}

/**
 * Classic Telegram Login Widget at telegram.org/js/telegram-widget.js?22.
 *
 * This is the *canonical*, well-documented widget. It needs `/setdomain`
 * configured in @BotFather (which the user has done) and verifies the
 * returned payload with HMAC of the bot token — same path our backend
 * already supports.
 *
 * The earlier OAuth widget at oauth.telegram.org/js/telegram-login.js?5
 * showed a "deprecated" error on click — that script's endpoint has been
 * sunset in favour of this one.
 */
export default function LoginPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/app';
  const widgetSlot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const insideTg = isInsideTelegramClient();

  // Shared: send the signed Telegram payload to the backend and redirect.
  const processAuth = async (auth: TgAuthData) => {
    try {
      setBusy(true); setError(null);
      const { data } = await api.post<{ token: string }>('/auth/telegram/oauth', auth);
      setSessionToken(data.token);
      location.replace(next);
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setError(e.response?.data?.detail ?? e.message ?? t('auth.errSign'));
      setBusy(false);
    }
  };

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
  }, [insideTg, nav, next, t]);

  // ── Browser: render the classic Telegram Login Widget ───────────────────
  useEffect(() => {
    if (insideTg) return;
    const slot = widgetSlot.current;
    if (!slot) return;

    // The widget script LOOKS for its own <script> tag in the DOM and
    // injects a button into the SAME PARENT. So we drop the script into
    // the empty slot and let it render its own button. (We deliberately
    // don't pre-render a button — Telegram's widget produces a styled
    // iframe button with its own brand icon. Two buttons would mean two
    // icons.)
    slot.innerHTML = '';
    window[CALLBACK_NAME] = (user: TgAuthData) => { processAuth(user); };

    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.async = true;
    script.setAttribute('data-telegram-login', BOT_USERNAME);
    script.setAttribute('data-size', 'large');
    script.setAttribute('data-radius', '12');
    script.setAttribute('data-onauth', `${CALLBACK_NAME}(user)`);
    script.setAttribute('data-request-access', 'write');
    slot.appendChild(script);

    return () => {
      delete window[CALLBACK_NAME];
      slot.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insideTg]);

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

          {!insideTg && (
            <div ref={widgetSlot} className="mt-8 min-h-[48px] flex items-center justify-center" />
          )}

          {busy && (
            <div className="mt-8 inline-flex items-center gap-2 text-sm text-ink-soft">
              <Loader2 size={16} className="animate-spin" /> {t('auth.checking')}
            </div>
          )}

          {error && (
            <div className="mt-6 flex items-start gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger text-left">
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

          <Link to="/uz" className="mt-6 block text-sm text-ink-soft hover:text-ink">
            ← {t('auth.backHome')}
          </Link>
        </div>
      </section>
    </main>
  );
}
