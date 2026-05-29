import { useTranslation } from 'react-i18next';
import { LogOut } from 'lucide-react';
import { Logo } from './Logo';
import { SearchInput } from '@/components/ui/SearchInput';
import { setSessionToken } from '@/lib/api';
import { isInsideTelegramClient } from '@/lib/telegram';

/**
 * Mobile topbar — desktop sidebar already shows the logo & search.
 *
 * The logo is centered: inside the Telegram WebApp the client overlays its own
 * controls in the top corners (close on the left, minimize + ⋮ on the right),
 * so anything we put there would collide with them.
 *
 * Notification bell removed deliberately: every alert in Muddato (payment
 * received, installment due, broadcast, etc.) is delivered straight into the
 * user's Telegram chat with @MuddatoBot — that's the platform's whole point.
 * A web bell would just be a second-class duplicate that goes stale.
 */
export function TopBar() {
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
 * Right-side action cluster used on every desktop page (search + actions).
 *
 * Logout is hidden inside the Telegram WebApp — initData would just re-log
 * the user in immediately, so the button only confuses people there.
 */
export function DesktopActionBar({ children }: { children?: React.ReactNode }) {
  const { t } = useTranslation();
  const insideTg = isInsideTelegramClient();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput className="hidden w-[280px] md:flex lg:w-[360px]" placeholder={t('common.search')} />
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
