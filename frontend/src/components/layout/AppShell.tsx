import type { ReactNode } from 'react';
import { Sidebar, type SidebarItem } from './Sidebar';
import { MobileBottomNav, type BottomNavItem } from './MobileBottomNav';
import { TopBar } from './TopBar';
import { isInsideTelegramClient } from '@/lib/telegram';

interface Props {
  sidebarItems: SidebarItem[];
  bottomNavItems: BottomNavItem[];
  contextCard?: ReactNode;
  children: ReactNode;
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
      <Sidebar items={sidebarItems} contextCard={contextCard} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main
          className="flex-1 px-4 pb-24 pt-6 md:px-10 md:pb-10 md:pt-10"
          style={{ paddingTop: mainPaddingTop }}
        >
          <div className="mx-auto w-full max-w-content">{children}</div>
        </main>
      </div>

      <MobileBottomNav items={bottomNavItems} allItems={sidebarItems} />
    </div>
  );
}
