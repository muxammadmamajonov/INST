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
    localStorage.removeItem('muddato.session');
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

api.interceptors.response.use(
  (r) => r,
  (err: AxiosError) => {
    // Only the canonical /auth/me 401 truly means "token is invalid". Random
    // 401s from data endpoints (e.g. a role check race, a stale connection,
    // a CORS preflight quirk) should NOT silently log the user out. They get
    // surfaced as in-page errors instead.
    const url = err.config?.url ?? '';
    if (err.response?.status === 401 && url.includes('/auth/me')) {
      localStorage.removeItem('muddato.session');
    }
    return Promise.reject(err);
  },
);

export function setSessionToken(token: string | null): void {
  if (token) localStorage.setItem('muddato.session', token);
  else localStorage.removeItem('muddato.session');
}

export function getSessionToken(): string | null {
  const t = localStorage.getItem('muddato.session');
  if (looksLikeJwt(t)) return t;
  if (t) localStorage.removeItem('muddato.session');
  return null;
}
