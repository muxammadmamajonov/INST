import { useAuth } from "./auth";
import type { TokenResponse } from "./types";

// API base resolution (tunnel-URL-agnostic):
//  - If VITE_API_BASE_URL is set, use it.
//  - Else if running on the raw Vite dev port (5173), talk to the API on :8000.
//  - Else use SAME ORIGIN (relative) — works behind nginx + cloudflared without
//    rebuilding when the tunnel URL changes.
const RAW = (import.meta.env.VITE_API_BASE_URL as string) || "";
const BASE = RAW || (location.port === "5173" ? "http://localhost:8000" : "");
const API = `${BASE}/api/v1`;

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { accessToken, principal, activeTenantId } = useAuth.getState();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  // Platform users impersonate a tenant for tenant-scoped endpoints.
  if (principal?.type === "platform" && activeTenantId && path.startsWith("/tenant/")) {
    headers["X-Tenant-Id"] = activeTenantId;
  }

  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, (data as any)?.detail || res.statusText, (data as any)?.code);
  }
  return data as T;
}

export const api = {
  get: <T>(p: string) => request<T>("GET", p),
  post: <T>(p: string, b?: unknown) => request<T>("POST", p, b),
  put: <T>(p: string, b?: unknown) => request<T>("PUT", p, b),
  patch: <T>(p: string, b?: unknown) => request<T>("PATCH", p, b),
  del: <T>(p: string) => request<T>("DELETE", p),
};

// --- Auth bootstrap ---
export async function authTelegram(initData: string, botScope: string, tenantId?: string) {
  return request<TokenResponse>("POST", "/auth/telegram", {
    init_data: initData,
    bot_scope: botScope,
    tenant_id: tenantId,
  });
}

export async function authDev(scope: string, opts: { tenant_id?: string; role?: string; telegram_id?: number } = {}) {
  return request<TokenResponse>("POST", "/auth/dev", { scope, ...opts });
}

/**
 * Telegram Login Widget callback — POSTs the user payload (id + signed hash)
 * to the API, which verifies HMAC-SHA256 against the bot token and returns
 * a JWT. Used by the muddato.uz landing page.
 */
export interface TelegramWebUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

export async function authTelegramWeb(user: TelegramWebUser) {
  return request<TokenResponse>("POST", "/auth/telegram-web", user);
}

export function fileUrl(fileId: string): string {
  const token = useAuth.getState().accessToken;
  return `${API}/files/${fileId}/download${token ? `?_t=${token.slice(-8)}` : ""}`;
}
