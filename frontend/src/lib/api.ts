import { useAuth } from "./auth";
import type { TokenResponse } from "./types";

// API base resolution:
//  - Explicit VITE_API_BASE_URL always wins.
//  - Localhost dev (port 5173) → backend on :8000.
//  - Telegram Mini App / Cloudflare Pages / muddato.uz → the Fly backend.
//  - Anywhere else → SAME ORIGIN (legacy nginx + cloudflared setups).
//
// Cloudflare Pages serves an SPA fallback for `/*` so same-origin
// `/api/v1/...` returns HTML, not JSON — JSON.parse then crashes the app.
// Hardcoding the Fly host for known production origins prevents that.
const PROD_API_HOST = "https://installment-saas.fly.dev";
const RAW = (import.meta.env.VITE_API_BASE_URL as string) || "";

function resolveBase(): string {
  if (RAW) return RAW;
  if (typeof location === "undefined") return "";
  if (location.port === "5173") return "http://localhost:8000";
  const host = location.hostname;
  // Anything served from a Cloudflare Pages alias OR the canonical domain
  // must call the Fly backend explicitly (SPA fallback would serve HTML).
  if (
    host.endsWith(".pages.dev") ||
    host === "muddato.uz" ||
    host.endsWith(".muddato.uz") ||
    // Telegram opens the WebApp at the configured WEB_BASE_URL — same logic.
    host === "muddato.pages.dev"
  ) {
    return PROD_API_HOST;
  }
  return "";
}

const BASE = resolveBase();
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

  // Defensive: if some upstream proxy (or a misconfigured SPA fallback) returns
  // an HTML body with a 2xx status, JSON.parse would silently yield {} and the
  // rest of the app would consume {} as if it were the expected shape. Detect
  // and surface as a clear error instead.
  const ctype = res.headers.get("content-type") ?? "";
  if (!ctype.includes("application/json") && !ctype.includes("application/problem+json")) {
    throw new ApiError(res.status, `Unexpected response (${ctype || "no content-type"})`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // 401 = JWT is stale, expired, or signed with an old key (e.g. after a
    // deploy). Self-heal: drop the persisted auth so the next render kicks
    // the user back to /login. We do this only when there WAS a token —
    // an unauthenticated request can legitimately 401 without needing a
    // page reload.
    if (res.status === 401 && useAuth.getState().accessToken) {
      try {
        useAuth.getState().logout();
      } catch {}
      // Defer the reload one tick so the throw still flows up to query
      // boundaries that want to render their own error state if the user
      // is mid-action.
      setTimeout(() => {
        if (typeof location !== "undefined" && location.pathname !== "/login") {
          location.assign("/login");
        }
      }, 0);
    }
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

// --- Public (unauthenticated, used by the marketing site) ---
export interface PublicPlan {
  id: string;
  name: string;
  name_ru: string | null;
  slug: string;
  description: string | null;
  description_ru: string | null;
  price: string;
  currency: string;
  billing_period_days: number;
  demo_available: boolean;
  demo_days: number;
  client_limit: number | null;
  active_installment_limit: number | null;
  product_limit: number | null;
  admin_limit: number | null;
  storage_limit_mb: number | null;
  broadcast_enabled: boolean;
  analytics_level: string;
  platform_ads_enabled: boolean;
  features: Record<string, unknown>;
  sort_order: number;
}

export async function publicPlans() {
  return request<PublicPlan[]>("GET", "/public/plans");
}

export function fileUrl(fileId: string): string {
  const token = useAuth.getState().accessToken;
  return `${API}/files/${fileId}/download${token ? `?_t=${token.slice(-8)}` : ""}`;
}
