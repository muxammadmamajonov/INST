import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Send, ArrowRight } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/Button';
import { BOT_USERNAME, isInsideTelegram, openInTelegramUrl } from '@/lib/telegram';
import { bootstrapTelegramAutoLogin } from '@/hooks/useMe';
import { getSessionToken } from '@/lib/api';

/**
 * Two-column login:
 *   • If we're already inside Telegram → boot initData → push to /app
 *   • Else → primary CTA = "Open in @MuddatoBot" deep link
 *            secondary  = Telegram Login Widget (legacy, requires /setdomain)
 */
export default function LoginPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/app';

  // Inside Telegram → finish login automatically and bounce.
  useEffect(() => {
    if (!isInsideTelegram()) return;
    (async () => {
      const ok = await bootstrapTelegramAutoLogin();
      if (ok || getSessionToken()) nav(next, { replace: true });
    })();
  }, [nav, next]);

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

          {/* Primary CTA — opens the bot in the user's Telegram app. */}
          <a href={openInTelegramUrl('login')} target="_blank" rel="noreferrer" className="mt-8 block">
            <Button variant="primary" size="lg" block>
              <Send size={18} /> @{BOT_USERNAME} · {t('auth.openInTelegram', "Telegram'da ochish")}
              <ArrowRight size={16} />
            </Button>
          </a>

          <p className="mt-4 text-[12px] text-muted leading-relaxed">
            {t('auth.openInTelegramHint', "Tugma sizni botga olib boradi. Bot'da \"Muddato'ni ochish\" tugmasini bossangiz — avtomatik kirasiz.")}
          </p>

          <div className="my-7 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-line" />
            {t('auth.or', 'yoki')}
            <span className="h-px flex-1 bg-line" />
          </div>

          <Link to="/uz" className="block text-center text-sm text-ink-soft hover:text-ink">
            ← {t('auth.backHome', 'Asosiy sahifaga qaytish')}
          </Link>
        </div>
      </section>
    </main>
  );
}
