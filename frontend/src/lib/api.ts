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
    if (err.response?.status === 401) {
      // Drop the bad token, but leave navigation to the router so we don't
      // race with React's render. A blunt location.assign here used to spawn
      // the "Yuklanmoqda…" loop in Telegram's webview.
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
