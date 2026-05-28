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
  | { kind: 'init-data-missing' }
  | { kind: 'error'; status?: number; message?: string };

/**
 * Run once on app mount: if inside Telegram, hand initData to the backend → store JWT.
 * Returns a structured outcome so the UI can show a clear error instead of looping.
 */
export async function bootstrapTelegramAutoLogin(): Promise<BootstrapOutcome> {
  if (!isInsideTelegramClient()) return { kind: 'no-telegram' };
  if (getSessionToken()) return { kind: 'logged-in', via: 'session' };

  const wa = (await waitForInitData()) ?? getTelegramWebApp();
  if (!wa) return { kind: 'init-data-missing' };

  try {
    wa.ready();
    wa.expand?.();
  } catch {
    /* SDK quirks — ignore */
  }

  try {
    const { data } = await api.post<{ token: string }>('/auth/telegram/webapp', {
      init_data: wa.initData,
    });
    setSessionToken(data.token);
    return { kind: 'logged-in', via: 'webapp' };
  } catch (err) {
    const e = err as { response?: { status?: number; data?: { detail?: string } }; message?: string };
    console.error('telegram webapp auto-login failed', e);
    return { kind: 'error', status: e.response?.status, message: e.response?.data?.detail ?? e.message };
  }
}
