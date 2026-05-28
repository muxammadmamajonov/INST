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
  }
}

/** Best-effort detection — returns the WebApp handle only if we're really inside Telegram. */
export function getTelegramWebApp(): TelegramWebApp | null {
  const wa = typeof window === 'undefined' ? undefined : window.Telegram?.WebApp;
  if (!wa) return null;
  // Telegram always sets `initData` (signed) — heuristic check.
  if (!wa.initData || wa.initData.length < 8) return null;
  return wa;
}

/** True iff the page is open inside the Telegram client (not just a browser). */
export function isInsideTelegram(): boolean {
  return getTelegramWebApp() !== null;
}

/** Inject the official Telegram WebApp SDK script if it isn't already present. */
export function ensureTelegramSdk(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  if (window.Telegram?.WebApp) return Promise.resolve();
  if (document.querySelector('script[data-tg-sdk]')) return Promise.resolve();
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://telegram.org/js/telegram-web-app.js';
    s.async = true;
    s.dataset.tgSdk = '1';
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.head.appendChild(s);
  });
}

export const BOT_USERNAME = import.meta.env.VITE_TELEGRAM_BOT_USERNAME ?? 'MuddatoBot';

/** Deep-link that opens the bot's chat in the Telegram client (or t.me web fallback). */
export function openInTelegramUrl(startParam = 'login'): string {
  return `https://t.me/${BOT_USERNAME}?start=${encodeURIComponent(startParam)}`;
}
