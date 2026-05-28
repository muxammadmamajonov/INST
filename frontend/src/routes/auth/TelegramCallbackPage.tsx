import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { api, setSessionToken } from '@/lib/api';

interface TgAuthUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

/**
 * Read the auth payload Telegram appends after `data-auth-url`.
 *
 * Telegram sends the data three ways across clients / widget versions:
 *   1. Query string  :  ?id=&first_name=&...&hash=
 *   2. Hash fragment :  #tgAuthResult=BASE64_JSON
 *   3. Hash fragment :  #id=&first_name=&...&hash=
 */
function readAuthResult(): TgAuthUser | null {
  // 1) Query string
  const qs = new URLSearchParams(location.search);
  if (qs.get('id') && qs.get('hash')) return paramsToUser(qs);

  // 2) Hash: tgAuthResult=BASE64
  const hash = location.hash.replace(/^#/, '');
  if (hash) {
    for (const part of hash.split('&')) {
      const [k, v] = part.split('=');
      if (k === 'tgAuthResult' && v) {
        try {
          const padded = v.replace(/-/g, '+').replace(/_/g, '/');
          const json = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
          return JSON.parse(decodeURIComponent(escape(json))) as TgAuthUser;
        } catch (e) {
          console.error('failed to decode tgAuthResult', e);
        }
      }
    }
    // 3) Hash with discrete keys
    const hashParams = new URLSearchParams(hash);
    if (hashParams.get('id') && hashParams.get('hash')) return paramsToUser(hashParams);
  }
  return null;
}

function paramsToUser(p: URLSearchParams): TgAuthUser {
  const obj: Record<string, string> = {};
  p.forEach((v, k) => { obj[k] = v; });
  return {
    id: Number(obj.id),
    first_name: obj.first_name,
    last_name: obj.last_name,
    username: obj.username,
    photo_url: obj.photo_url,
    auth_date: Number(obj.auth_date),
    hash: obj.hash!,
  };
}

export default function TelegramCallbackPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [status, setStatus] = useState<'pending' | 'ok' | 'error'>('pending');
  const [detail, setDetail] = useState<string | null>(null);
  const [debug, setDebug] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const auth = readAuthResult();
      if (!auth || !auth.id || !auth.hash) {
        setStatus('error');
        setDetail("Telegram'dan javob kelmadi. Iltimos, qaytadan urinib ko'ring.");
        setDebug(`search=${location.search.slice(0, 200)} hash=${location.hash.slice(0, 200)}`);
        return;
      }
      try {
        const { data } = await api.post<{ token: string }>('/auth/telegram/oauth', auth);
        setSessionToken(data.token);
        setStatus('ok');
        const next = params.get('next') ?? '/app';
        // Strip the OAuth hash before navigating away — otherwise React Router
        // keeps the fragment which can confuse downstream routes.
        history.replaceState(null, '', location.pathname);
        nav(next, { replace: true });
      } catch (err) {
        const e = err as { response?: { status?: number; data?: { detail?: string } }; message?: string };
        const msg = e.response?.data?.detail ?? e.message ?? 'unknown';
        console.error('telegram/oauth failed', e);
        setStatus('error');
        setDetail(msg);
        setDebug(`http=${e.response?.status ?? '-'} body=${JSON.stringify(e.response?.data ?? null)}`);
      }
    })();
  }, [nav, params]);

  return (
    <main className="grid min-h-screen place-items-center bg-cream px-6">
      <div className="card w-full max-w-md p-8 text-center">
        <Logo className="mx-auto mb-6" />

        {status === 'pending' && (
          <>
            <Loader2 size={28} className="mx-auto animate-spin text-accent" />
            <h1 className="mt-4 text-xl font-semibold">Kirilmoqda…</h1>
            <p className="mt-2 text-sm text-ink-soft">Telegram'dan ma'lumotlar tekshirilmoqda.</p>
          </>
        )}

        {status === 'ok' && (
          <>
            <CheckCircle2 size={32} className="mx-auto text-success" />
            <h1 className="mt-4 text-xl font-semibold">Xush kelibsiz!</h1>
            <p className="mt-2 text-sm text-ink-soft">Panelingizga yo'naltirilmoqda…</p>
          </>
        )}

        {status === 'error' && (
          <>
            <AlertCircle size={32} className="mx-auto text-danger" />
            <h1 className="mt-4 text-xl font-semibold">Kirib bo'lmadi</h1>
            <p className="mt-2 text-sm text-ink-soft">{detail}</p>
            {debug && (
              <pre className="mt-3 max-h-32 overflow-auto rounded-lg bg-cream p-2 text-left text-[11px] font-mono text-muted">
                {debug}
              </pre>
            )}
            <button
              onClick={() => nav('/auth/login', { replace: true })}
              className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-ink px-5 text-sm font-medium text-white hover:brightness-110"
            >
              Qaytadan urinish
            </button>
          </>
        )}
      </div>
    </main>
  );
}
