/** Helpers for working with the Telegram Mini App SDK injected into our page. */
/** Best-effort detection — returns the WebApp handle only if we're really inside Telegram. */
export function getTelegramWebApp() {
    const wa = typeof window === 'undefined' ? undefined : window.Telegram?.WebApp;
    if (!wa)
        return null;
    // Telegram always sets `initData` (signed) — heuristic check.
    if (!wa.initData || wa.initData.length < 8)
        return null;
    return wa;
}
/** True iff the page is open inside the Telegram client (not just a browser). */
export function isInsideTelegram() {
    return getTelegramWebApp() !== null;
}
/** Inject the official Telegram WebApp SDK script if it isn't already present. */
export function ensureTelegramSdk() {
    if (typeof document === 'undefined')
        return Promise.resolve();
    if (window.Telegram?.WebApp)
        return Promise.resolve();
    if (document.querySelector('script[data-tg-sdk]'))
        return Promise.resolve();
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
export function openInTelegramUrl(startParam = 'login') {
    return `https://t.me/${BOT_USERNAME}?start=${encodeURIComponent(startParam)}`;
}
