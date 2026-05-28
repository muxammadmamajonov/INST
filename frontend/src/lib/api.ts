/** Axios client preconfigured for the Muddato backend. */
import axios, { AxiosError, type AxiosInstance } from 'axios';

const BASE = import.meta.env.VITE_API_BASE ?? '/api';

export const api: AxiosInstance = axios.create({
  baseURL: BASE,
  withCredentials: true,
  timeout: 20_000,
});

/** Attach the session JWT — kept in localStorage for simplicity (httpOnly cookie is set by backend too). */
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('muddato.session');
  if (token) {
    config.headers.set?.('Authorization', `Bearer ${token}`);
  }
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
  return localStorage.getItem('muddato.session');
}
