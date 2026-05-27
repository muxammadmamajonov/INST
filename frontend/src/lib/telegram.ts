// Telegram WebApp bridge. Exposes initData + theme helpers, with a graceful
// fallback for running in a normal browser during development.

interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; last_name?: string }; start_param?: string };
  ready: () => void;
  expand: () => void;
  // Bot API 7.7+ — block vertical swipes that minimize the Mini App by accident.
  disableVerticalSwipes?: () => void;
  // Bot API 8.0+ — true fullscreen on mobile (covers the status bar / nav bar).
  requestFullscreen?: () => void;
  isFullscreen?: boolean;
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  colorScheme: "light" | "dark";
  themeParams: Record<string, string>;
  MainButton: any;
  BackButton: any;
  HapticFeedback?: { impactOccurred: (s: string) => void };
  version?: string;
  platform?: string;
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
    // Bot API 7.7+: stop accidental swipe-down dismissals.
    try { w.disableVerticalSwipes?.(); } catch {}
    // Bot API 8.0+: actual fullscreen (covers status/nav bars on mobile).
    // Calls are wrapped because older Telegram clients throw on unknown methods.
    try { w.requestFullscreen?.(); } catch {}
  }
}

/** Browser fullscreen — Telegram-independent. Must be called from a user gesture. */
export async function requestBrowserFullscreen() {
  const el: any = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (req && !document.fullscreenElement) {
    try { await req.call(el); } catch {}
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
