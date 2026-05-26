// Telegram WebApp bridge. Exposes initData + theme helpers, with a graceful
// fallback for running in a normal browser during development.

interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; last_name?: string }; start_param?: string };
  ready: () => void;
  expand: () => void;
  colorScheme: "light" | "dark";
  themeParams: Record<string, string>;
  MainButton: any;
  BackButton: any;
  HapticFeedback?: { impactOccurred: (s: string) => void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function tg(): TelegramWebApp | undefined {
  return window.Telegram?.WebApp;
}

export function isTelegram(): boolean {
  const w = tg();
  return !!w && !!w.initData;
}

export function initTelegram() {
  const w = tg();
  if (w) {
    w.ready();
    w.expand();
  }
}

export function getInitData(): string {
  return tg()?.initData ?? "";
}

// The Mini App is launched with a start_param that may encode the tenant id,
// e.g. tenant_<uuid>, so the tenant-scoped Mini App knows its tenant.
export function getStartParam(): string | undefined {
  return tg()?.initDataUnsafe?.start_param;
}

export function isLocalhost(): boolean {
  return ["localhost", "127.0.0.1"].includes(window.location.hostname);
}

// Resolve which surface this Mini App is for. Tenant bots open the app with
// ?scope=tenant&tenant=<uuid> (web_app button URL); the constructor bot opens
// it plain (constructor scope). Falls back to start_param (tenant_<uuid>).
export function getScopeAndTenant(): { scope: "constructor" | "tenant"; tenantId?: string } {
  const q = new URLSearchParams(window.location.search);
  if (q.get("scope") === "tenant" && q.get("tenant")) {
    return { scope: "tenant", tenantId: q.get("tenant")! };
  }
  const sp = getStartParam() || "";
  if (sp.startsWith("tenant_")) return { scope: "tenant", tenantId: sp.replace("tenant_", "") };
  return { scope: "constructor" };
}
