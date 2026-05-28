import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, Send } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/Button';
import { isInsideTelegramClient } from '@/lib/telegram';
import { bootstrapTelegramAutoLogin } from '@/hooks/useMe';
import { getSessionToken } from '@/lib/api';

const TG_CLIENT_ID = import.meta.env.VITE_TELEGRAM_CLIENT_ID ?? '8820628022';
const TG_REDIRECT  = import.meta.env.VITE_TELEGRAM_REDIRECT_URI
  ?? (typeof window !== 'undefined' ? `${location.origin}/auth/telegram-callback` : '');

function buildOAuthUrl(origin: string, returnTo: string): string {
  const params = new URLSearchParams({
    bot_id: TG_CLIENT_ID,
    origin,
    return_to: returnTo,
    request_access: 'write',
  });
  return `https://oauth.telegram.org/auth?${params.toString()}`;
}

/**
 * Two-column login that delegates to oauth.telegram.org. Inside the Telegram
 * Mini-App we auto-bootstrap with initData; in the browser we redirect the
 * user to Telegram's OAuth page, which bounces back to
 * `/auth/telegram-callback` with a signed `tgAuthResult` fragment.
 */
export default function LoginPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/app';

  useEffect(() => {
    if (!isInsideTelegramClient()) return;
    (async () => {
      const result = await bootstrapTelegramAutoLogin();
      if (result.kind === 'logged-in' || getSessionToken()) {
        nav(next, { replace: true });
      }
    })();
  }, [nav, next]);

  const goOAuth = () => {
    const origin = location.origin;
    const returnTo = `${TG_REDIRECT}?next=${encodeURIComponent(next)}`;
    location.assign(buildOAuthUrl(origin, returnTo));
  };

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel ------------------------------------------------------- */}
      <section className="relative hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Logo className="text-white" />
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

      {/* Auth panel -------------------------------------------------------- */}
      <section className="flex flex-col items-center justify-center bg-cream px-6 py-10">
        <div className="w-full max-w-[420px]">
          <Logo className="lg:hidden mb-10" />
          <div className="kicker mb-2">{t('common.appKicker')}</div>
          <h1 className="text-[34px] font-semibold tracking-tight">{t('auth.loginTitle')}</h1>
          <p className="mt-3 text-ink-soft">{t('auth.loginDescription')}</p>

          <button
            onClick={goOAuth}
            className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#229ed9] px-5 text-base font-medium text-white shadow-card transition hover:brightness-105"
          >
            <Send size={18} /> {t('auth.signInWithTelegram', 'Telegram bilan kirish')}
          </button>

          <p className="mt-4 text-[12px] text-muted leading-relaxed">
            {t('auth.oauthHint', "Tugma sizni Telegram'ning rasmiy kirish sahifasiga olib boradi. Telegram'da hisobingizni tasdiqlasangiz, biz sizni paneliga qaytaramiz.")}
          </p>

          <div className="my-7 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-line" />
            {t('auth.or', 'yoki')}
            <span className="h-px flex-1 bg-line" />
          </div>

          <Link to="/uz" className="block text-center text-sm text-ink-soft hover:text-ink">
            ← {t('auth.backHome', 'Asosiy sahifaga qaytish')}
          </Link>

          {isInsideTelegramClient() && (
            <div className="mt-6 flex items-center justify-center gap-2 text-[12px] text-muted">
              <Loader2 size={14} className="animate-spin" />
              {t('auth.bootstrappingInTelegram', "Telegram orqali kirilmoqda…")}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

// Block React's old API-key prop type from being mis-imported.
export const _: unknown = Button;
