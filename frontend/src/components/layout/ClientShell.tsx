import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { MobileBottomNav, type BottomNavItem } from './MobileBottomNav';
import { SkipLink } from '@/components/a11y/SkipLink';
import { isInsideTelegramClient } from '@/lib/telegram';

/**
 * Customer (mijoz) shell — a centered mobile-app frame, NOT the admin AppShell.
 * The client is a Telegram Mini-App: phone-first, no admin sidebar. On a wide
 * screen it presents as a centered column with a slim logo bar + bottom tabs,
 * so a customer never sees an admin console. Inside Telegram the logo bar is
 * hidden (TG draws its own header) and top clearance is reserved for the
 * floating Close / ⋮ buttons.
 */
export function ClientShell({ navItems, children }: { navItems: BottomNavItem[]; children: ReactNode }) {
  const insideTg = isInsideTelegramClient();
  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SkipLink />
      {!insideTg && (
        <header
          className="sticky top-0 z-30 flex items-center justify-center border-b border-line bg-surface/95 backdrop-blur"
          style={{
            paddingTop: 'max(0.25rem, env(safe-area-inset-top))',
            minHeight: 'calc(3.5rem + env(safe-area-inset-top))',
          }}
        >
          <Logo size={24} />
        </header>
      )}
      <main
        id="main"
        tabIndex={-1}
        className="flex-1 px-4 pb-28 pt-6 focus:outline-none"
        style={{ paddingTop: insideTg ? 'calc(env(safe-area-inset-top) + 3.25rem)' : '1.5rem' }}
      >
        <div className="mx-auto w-full max-w-md">{children}</div>
      </main>
      <MobileBottomNav items={navItems} alwaysShow />
    </div>
  );
}
