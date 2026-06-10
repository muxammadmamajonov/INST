import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Lock, MoreHorizontal, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { isSubpagePath } from '@/lib/nav';
import { isInsideTelegramClient } from '@/lib/telegram';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import type { SidebarItem } from './Sidebar';

export interface BottomNavItem {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  /** (#424) Alternate path that should also highlight this tab — e.g. the
   *  client Home tab targets /me/home (Welcome decides the landing) but a
   *  returning customer lives on /me/my after its redirect. */
  activeAlias?: string;
}

interface Props {
  /** The 4 quick-access tabs shown directly in the bar. */
  items: BottomNavItem[];
  /** The full persona nav — surfaced through the "More" sheet so no page is unreachable on mobile. */
  allItems?: SidebarItem[];
  /** Show on all widths (not just mobile) — used by the client mini-app frame,
   *  which has no desktop sidebar. Bar is centered on wide screens. */
  alwaysShow?: boolean;
}

/**
 * Mobile bottom-bar — up to 4 quick tabs plus a "More" button that opens a
 * sheet with every nav item. Without the sheet the personas with >5 pages
 * (platform/tenant each have 12) would leave most pages unreachable on phones.
 */
export function MobileBottomNav({ items, allItems, alwaysShow }: Props) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // While the soft keyboard is up, the fixed bar floats over the content on iOS
  // and crowds the input on Android — hide it until typing finishes.
  const keyboardOpen = useKeyboardOpen();

  // (#33) The tab bar belongs on top-level pages only. On drill-down subpages
  // (e.g. /me/installments/:id) hide it — the page's own Back is the nav — so we
  // stop carrying a persistent bar + "More" sheet onto every screen.
  const isSubpage = isSubpagePath(pathname, [...items, ...(allItems ?? [])].map((i) => i.to));

  const quick = items.slice(0, 4);
  const quickKeys = new Set(quick.map((i) => i.key));
  // The "More" page only lists pages NOT already in the quick bar — no dupes.
  const moreItems = (allItems ?? []).filter((i) => !quickKeys.has(i.key));
  const hasMore = moreItems.length > 0;
  const cols = quick.length + (hasMore ? 1 : 0);

  // Hidden on subpages (see above) — render nothing so the drill-down is full-height.
  if (isSubpage) return null;

  return (
    <>
      <nav
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-md gap-1 border-t border-line bg-surface/95 backdrop-blur pb-[max(8px,env(safe-area-inset-bottom))] pt-2',
          !alwaysShow && 'md:hidden',
          keyboardOpen && 'hidden',
        )}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {quick.map(({ key, to, label, icon: Icon, activeAlias }) => {
          // (#424) Treat the alias path as "here" too, so the highlighted tab
          // matches the visible screen after a resolved redirect.
          const aliasActive = !!activeAlias && pathname === activeAlias;
          return (
            <NavLink
              key={key}
              to={to}
              end
              className={({ isActive }) => cn(
                'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                isActive || aliasActive ? 'text-[color:var(--c-accent-strong)]' : 'text-muted',
              )}
            >
              {({ isActive }) => (
                <>
                  <span className={cn(
                    'grid h-8 w-12 place-items-center rounded-lg transition',
                    isActive || aliasActive ? 'bg-[color:var(--c-accent-soft)] text-[color:var(--c-accent-strong)]' : 'bg-transparent',
                  )}>
                    <Icon size={18} />
                  </span>
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          );
        })}
        {hasMore && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted"
          >
            <span className="grid h-8 w-12 place-items-center rounded-lg">
              <MoreHorizontal size={18} />
            </span>
            <span>{t('common.more', 'Yana')}</span>
          </button>
        )}
      </nav>

      {open && hasMore && (
        <MorePage items={moreItems} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/** Full-screen "More" page (not a bottom sheet) — feels like a real page with a
 *  back button. Reserves top clearance for Telegram's floating controls. */
function MorePage({ items, onClose }: { items: SidebarItem[]; onClose: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const insideTg = isInsideTelegramClient();
  const headerPad = insideTg
    ? 'calc(env(safe-area-inset-top) + 3.5rem)'
    : 'max(0.75rem, env(safe-area-inset-top))';

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-cream md:hidden">
      <div
        className="flex items-center gap-2 border-b border-line bg-surface px-4 pb-3"
        style={{ paddingTop: headerPad }}
      >
        <button onClick={onClose} aria-label={t('common.back', 'Orqaga')}
                className="grid h-9 w-9 place-items-center rounded-xl text-ink-soft hover:bg-ink/5">
          <ArrowLeft size={18} />
        </button>
        <span className="text-base font-semibold">{t('common.menu', 'Menyu')}</span>
      </div>
      <div className="flex-1 overflow-y-auto p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <ul className="mx-auto w-full max-w-lg overflow-hidden rounded-card border border-line bg-surface divide-y divide-line">
          {items.map(({ key, to, label, icon: Icon, locked }) => (
            locked ? (
              <li key={key} className="flex items-center gap-3 px-4 py-3.5 text-muted">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cream"><Icon size={18} /></span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
                <Lock size={14} className="shrink-0" />
              </li>
            ) : (
              <li key={key}>
                <NavLink
                  to={to}
                  end
                  onClick={onClose}
                  className={({ isActive }) => cn(
                    'flex items-center gap-3 px-4 py-3.5 transition',
                    isActive ? 'bg-ink/5' : 'hover:bg-ink/5',
                  )}
                >
                  {({ isActive }) => (
                    <>
                      <span className={cn(
                        'grid h-9 w-9 shrink-0 place-items-center rounded-xl',
                        isActive ? 'bg-ink text-white' : 'bg-[color:var(--c-accent-soft)] text-[color:var(--c-accent-strong)]',
                      )}>
                        <Icon size={18} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
                      <ChevronRight size={16} className="shrink-0 text-muted" />
                    </>
                  )}
                </NavLink>
              </li>
            )
          ))}
        </ul>
      </div>
    </div>
  );
}
