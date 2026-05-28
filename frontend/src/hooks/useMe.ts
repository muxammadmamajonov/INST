import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api, getSessionToken, setSessionToken } from '@/lib/api';
import { useSession } from '@/store/session';
import { getTelegramWebApp, isInsideTelegramClient, waitForInitData } from '@/lib/telegram';
import type { MeResponse } from '@/types';

async function fetchMe(): Promise<MeResponse> {
  const { data } = await api.get<MeResponse>('/auth/me');
  return data;
}

/** Single source of truth for the current user. Drives persona-aware routing. */
export function useMe() {
  const setMe = useSession((s) => s.setMe);
  const hasToken = !!getSessionToken();

  const query = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    enabled: hasToken,
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (query.data) setMe(query.data);
    if (query.error) setMe(null);
  }, [query.data, query.error, setMe]);

  return query;
}

export type BootstrapOutcome =
  | { kind: 'no-telegram' }
  | { kind: 'logged-in'; via: 'session' | 'webapp' }
  | { kind: 'init-data-missing'; debug: string }
  | { kind: 'error'; status?: number; message?: string; debug?: string };

/** Outcome enum used by the new LoginPage. */
export type WebAppBootstrap =
  | { status: 'logged-in' }
  | { status: 'no-init-data'; debug: string }
  | { status: 'failed'; message: string; debug?: string };

/** Translates the legacy outcome to the new enum used by LoginPage. */
export async function loginViaWebAppInitData(): Promise<WebAppBootstrap> {
  const r = await bootstrapTelegramAutoLogin();
  if (r.kind === 'logged-in') return { status: 'logged-in' };
  if (r.kind === 'init-data-missing') return { status: 'no-init-data', debug: r.debug };
  if (r.kind === 'error') return { status: 'failed', message: r.message ?? 'failed', debug: r.debug };
  return { status: 'no-init-data', debug: 'not inside Telegram client' };
}

/**
 * Try to auto-login using the Mini-App initData if we're inside Telegram.
 * Wrapped in a single try/catch so a thrown exception can never leave
 * the AppRouter stuck on the loading splash.
 */
export async function bootstrapTelegramAutoLogin(): Promise<BootstrapOutcome> {
  try {
    if (!isInsideTelegramClient()) return { kind: 'no-telegram' };
    if (getSessionToken()) return { kind: 'logged-in', via: 'session' };

    const wa = (await waitForInitData()) ?? getTelegramWebApp();
    if (!wa) {
      return {
        kind: 'init-data-missing',
        debug: `Telegram.WebApp.initData empty after 2.5s · ua=${navigator.userAgent.slice(0, 80)}`,
      };
    }
    try { wa.ready(); wa.expand?.(); } catch { /* SDK quirks */ }

    const { data } = await api.post<{ token: string }>('/auth/telegram/webapp', {
      init_data: wa.initData,
    });
    setSessionToken(data.token);
    return { kind: 'logged-in', via: 'webapp' };
  } catch (err) {
    const e = err as {
      response?: { status?: number; data?: { detail?: string } };
      message?: string;
    };
    console.error('bootstrapTelegramAutoLogin failed', e);
    return {
      kind: 'error',
      status: e.response?.status,
      message: e.response?.data?.detail ?? e.message ?? 'unknown',
      debug: JSON.stringify(e.response?.data ?? null),
    };
  }
}
