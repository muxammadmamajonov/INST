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
import { getSessionToken } from '@/lib/api';

/**
 * Path 1: **Inside the Mini-App** — auto-login with `initData` and bounce.
 * Path 2: **Browser** — render the official `oauth.telegram.org` widget. The
 *   widget redirects to `/auth/telegram-callback` (via `data-auth-url`) with
 *   the signed query string; the callback page completes the JWT exchange.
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
    // Try to expand and theme the Mini-App immediately.
    const wa = getTelegramWebApp() ?? window.Telegram?.WebApp;
    try {
      wa?.ready?.();
      wa?.expand?.();
      // Newer SDKs support requestFullscreen — try optimistically.
      (wa as unknown as { requestFullscreen?: () => void })?.requestFullscreen?.();
      // Match native chrome to our cream / ink palette.
      (wa as unknown as { setHeaderColor?: (c: string) => void })?.setHeaderColor?.('#f7f4ef');
      (wa as unknown as { setBackgroundColor?: (c: string) => void })?.setBackgroundColor?.('#f7f4ef');
    } catch { /* ignore SDK quirks */ }

    setBusy(true);
    (async () => {
      const result = await loginViaWebAppInitData();
      if (cancelled) return;
      setBusy(false);
      if (result.status === 'logged-in') {
        nav(next, { replace: true });
      } else if (result.status === 'failed') {
        setError(result.message);
      } else {
        setError("Telegram'dan ma'lumot kelmadi. Botni qaytadan oching.");
      }
    })();
    return () => { cancelled = true; };
  }, [insideTg, nav, next]);

  // ── Path 2: Browser OAuth widget ─────────────────────────────────────────
  useEffect(() => {
    if (insideTg) return;
    const slot = widgetSlot.current;
    if (!slot) return;

    // The widget script reads its config from <script> attributes and renders
    // the official styled button in our slot. On success it does a full-page
    // redirect to `data-auth-url`, which is our callback page.
    slot.innerHTML = '';
    const script = document.createElement('script');
    script.src = 'https://oauth.telegram.org/js/telegram-login.js?5';
    script.async = true;
    script.setAttribute('data-client-id', TG_CLIENT_ID);
    script.setAttribute('data-auth-url',
      `${location.origin}/auth/telegram-callback?next=${encodeURIComponent(next)}`);
    script.setAttribute('data-request-access', 'write phone');
    slot.appendChild(script);
    slot.insertAdjacentHTML(
      'beforeend',
      `<button class="tg-auth-button" data-style="shine">Sign In with Telegram</button>`,
    );

    return () => { slot.innerHTML = ''; };
  }, [insideTg, next]);

  // If we already have a token (returning user), jump to the app.
  useEffect(() => {
    if (getSessionToken()) nav(next, { replace: true });
  }, [nav, next]);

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
        <div className="w-full max-w-[420px]">
          <Link to="/uz" className="lg:hidden mb-10 inline-block"><Logo /></Link>
          <div className="kicker mb-2">{t('common.appKicker')}</div>
          <h1 className="text-[34px] font-semibold tracking-tight">{t('auth.loginTitle')}</h1>
          <p className="mt-3 text-ink-soft">
            {insideTg
              ? "Telegram orqali kirilmoqda…"
              : "Quyidagi tugmani bosing — Telegram'ning rasmiy kirish oynasi ochiladi."}
          </p>

          {/* Widget mount slot (browser path) */}
          {!insideTg && (
            <div ref={widgetSlot} className="mt-8 min-h-[48px] flex items-center" />
          )}

          {insideTg && busy && (
            <div className="mt-8 inline-flex items-center gap-2 text-sm text-ink-soft">
              <Loader2 size={16} className="animate-spin" /> Tekshirilmoqda…
            </div>
          )}

          {error && (
            <div className="mt-6 flex items-start gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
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

          <p className="text-center text-[13px] text-ink-soft">
            Yordam kerakmi?{' '}
            <a
              href={`https://t.me/${SUPPORT_USERNAME}`}
              target="_blank" rel="noreferrer"
              className="text-accent hover:underline"
            >@{SUPPORT_USERNAME}</a>
          </p>

          <Link to="/uz" className="mt-6 block text-center text-sm text-ink-soft hover:text-ink">
            ← Asosiy sahifaga qaytish
          </Link>
        </div>
      </section>
    </main>
  );
}
