import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api, getSessionToken, setSessionToken } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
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
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
  });

  // On error the response interceptor has already cleared localStorage; mirror
  // it in the store so the next render of RequireAuth bails out cleanly
  // instead of looping into yet another /me request.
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
 *
 * Detection is driven by **presence of usable initData**, not the noisier
 * "are we inside Telegram?" check. That way a stale JWT in localStorage from
 * an older deploy is *replaced* with a fresh one signed by the current
 * SECRET_KEY — instead of being trusted forever and bouncing the user through
 * the 401-redirect loop.
 */
export async function bootstrapTelegramAutoLogin(): Promise<BootstrapOutcome> {
  try {
    // First read what the SDK has already populated.
    let wa = getTelegramWebApp();
    // If we're plausibly inside Telegram but initData hasn't landed yet, wait.
    if (!wa && isInsideTelegramClient()) wa = await waitForInitData();

    if (!wa) {
      // Browser visitor — leave the existing token alone (may be valid).
      if (getSessionToken()) return { kind: 'logged-in', via: 'session' };
      return { kind: 'no-telegram' };
    }

    try { wa.ready(); wa.expand?.(); } catch { /* SDK quirks */ }

    // Always exchange fresh initData for a fresh JWT, even if a stale token
    // is in localStorage. This guarantees the token matches the current
    // backend SECRET_KEY after a redeploy.
    const { data } = await api.post<{ token: string }>('/auth/telegram/webapp', {
      init_data: wa.initData,
    });
    setSessionToken(data.token);
    // (#58) A freshly minted token can carry a new identity context — most
    // importantly a tenant just provisioned out-of-band via the demo→bot flow.
    // Drop any cached ['me'] so the next read refetches the real tenant list
    // instead of serving a stale pre-demo `me` (tenants: []) that would route the
    // new owner to the non-client page.
    await queryClient.invalidateQueries({ queryKey: ['me'] });
    return { kind: 'logged-in', via: 'webapp' };
  } catch (err) {
    const e = err as {
      response?: { status?: number; data?: { detail?: string } };
      message?: string;
    };
    console.error('bootstrapTelegramAutoLogin failed', e);
    // Drop a stale token so the user lands on a fresh /auth/login.
    if (e.response?.status === 401) setSessionToken(null);
    return {
      kind: 'error',
      status: e.response?.status,
      message: e.response?.data?.detail ?? e.message ?? 'unknown',
      debug: JSON.stringify(e.response?.data ?? null),
    };
  }
}
