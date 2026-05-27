// Telegram WebApp bridge. Exposes initData + theme helpers, with a graceful
// fallback for running in a normal browser during development.

interface TelegramSafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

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
  // Bot API 8.0+ — safe-area insets (status bar) + content-safe-area insets
  // (Telegram's own Close/Minimize/3-dot buttons overlap). Both reported in CSS px.
  safeAreaInset?: TelegramSafeArea;
  contentSafeAreaInset?: TelegramSafeArea;
  onEvent?: (event: string, handler: () => void) => void;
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

function applySafeAreaCssVars() {
  // In Telegram fullscreen (Bot API 8.0+) the Close/Minimize/3-dot buttons sit
  // on top of our content. Mirror Telegram's safe-area + content-safe-area
  // insets into CSS variables so Layout/header can pad around them.
  const w = tg();
  const root = document.documentElement;
  const safe = w?.safeAreaInset ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const content = w?.contentSafeAreaInset ?? { top: 0, right: 0, bottom: 0, left: 0 };
  // Combined top inset = status bar + Telegram's controls overlap.
  root.style.setProperty("--tg-safe-top", `${(safe.top || 0) + (content.top || 0)}px`);
  root.style.setProperty("--tg-safe-bottom", `${(safe.bottom || 0) + (content.bottom || 0)}px`);
  root.style.setProperty("--tg-safe-left", `${(safe.left || 0) + (content.left || 0)}px`);
  root.style.setProperty("--tg-safe-right", `${(safe.right || 0) + (content.right || 0)}px`);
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
    // Initial safe-area read + re-read on orientation / mode changes.
    applySafeAreaCssVars();
    try {
      w.onEvent?.("safeAreaChanged", applySafeAreaCssVars);
      w.onEvent?.("contentSafeAreaChanged", applySafeAreaCssVars);
      w.onEvent?.("fullscreenChanged", applySafeAreaCssVars);
      w.onEvent?.("viewportChanged", applySafeAreaCssVars);
    } catch {}
  } else {
    // Browser fallback: zero insets so CSS calc() doesn't yield NaN.
    const root = document.documentElement;
    root.style.setProperty("--tg-safe-top", "0px");
    root.style.setProperty("--tg-safe-bottom", "0px");
    root.style.setProperty("--tg-safe-left", "0px");
    root.style.setProperty("--tg-safe-right", "0px");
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
