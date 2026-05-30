import { useTranslation } from 'react-i18next';
import { LogOut } from 'lucide-react';
import { Logo } from './Logo';
import { setSessionToken } from '@/lib/api';
import { isInsideTelegramClient } from '@/lib/telegram';

/**
 * Mobile topbar — desktop sidebar already shows the logo & search.
 *
 * Inside the Telegram WebApp we render NOTHING here: Telegram already provides
 * its own header bar with the Close (top-left) and Minimize + ⋮ (top-right)
 * controls, so our logo strip would just be a redundant second bar stealing the
 * scarcest space. The required top clearance for those floating buttons is
 * applied as padding on <main> in AppShell instead. Outside Telegram (plain
 * browser) we show a centered logo so nothing sits in the corners.
 *
 * Notification bell removed deliberately: every alert in Muddato (payment
 * received, installment due, broadcast, etc.) is delivered straight into the
 * user's Telegram chat with @MuddatoBot — that's the platform's whole point.
 */
export function TopBar() {
  if (isInsideTelegramClient()) return null;
  return (
    <header
      className="sticky top-0 z-30 flex items-center justify-center border-b border-line bg-cream/95 px-4 backdrop-blur md:hidden"
      style={{
        paddingTop: 'max(0.25rem, env(safe-area-inset-top))',
        minHeight: 'calc(3.5rem + env(safe-area-inset-top))',
      }}
    >
      <Logo size={24} />
    </header>
  );
}

function handleLogout() {
  setSessionToken(null);
  location.assign('/auth/login');
}

/**
 * Right-side action cluster used on every desktop page (page actions + logout).
 *
 * Logout is hidden inside the Telegram WebApp — initData would just re-log
 * the user in immediately, so the button only confuses people there.
 */
export function DesktopActionBar({ children }: { children?: React.ReactNode }) {
  const { t } = useTranslation();
  const insideTg = isInsideTelegramClient();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      {!insideTg && (
        <button
          onClick={handleLogout}
          className="flex h-10 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-[13px] font-medium text-ink-soft hover:bg-ink/5"
        >
          <span>{t('common.logout')}</span>
          <LogOut size={14} />
        </button>
      )}
    </div>
  );
}
