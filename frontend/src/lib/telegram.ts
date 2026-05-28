/** Helpers for working with the Telegram Mini App SDK injected into our page. */

export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: TelegramWebAppUser; start_param?: string };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: Record<string, string>;
  isExpanded: boolean;
  viewportHeight: number;
  ready: () => void;
  expand: () => void;
  close: () => void;
  HapticFeedback?: { impactOccurred: (style: string) => void };
  MainButton?: { setText: (s: string) => void; show: () => void; hide: () => void; onClick: (cb: () => void) => void };
  BackButton?: { show: () => void; hide: () => void; onClick: (cb: () => void) => void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
    TelegramWebviewProxy?: unknown;
  }
}

/** True if the page is hosted inside the Telegram client.
 *
 * Multiple signals because no single one fires across every Telegram client:
 *  • `TelegramWebviewProxy`       — iOS wrapper
 *  • `TelegramWebviewProxyProto`  — Android wrapper
 *  • `Telegram.WebApp.platform`   — SDK fills this once it parses launch
 *                                    parameters; anything except "unknown"
 *                                    is a real Telegram client
 *  • URL fragment / query         — present on the very first request,
 *                                    stripped by React Router's first nav,
 *                                    so the fallbacks above must catch us
 *                                    after that point.
 */
export function isInsideTelegramClient(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  if (w.TelegramWebviewProxy) return true;
  if (w.TelegramWebviewProxyProto) return true;
  const plat = window.Telegram?.WebApp?.platform;
  if (plat && plat !== 'unknown') return true;
  const ua = navigator.userAgent ?? '';
  if (/Telegram/i.test(ua)) return true;
  return /[#&?]tgWebAppData=/.test(location.hash + location.search);
}

/** Best-effort detection — returns the WebApp handle once it's been initialised. */
export function getTelegramWebApp(): TelegramWebApp | null {
  const wa = typeof window === 'undefined' ? undefined : window.Telegram?.WebApp;
  if (!wa) return null;
  if (!wa.initData || wa.initData.length < 8) return null;
  return wa;
}

/** True iff we have a usable signed initData payload. */
export function hasUsableInitData(): boolean {
  return getTelegramWebApp() !== null;
}

/** Backwards-compatible alias for the public surface. */
export const isInsideTelegram = isInsideTelegramClient;

/**
 * Wait until ``window.Telegram.WebApp.initData`` is populated by the SDK.
 * The SDK script is included in index.html so this typically resolves
 * immediately — but on slower devices we poll for a short window.
 */
export async function waitForInitData(maxMs = 2500): Promise<TelegramWebApp | null> {
  const deadline = Date.now() + maxMs;
  // Telegram exposes ``WebApp.initData`` synchronously once its script runs.
  while (Date.now() < deadline) {
    const wa = getTelegramWebApp();
    if (wa) return wa;
    if (!isInsideTelegramClient() && Date.now() > deadline - maxMs + 200) {
      // No Telegram context at all — short-circuit so browser visitors don't pay.
      return null;
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  return null;
}

export const BOT_USERNAME      = import.meta.env.VITE_TELEGRAM_BOT_USERNAME ?? 'MuddatoBot';
export const TG_CLIENT_ID      = import.meta.env.VITE_TELEGRAM_CLIENT_ID    ?? '8820628022';
export const SUPPORT_USERNAME  = 'MuddatoSupport';
export const CHANNEL_USERNAME  = 'muddato';

/** Deep-link that opens the bot's chat in the Telegram client (or t.me web fallback). */
export function openInTelegramUrl(startParam = 'login'): string {
  return `https://t.me/${BOT_USERNAME}?start=${encodeURIComponent(startParam)}`;
}
export const botDeepLink = openInTelegramUrl;
