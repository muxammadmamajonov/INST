import { useTranslation } from 'react-i18next';
import { HelpCircle, LogOut, Search } from 'lucide-react';
import { Logo } from './Logo';
import { SearchInput } from '@/components/ui/SearchInput';
import { IconBtn } from '@/components/ui/IconBtn';
import { setSessionToken } from '@/lib/api';
import { isInsideTelegramClient } from '@/lib/telegram';

/**
 * Mobile topbar — desktop sidebar already shows the logo & search.
 *
 * Notification bell removed deliberately: every alert in Muddato (payment
 * received, installment due, broadcast, etc.) is delivered straight into the
 * user's Telegram chat with @MuddatoBot — that's the platform's whole point.
 * A web bell would just be a second-class duplicate that goes stale.
 */
export function TopBar() {
  const { t } = useTranslation();
  return (
    <header
      className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-cream/95 px-4 backdrop-blur md:hidden"
      style={{
        paddingTop: 'max(0.25rem, env(safe-area-inset-top))',
        minHeight: 'calc(3.5rem + env(safe-area-inset-top))',
      }}
    >
      <Logo size={24} />
      <div className="ml-auto flex items-center gap-1.5">
        <IconBtn aria-label={t('common.search')}><Search size={16} /></IconBtn>
      </div>
    </header>
  );
}

function handleLogout() {
  setSessionToken(null);
  location.assign('/auth/login');
}

/**
 * Right-side action cluster used on every desktop page (search + help).
 *
 * Logout is hidden inside the Telegram WebApp — initData would just re-log
 * the user in immediately, so the button only confuses people there.
 */
export function DesktopActionBar({ children }: { children?: React.ReactNode }) {
  const { t } = useTranslation();
  const insideTg = isInsideTelegramClient();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput className="w-[280px] lg:w-[360px]" placeholder={t('common.search')} />
      <IconBtn aria-label={t('common.help')}><HelpCircle size={16} /></IconBtn>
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
