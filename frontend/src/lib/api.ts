/** Axios client preconfigured for the Muddato backend. */
import axios, { AxiosError, type AxiosInstance } from 'axios';

const BASE = import.meta.env.VITE_API_BASE ?? '/api';

// NOTE: deliberately no `withCredentials`. The backend never sets a cookie;
// the session JWT lives in localStorage and is attached as a Bearer header
// below. Enabling withCredentials only added a CORS-preflight burden and —
// in Telegram's iOS WebView (Safari ITP) and some strict-tracking browsers —
// caused cross-origin XHRs to be silently blocked, surfacing as the
// "Network Error / http=- body=null" we saw on /auth/callback.
export const api: AxiosInstance = axios.create({
  baseURL: BASE,
  timeout: 20_000,
});

/** Look like a `header.payload.signature` JWT and not the Zustand persist blob. */
function looksLikeJwt(t: string | null): t is string {
  return !!t && !t.startsWith('{') && t.split('.').length === 3;
}

/** Attach the session JWT — kept in localStorage (no cookie is involved). */
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('muddato.session');
  if (looksLikeJwt(token)) {
    config.headers.set?.('Authorization', `Bearer ${token}`);
  } else if (token) {
    // Garbage value (e.g. legacy Zustand state object) — purge it so we stop
    // sending an unparseable Bearer that triggers /me 401 storms.
    dropStoredSession();
  }
  // Active tenant context (X-Tenant-Id) — lets owners with multiple shops, and
  // platform super-admins entering a tenant's dashboard, target the right one.
  try {
    const raw = localStorage.getItem('muddato.persist');
    const tid = raw ? (JSON.parse(raw)?.state?.activeTenantId as string | undefined) : undefined;
    if (tid) config.headers.set?.('X-Tenant-Id', tid);
  } catch { /* ignore */ }
  return config;
});

/** Endpoints that authenticate (or de-authenticate) and must never trigger the
 *  re-validation dance below — a 401 from them is already conclusive. */
function isAuthEndpoint(url: string): boolean {
  return url.includes('/auth/me') || url.includes('/auth/telegram') || url.includes('/auth/login');
}

/** Single in-flight `/auth/me` re-validation, shared across every endpoint that
 *  401s at the same time. Prevents a burst of stale-token 401s (one per query on
 *  a dashboard) from firing N parallel /me checks or N redirects. */
let revalidating: Promise<boolean> | null = null;

/** Re-check the session against /auth/me exactly once. Resolves `true` if the
 *  token is still valid, `false` if it is now rejected (→ caller logs out). Any
 *  non-401 failure (network blip, 5xx) is treated as "still valid" so a flaky
 *  connection never logs the user out. */
function revalidateSession(): Promise<boolean> {
  if (!revalidating) {
    // Use a bare axios GET (not `api`) so this probe can never re-enter this
    // response interceptor — belt-and-braces on top of the isAuthEndpoint skip.
    const token = localStorage.getItem('muddato.session');
    revalidating = axios
      .get(`${BASE}/auth/me`, {
        headers: looksLikeJwt(token) ? { Authorization: `Bearer ${token}` } : undefined,
        timeout: 20_000,
      })
      .then(() => true)
      .catch((e: AxiosError) => (e.response?.status === 401 ? false : true))
      .finally(() => { revalidating = null; });
  }
  return revalidating;
}

/** Drop every stored trace of the session — the JWT AND the persisted
 *  tenant/impersonation state (`muddato.persist`) — so an expired session never
 *  leaks impersonation/active-tenant into the next login on a shared device (#158).
 *  Explicit logout already does this via the store reset(); this covers the
 *  EXPIRY paths (forceLogout, /auth/me 401, useMe's setSessionToken(null)). */
function dropStoredSession(): void {
  localStorage.removeItem('muddato.session');
  localStorage.removeItem('muddato.persist');
}

/** Hard sign-out from the interceptor. Mirrors lib/auth#logout but kept local to
 *  avoid an import cycle (auth.ts already imports from api.ts). Clears the JWT +
 *  persisted state and bounces to login — unless we're already on an /auth/ page. */
function forceLogout(): void {
  dropStoredSession();
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/auth/')) {
    window.location.assign('/auth/login');
  }
}

api.interceptors.response.use(
  (r) => r,
  async (err: AxiosError) => {
    const url = err.config?.url ?? '';
    const is401 = err.response?.status === 401;
    const hasToken = looksLikeJwt(localStorage.getItem('muddato.session'));

    // A 401 from /auth/me itself is conclusive: the token is invalid, drop it.
    // (We never re-validate the re-validation request — that would loop.)
    if (is401 && url.includes('/auth/me')) {
      dropStoredSession();
      return Promise.reject(err);
    }

    // A 401 from any *other* endpoint while we hold a token usually means the
    // 14-day JWT just expired. Previously we ignored these and the user was left
    // "logged-in-but-broken" (stale `me`, error toasts). Re-validate once against
    // /auth/me: if it also 401s, the session is truly dead → log out & redirect.
    // If /auth/me still passes, this was an isolated 401 (role race, transient)
    // and we surface it in-page as before. The module-level in-flight promise
    // guards against concurrent re-validation when many queries 401 together.
    if (is401 && hasToken && !isAuthEndpoint(url)) {
      const stillValid = await revalidateSession();
      if (!stillValid) forceLogout();
    }
    return Promise.reject(err);
  },
);

export function setSessionToken(token: string | null): void {
  if (token) localStorage.setItem('muddato.session', token);
  else dropStoredSession();
}

export function getSessionToken(): string | null {
  const t = localStorage.getItem('muddato.session');
  if (looksLikeJwt(t)) return t;
  if (t) dropStoredSession();
  return null;
}
