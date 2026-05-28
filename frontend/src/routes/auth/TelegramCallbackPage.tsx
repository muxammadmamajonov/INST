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

/** Parse the URL fragment that oauth.telegram.org appends after a successful
 *  authorisation. Telegram delivers it as either
 *  ``#tgAuthResult=BASE64_JSON`` or as regular query params.
 */
function readAuthResult(): TgAuthUser | null {
  // 1) Hash fragment: tgAuthResult=BASE64
  const hash = location.hash.replace(/^#/, '');
  for (const part of hash.split('&')) {
    const [k, v] = part.split('=');
    if (k === 'tgAuthResult' && v) {
      try {
        const padded = v.replace(/-/g, '+').replace(/_/g, '/');
        const json = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
        return JSON.parse(json) as TgAuthUser;
      } catch (e) {
        console.error('failed to decode tgAuthResult', e);
        return null;
      }
    }
  }
  // 2) Query params: id=...&first_name=... — older flow
  const qs = new URLSearchParams(location.search);
  if (qs.get('id') && qs.get('hash')) {
    const out: Record<string, string> = {};
    qs.forEach((val, key) => { out[key] = val; });
    return {
      id: Number(out.id),
      first_name: out.first_name,
      last_name: out.last_name,
      username: out.username,
      photo_url: out.photo_url,
      auth_date: Number(out.auth_date),
      hash: out.hash!,
    };
  }
  return null;
}

export default function TelegramCallbackPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [status, setStatus] = useState<'pending' | 'ok' | 'error'>('pending');
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const auth = readAuthResult();
      if (!auth) {
        setStatus('error');
        setDetail("Telegram'dan javob kelmadi. Iltimos, qaytadan urinib ko'ring.");
        return;
      }
      try {
        const { data } = await api.post<{ token: string }>('/auth/telegram/oauth', auth);
        setSessionToken(data.token);
        setStatus('ok');
        const next = params.get('next') ?? '/app';
        nav(next, { replace: true });
      } catch (err) {
        const e = err as { response?: { data?: { detail?: string } }; message?: string };
        const msg = e.response?.data?.detail ?? e.message ?? 'unknown';
        console.error('telegram/oauth failed', e);
        setStatus('error');
        setDetail(msg);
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
