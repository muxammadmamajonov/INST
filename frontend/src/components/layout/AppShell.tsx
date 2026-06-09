import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Sidebar, type SidebarItem } from './Sidebar';
import { SkipLink } from '@/components/a11y/SkipLink';
import { MobileBottomNav, type BottomNavItem } from './MobileBottomNav';
import { TopBar } from './TopBar';
import { isInsideTelegramClient } from '@/lib/telegram';
import { useSession } from '@/store/session';

interface Props {
  sidebarItems: SidebarItem[];
  bottomNavItems: BottomNavItem[];
  contextCard?: ReactNode;
  children: ReactNode;
}

/** Banner shown when a platform admin is viewing a tenant's dashboard. */
function ImpersonationBanner() {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const { impersonating, impersonatingName, exitTenant } = useSession();
  if (!impersonating) return null;
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  return (
    <div className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-ink px-4 py-2 text-[13px] text-white md:px-10">
      <span className="truncate">
        {t('impersonation.viewing', { name: impersonatingName ?? '', defaultValue: `Ko‘rilmoqda: ${impersonatingName ?? ''}` })}
      </span>
      <button onClick={() => { exitTenant(); nav(`/${lng}/platform/overview`); }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-white/15 px-3 py-1 font-medium hover:bg-white/25">
        <LogOut size={13} /> {t('impersonation.exit', 'Chiqish')}
      </button>
    </div>
  );
}

/**
 * Responsive shell:
 *  • ≥ md  → sidebar (280px) + main
 *  • <  md → topbar + main + bottom nav
 */
export function AppShell({ sidebarItems, bottomNavItems, contextCard, children }: Props) {
  const insideTg = isInsideTelegramClient();
  // Inside Telegram the mobile <TopBar> is hidden, so reserve clearance here so
  // the first content row (and MobileHeader's back/＋ controls) never sits under
  // Telegram's floating Close / Minimize / ⋮ buttons in the top corners.
  const mainPaddingTop = insideTg
    ? 'calc(env(safe-area-inset-top) + 3.5rem)'
    : 'max(1.5rem, calc(env(safe-area-inset-top) + 0.5rem))';
  return (
    <div className="flex min-h-screen w-full bg-cream">
      <SkipLink />
      <Sidebar items={sidebarItems} contextCard={contextCard} />

      <div className="flex min-w-0 flex-1 flex-col">
        <ImpersonationBanner />
        <TopBar />
        <main
          id="main"
          tabIndex={-1}
          className="flex-1 px-4 pb-24 pt-6 md:px-10 md:pb-10 md:pt-10 focus:outline-none"
          style={{ paddingTop: mainPaddingTop }}
        >
          <div className="mx-auto w-full max-w-content">{children}</div>
        </main>
      </div>

      <MobileBottomNav items={bottomNavItems} allItems={sidebarItems} />
    </div>
  );
}
