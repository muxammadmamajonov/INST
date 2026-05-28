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
import { api, setSessionToken } from '@/lib/api';

const CALLBACK_NAME = 'onTelegramAuth';
const TG_OAUTH_ORIGIN = 'https://oauth.telegram.org';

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

// ── helpers ─────────────────────────────────────────────────────────────────

/** Parse a Telegram OAuth user object out of the current URL (query or hash). */
function readAuthFromUrl(): TgAuthData | null {
  const qs = new URLSearchParams(location.search);
  if (qs.get('id') && qs.get('hash')) return paramsToUser(qs);

  const hashStr = location.hash.replace(/^#/, '');
  if (!hashStr) return null;

  // Format A: #tgAuthResult=BASE64_JSON
  for (const part of hashStr.split('&')) {
    const [k, v] = part.split('=');
    if (k === 'tgAuthResult' && v) {
      try {
        const b64 = v.replace(/-/g, '+').replace(/_/g, '/');
        const pad = '='.repeat((4 - (b64.length % 4)) % 4);
        return JSON.parse(decodeURIComponent(escape(atob(b64 + pad)))) as TgAuthData;
      } catch { /* ignore */ }
    }
  }

  // Format B: #id=...&first_name=...&hash=...
  const hashParams = new URLSearchParams(hashStr);
  if (hashParams.get('id') && hashParams.get('hash')) return paramsToUser(hashParams);

  return null;
}

function paramsToUser(p: URLSearchParams): TgAuthData {
  const o: Record<string, string> = {};
  p.forEach((v, k) => { o[k] = v; });
  return {
    id: Number(o.id),
    first_name: o.first_name,
    last_name: o.last_name,
    username: o.username,
    photo_url: o.photo_url,
    auth_date: Number(o.auth_date),
    hash: o.hash!,
  };
}

/** Try to coerce a Telegram OAuth post_message payload into a flat user. */
function authFromMessageData(raw: unknown): TgAuthData | null {
  if (!raw) return null;
  const parsed = typeof raw === 'string' ? safeJson(raw) : raw;
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;

  // Widget event envelope: {event: 'auth_user', auth_data: {...}}
  if (typeof obj.event === 'string' && (obj.event === 'auth_user' || obj.event === 'auth_result')) {
    const inner = obj.auth_data ?? obj.result;
    return authFromMessageData(inner);
  }

  // OAuth 2.0 / OIDC response: { id_token: "eyJ...", access_token?: ... }
  if (typeof obj.id_token === 'string') return userFromIdToken(obj.id_token);

  // Direct user object
  if (typeof obj.id === 'number' && typeof obj.hash === 'string') {
    return obj as unknown as TgAuthData;
  }
  return null;
}

/** Decode an OIDC id_token's payload into a Telegram user.
 *  We pass the raw token along as `hash` so the backend can verify it as a
 *  JWT signed with client_secret instead of trying the Login Widget HMAC. */
function userFromIdToken(token: string): TgAuthData | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(decodeURIComponent(escape(atob(b64 + pad)))) as Record<string, unknown>;
    const subId = Number(payload.sub);
    if (!Number.isFinite(subId)) return null;
    return {
      id: subId,
      first_name: (payload.given_name ?? payload.name) as string | undefined,
      last_name:  payload.family_name as string | undefined,
      username:   payload.preferred_username as string | undefined,
      photo_url:  payload.picture as string | undefined,
      auth_date:  Number(payload.auth_time ?? payload.iat ?? Date.now() / 1000),
      hash: token,
      phone_number: payload.phone_number as string | undefined,
    };
  } catch {
    return null;
  }
}

function safeJson(s: string): unknown | null {
  try { return JSON.parse(s); } catch { return null; }
}

/** True when this window was opened by another page (i.e. we are the popup). */
function isLoadedAsPopup(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.opener && window.opener !== window;
  } catch {
    return false;
  }
}

// ── component ───────────────────────────────────────────────────────────────

export default function LoginPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/app';
  const widgetSlot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const insideTg = isInsideTelegramClient();

  // ── Popup mode: bounce the auth payload back to the opener and close ─────
  useEffect(() => {
    if (!isLoadedAsPopup()) return;
    const auth = readAuthFromUrl();
    if (!auth) return;
    setBusy(true);
    try {
      window.opener?.postMessage({ type: 'muddato:tg-auth', auth }, location.origin);
    } catch (e) {
      console.error('postMessage to opener failed', e);
    }
    setTimeout(() => { try { window.close(); } catch { /* ignore */ } }, 100);
  }, []);

  // ── Process a freshly-arrived Telegram auth payload ──────────────────────
  const processAuth = async (auth: TgAuthData) => {
    try {
      setBusy(true); setError(null);
      const { data } = await api.post<{ token: string }>('/auth/telegram/oauth', auth);
      setSessionToken(data.token);
      // One hard reload to /app — guarantees a fresh React tree + new /me query.
      location.replace(next);
    } catch (err) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      setError(e.response?.data?.detail ?? e.message ?? t('auth.errSign', "Kirib bo'lmadi"));
      setBusy(false);
    }
  };

  // ── Mini-App path: auto-login with initData ──────────────────────────────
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
      else { setError(t('auth.errInitData', "Telegram'dan ma'lumot kelmadi. Botni qaytadan oching.")); setBusy(false); }
    })();
    return () => { cancelled = true; };
  }, [insideTg, nav, next, t]);

  // ── Browser path: mount the OAuth widget + listen for popup messages ────
  useEffect(() => {
    if (insideTg || isLoadedAsPopup()) return;
    const slot = widgetSlot.current;
    if (!slot) return;

    // 1) data-onauth in-page callback (works for older widget builds).
    window[CALLBACK_NAME] = (user: TgAuthData) => { processAuth(user); };

    // 2) postMessage listener — required for the newer
    //    response_type=post_message OAuth flow. The widget script *should*
    //    forward this to data-onauth but in practice we've seen the callback
    //    silently swallowed, so we handle it ourselves too.
    const onMsg = (e: MessageEvent) => {
      // Accept messages from oauth.telegram.org OR from our own origin
      // (when the popup uses /auth/login as redirect_uri).
      const fromTg = e.origin === TG_OAUTH_ORIGIN;
      const fromSelf = e.origin === location.origin && (e.data as Record<string, unknown> | null)?.type === 'muddato:tg-auth';
      if (!fromTg && !fromSelf) return;
      if (fromSelf) {
        const u = (e.data as { auth?: TgAuthData }).auth;
        if (u) processAuth(u);
        return;
      }
      const auth = authFromMessageData(e.data);
      if (auth) processAuth(auth);
    };
    window.addEventListener('message', onMsg);

    // 3) Render the widget. The official script attaches itself to an
    //    *existing* button with class `tg-auth-button`, so we always render
    //    that button up-front — that way the user sees something clickable
    //    even if the script load races or fails. The button also doubles as
    //    a manual fallback (see onClick handler below).
    slot.innerHTML = '';
    const btnWrap = document.createElement('div');
    btnWrap.className = 'flex justify-center w-full';
    slot.appendChild(btnWrap);

    // Pre-rendered, styled button — the widget will replace it on script load.
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tg-auth-button inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-5 text-base font-semibold text-white shadow-card hover:brightness-105';
    btn.setAttribute('data-style', 'shine');
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="white" xmlns="http://www.w3.org/2000/svg"><path d="M21.6 4.5L2.4 11.9c-.7.3-.7 1.3.1 1.5l5 1.5 1.9 5.9c.2.7 1 .9 1.5.4l2.7-2.6 5.3 3.9c.6.4 1.4.1 1.6-.6L23 6c.2-.8-.6-1.5-1.4-1.5z"/></svg>Sign In with Telegram';
    // Manual fallback: if the script never attaches, this opens the OAuth URL.
    btn.onclick = () => {
      const params = new URLSearchParams({
        bot_id: TG_CLIENT_ID,
        origin: location.origin,
        return_to: location.href,
        request_access: 'write phone',
      });
      const popup = window.open(
        `https://oauth.telegram.org/auth?${params}`,
        'muddato_tg_oauth',
        'width=480,height=640,scrollbars=yes',
      );
      // If popup blocked, do a same-window redirect.
      if (!popup) location.href = `https://oauth.telegram.org/auth?${params}`;
    };
    btnWrap.appendChild(btn);

    const script = document.createElement('script');
    script.src = 'https://oauth.telegram.org/js/telegram-login.js?5';
    script.async = true;
    script.setAttribute('data-client-id', TG_CLIENT_ID);
    script.setAttribute('data-onauth', `${CALLBACK_NAME}(data)`);
    script.setAttribute('data-request-access', 'write phone');
    script.setAttribute('data-radius', '12');
    btnWrap.appendChild(script);

    return () => {
      window.removeEventListener('message', onMsg);
      delete window[CALLBACK_NAME];
      slot.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insideTg, next]);

  // NOTE: deliberately *no* "stale token → auto-redirect" effect here.
  // The old version of that effect was the source of the "Yuklanmoqda…" loop:
  //   /app → /me 401 → /auth/login (token still present a tick) → redirect to /app
  //   → /me 401 → … forever.
  // Now /auth/login is always a safe stop: if you arrive with a bad token,
  // you see the Sign-In button and can re-authenticate.

  // Popup view: minimal "completing…" splash, since we close ourselves.
  if (isLoadedAsPopup()) {
    return (
      <main className="grid min-h-screen place-items-center bg-cream">
        <div className="inline-flex items-center gap-2 text-sm text-ink-soft">
          <Loader2 size={16} className="animate-spin" /> {t('auth.completing', 'Tugatilmoqda…')}
        </div>
      </main>
    );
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
          <p className="mt-4 text-white/70 max-w-[440px]">
            {t('auth.brandSub')}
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
            {insideTg ? t('auth.signingInTelegram') : t('auth.clickHint')}
          </p>

          {!insideTg && (
            <div ref={widgetSlot} className="mt-8 min-h-[48px] flex items-center justify-center" />
          )}

          {busy && (
            <div className="mt-8 inline-flex items-center gap-2 text-sm text-ink-soft">
              <Loader2 size={16} className="animate-spin" /> {t('auth.checking', 'Tekshirilmoqda…')}
            </div>
          )}

          {error && (
            <div className="mt-6 flex items-start gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger text-left">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <div>
                <div className="font-medium">{t('auth.errSign', "Kirib bo'lmadi")}</div>
                <div className="mt-0.5 opacity-90">{error}</div>
                <a
                  href={botDeepLink('login')}
                  target="_blank" rel="noreferrer"
                  className="mt-2 inline-block underline"
                >
                  {t('auth.openInBot', '@MuddatoBot orqali ochish')}
                </a>
              </div>
            </div>
          )}

          <div className="my-7 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-line" /> {t('auth.or', 'yoki')} <span className="h-px flex-1 bg-line" />
          </div>

          <p className="text-[13px] text-ink-soft">
            {t('auth.helpPrompt', 'Yordam kerakmi?')}{' '}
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
