import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { LoadingSplash } from '@/components/ui/LoadingSplash';
import { api, getSessionToken } from '@/lib/api';

const INTENT_KEY = 'muddato.signupIntent';

interface SignupIntent { business_name: string; locale: 'uz' | 'ru' }

/**
 * Self-service signup (Round 26).
 *
 * Two phases, one route:
 *  1. **Form** — capture the business name, stash it, then send the user
 *     through the same Telegram OIDC flow as login (oidcNext points back
 *     here).
 *  2. **Finish** — on return we have both a session token and the stashed
 *     intent, so we POST `/auth/provision-trial` to create the 14-day trial
 *     tenant and redirect into the dashboard.
 */
export default function SignupPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { locale: routeLocale } = useParams();
  const lng = (routeLocale === 'ru' ? 'ru' : 'uz') as 'uz' | 'ru';

  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<'form' | 'finishing'>('form');

  // ── Finish phase: we came back from OIDC with a token + a stashed intent ──
  const ranRef = useRef(false);
  useEffect(() => {
    if (ranRef.current) return;
    const raw = sessionStorage.getItem(INTENT_KEY);
    const token = getSessionToken();
    if (!raw || !token) return; // still in form phase
    ranRef.current = true;
    setPhase('finishing');
    (async () => {
      try {
        const intent = JSON.parse(raw) as SignupIntent;
        const { data } = await api.post<{ tenant_slug: string; created: boolean }>(
          '/auth/provision-trial',
          { business_name: intent.business_name, locale: intent.locale },
        );
        sessionStorage.removeItem(INTENT_KEY);
        void data;
        nav(`/${lng}/tenant/overview`, { replace: true });
      } catch (err) {
        const e = err as { response?: { data?: { detail?: string } }; message?: string };
        sessionStorage.removeItem(INTENT_KEY);
        setError(e.response?.data?.detail ?? e.message ?? t('signup.errGeneric', 'Xatolik'));
        setPhase('form');
        ranRef.current = false;
      }
    })();
  }, [lng, nav, t]);

  const startingRef = useRef(false);
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (startingRef.current) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError(t('signup.errName', "Biznes nomini kiriting"));
      return;
    }
    startingRef.current = true;
    try {
      setBusy(true); setError(null);
      const intent: SignupIntent = { business_name: trimmed, locale: lng };
      sessionStorage.setItem(INTENT_KEY, JSON.stringify(intent));
      // Return to this page after Telegram login → finish phase fires.
      sessionStorage.setItem('muddato.oidcNext', `/${lng}/signup`);
      const { data } = await api.post<{ authorize_url: string; state: string }>(
        '/auth/telegram/start',
      );
      window.location.href = data.authorize_url;
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setError(e.response?.data?.detail ?? e.message ?? t('signup.errGeneric', 'Xatolik'));
      setBusy(false);
      startingRef.current = false;
    }
  };

  if (phase === 'finishing') {
    return <LoadingSplash label={t('signup.provisioning', 'Hisob tayyorlanmoqda…')} />;
  }

  const planParam = params.get('plan');

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Link to={`/${lng}`} className="text-white"><Logo className="text-white" /></Link>
        <div>
          <div className="kicker text-white/60 mb-3">{t('common.appKicker')}</div>
          <h2 className="text-[44px] font-semibold leading-[1.05] tracking-tight max-w-[480px]">
            {t('signup.brandHeadline', '14 kun bepul sinab ko’ring')}
          </h2>
          <p className="mt-4 text-white/70 max-w-[440px]">
            {t('signup.brandSub', 'Karta kerak emas. Telegram bilan kiring va biznesingizni qo’shing.')}
          </p>
        </div>
        <div className="text-[12px] text-white/40">© Muddato {new Date().getFullYear()}</div>
      </section>

      <section className="flex flex-col items-center justify-center bg-cream px-6 py-10">
        <div className="w-full max-w-[420px]">
          <Link to={`/${lng}`} className="lg:hidden mb-10 inline-block"><Logo /></Link>
          <div className="kicker mb-2">{t('common.appKicker')}</div>
          <h1 className="text-[34px] font-semibold tracking-tight">
            {t('signup.title', 'Ro’yxatdan o’tish')}
          </h1>
          <p className="mt-3 text-ink-soft">
            {t('signup.subtitle', 'Biznes nomini kiriting — keyin Telegram bilan tasdiqlaymiz.')}
          </p>
          {planParam && (
            <p className="mt-2 text-[13px] text-accent">
              {t('signup.planPrefill', 'Tanlangan tarif')}: <b>{planParam}</b>
            </p>
          )}

          <form onSubmit={onSubmit} className="mt-8">
            <label className="block text-left text-[13px] font-medium text-ink">
              {t('signup.businessName', 'Biznes nomi')}
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              placeholder={t('signup.businessNamePh', "Masalan: Mobil Savdo")}
              className="mt-2 w-full rounded-xl border border-line bg-surface px-4 py-3 text-[15px] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />

            <button
              type="submit"
              disabled={busy}
              className="mt-6 inline-flex w-full items-center justify-center gap-3 rounded-xl bg-[#27A6E5] px-6 py-3 text-[15px] font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? (
                <><Loader2 size={18} className="animate-spin" /> {t('auth.checking', 'Tekshirilmoqda…')}</>
              ) : (
                <>
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M21.7 3.3c.4-.2.9.2.8.7L19 19.4c-.2.7-.8.9-1.4.6l-5-3.7-2.4 2.3c-.3.3-.6.4-1 .4l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.3L7.9 11.7l-4.9-1.5c-.7-.2-.7-.7.2-1.1L21.7 3.3z"
                      fill="currentColor"
                    />
                  </svg>
                  {t('signup.cta', 'Telegram bilan davom etish')}
                </>
              )}
            </button>

            {error && (
              <div className="mt-6 flex items-start gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger text-left">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                <div>{error}</div>
              </div>
            )}
          </form>

          <p className="mt-7 text-[13px] text-ink-soft">
            {t('signup.haveAccount', 'Hisobingiz bormi?')}{' '}
            <Link to="/auth/login" className="text-accent hover:underline">
              {t('signup.login', 'Kirish')}
            </Link>
          </p>
          <Link to={`/${lng}`} className="mt-6 block text-sm text-ink-soft hover:text-ink">
            ← {t('auth.backHome', 'Bosh sahifa')}
          </Link>
        </div>
      </section>
    </main>
  );
}
