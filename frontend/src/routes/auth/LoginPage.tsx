import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import {
  TG_CLIENT_ID, isInsideTelegramClient, botDeepLink, SUPPORT_USERNAME,
  getTelegramWebApp,
} from '@/lib/telegram';
import { loginViaWebAppInitData } from '@/hooks/useMe';
import { api, getSessionToken, setSessionToken } from '@/lib/api';

const CALLBACK_NAME = 'onTelegramAuth';

interface TgAuthData {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
  phone_number?: string;
}

declare global {
  interface Window { [k: string]: unknown }
}

/**
 * Two paths:
 *   1) Inside Telegram Mini-App → auto-login with initData → redirect.
 *   2) Browser → mount official OAuth widget with `data-onauth` so the
 *      success callback runs in-page (no popup/redirect race). On callback
 *      we POST the signed payload, store the JWT, then full-reload to /app
 *      so the persona pivot picks up the fresh session cleanly.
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

  // ── Path 1: Mini-App auto-login ──────────────────────────────────────────
  useEffect(() => {
    if (!insideTg) return;
    let cancelled = false;

    // Make the Mini-App fill the screen and prevent the "pull-to-minimize"
    // gesture that's been collapsing the panel for you.
    const wa = getTelegramWebApp() ?? window.Telegram?.WebApp;
    type WaExt = {
      ready?: () => void;
      expand?: () => void;
      requestFullscreen?: () => void;
      setHeaderColor?: (c: string) => void;
      setBackgroundColor?: (c: string) => void;
      disableVerticalSwipes?: () => void;
      enableClosingConfirmation?: () => void;
    };
    const tg = wa as unknown as WaExt | undefined;
    try {
      tg?.ready?.();
      tg?.expand?.();
      tg?.requestFullscreen?.();
      tg?.setHeaderColor?.('#f7f4ef');
      tg?.setBackgroundColor?.('#f7f4ef');
      tg?.disableVerticalSwipes?.();
    } catch { /* ignore SDK quirks */ }

    setBusy(true);
    (async () => {
      const result = await loginViaWebAppInitData();
      if (cancelled) return;
      setBusy(false);
      if (result.status === 'logged-in') {
        // Single hard reload to /app — guarantees a fresh React tree with the
        // new token wired through TanStack Query (no half-loaded state).
        location.replace(next);
      } else if (result.status === 'failed') {
        setError(result.message);
      } else {
        setError("Telegram'dan ma'lumot kelmadi. Botni qaytadan oching.");
      }
    })();
    return () => { cancelled = true; };
  }, [insideTg, nav, next]);

  // ── Path 2: Browser OAuth widget (in-page callback) ──────────────────────
  useEffect(() => {
    if (insideTg) return;
    const slot = widgetSlot.current;
    if (!slot) return;

    // Define the global callback the widget invokes on success.
    window[CALLBACK_NAME] = async (user: TgAuthData) => {
      try {
        setBusy(true); setError(null);
        const { data } = await api.post<{ token: string }>('/auth/telegram/oauth', user);
        setSessionToken(data.token);
        // Hard reload to /app — same reasoning as the Mini-App path: clean
        // tree, fresh /me query, no race against an old useMe in flight.
        location.replace(next);
      } catch (err) {
        const e = err as { response?: { data?: { detail?: string } }; message?: string };
        setError(e.response?.data?.detail ?? e.message ?? "Kirib bo'lmadi");
        setBusy(false);
      }
    };

    slot.innerHTML = '';
    const btnWrap = document.createElement('div');
    btnWrap.className = 'flex justify-center w-full';
    slot.appendChild(btnWrap);

    const script = document.createElement('script');
    script.src = 'https://oauth.telegram.org/js/telegram-login.js?5';
    script.async = true;
    script.setAttribute('data-client-id', TG_CLIENT_ID);
    script.setAttribute('data-onauth', `${CALLBACK_NAME}(data)`);
    script.setAttribute('data-request-access', 'write phone');
    btnWrap.appendChild(script);

    return () => {
      delete window[CALLBACK_NAME];
      slot.innerHTML = '';
    };
  }, [insideTg, next]);

  // If we already have a token (returning user), jump to the app.
  useEffect(() => {
    if (getSessionToken()) location.replace(next);
  }, [next]);

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Link to="/uz" className="text-white"><Logo className="text-white" /></Link>
        <div>
          <div className="kicker text-white/60 mb-3">MUDDATO · CRM</div>
          <h2 className="text-[44px] font-semibold leading-[1.05] tracking-tight max-w-[480px]">
            Bo'lib to'lashlarni Telegram orqali boshqaring.
          </h2>
          <p className="mt-4 text-white/70 max-w-[440px]">
            Mijoz, mahsulot va to'lov jadvali — bir joyda. Eslatmalar avtomatik, hisobotlar tayyor.
          </p>
        </div>
        <div className="text-[12px] text-white/40">© Muddato {new Date().getFullYear()}</div>
      </section>

      <section className="flex flex-col items-center justify-center bg-cream px-6 py-10">
        <div className="w-full max-w-[420px] text-center">
          <Link to="/uz" className="lg:hidden mb-10 inline-block"><Logo /></Link>
          <div className="kicker mb-2">{t('common.appKicker')}</div>
          <h1 className="text-[34px] font-semibold tracking-tight">{t('auth.loginTitle')}</h1>
          <p className="mt-3 text-ink-soft text-left">
            {insideTg
              ? "Telegram orqali kirilmoqda…"
              : "Quyidagi tugmani bosing — Telegram'ning rasmiy kirish oynasi ochiladi."}
          </p>

          {/* Widget mount slot — flex justify-center so the official button is centred. */}
          {!insideTg && (
            <div ref={widgetSlot} className="mt-8 min-h-[48px] flex items-center justify-center" />
          )}

          {(insideTg || busy) && busy && (
            <div className="mt-8 inline-flex items-center gap-2 text-sm text-ink-soft">
              <Loader2 size={16} className="animate-spin" /> Tekshirilmoqda…
            </div>
          )}

          {error && (
            <div className="mt-6 flex items-start gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger text-left">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <div>
                <div className="font-medium">Kirib bo'lmadi</div>
                <div className="mt-0.5 opacity-90">{error}</div>
                <a
                  href={botDeepLink('login')}
                  target="_blank" rel="noreferrer"
                  className="mt-2 inline-block underline"
                >
                  @MuddatoBot orqali ochish
                </a>
              </div>
            </div>
          )}

          <div className="my-7 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-line" /> yoki <span className="h-px flex-1 bg-line" />
          </div>

          <p className="text-[13px] text-ink-soft">
            Yordam kerakmi?{' '}
            <a
              href={`https://t.me/${SUPPORT_USERNAME}`}
              target="_blank" rel="noreferrer"
              className="text-accent hover:underline"
            >@{SUPPORT_USERNAME}</a>
          </p>

          <Link to="/uz" className="mt-6 block text-sm text-ink-soft hover:text-ink">
            ← Asosiy sahifaga qaytish
          </Link>
        </div>
      </section>
    </main>
  );
}
