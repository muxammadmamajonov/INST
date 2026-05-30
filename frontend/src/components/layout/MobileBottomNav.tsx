import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Lock, MoreHorizontal, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import type { SidebarItem } from './Sidebar';

export interface BottomNavItem {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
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
  const [open, setOpen] = useState(false);

  const quick = items.slice(0, 4);
  const quickKeys = new Set(quick.map((i) => i.key));
  const hasMore = (allItems ?? []).some((i) => !quickKeys.has(i.key));
  const cols = quick.length + (hasMore ? 1 : 0);

  return (
    <>
      <nav
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-md gap-1 border-t border-line bg-surface/95 backdrop-blur pb-[max(8px,env(safe-area-inset-bottom))] pt-2',
          !alwaysShow && 'md:hidden',
        )}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {quick.map(({ key, to, label, icon: Icon }) => (
          <NavLink
            key={key}
            to={to}
            end
            className={({ isActive }) => cn(
              'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
              isActive ? 'text-accent' : 'text-muted',
            )}
          >
            {({ isActive }) => (
              <>
                <span className={cn(
                  'grid h-8 w-12 place-items-center rounded-lg transition',
                  isActive ? 'bg-[color:var(--c-accent-soft)] text-accent' : 'bg-transparent',
                )}>
                  <Icon size={18} />
                </span>
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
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
        <MoreSheet items={allItems ?? []} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function MoreSheet({ items, onClose }: { items: SidebarItem[]; onClose: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] md:hidden">
      <button
        type="button"
        aria-label={t('common.close', 'Yopish')}
        onClick={onClose}
        className="absolute inset-0 bg-ink/60 backdrop-blur-sm"
      />
      <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl bg-surface pb-[max(16px,env(safe-area-inset-bottom))] shadow-pop animate-in slide-in-from-bottom">
        <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-5 py-4">
          <span className="text-base font-semibold">{t('common.menu', 'Menyu')}</span>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl text-ink-soft hover:bg-ink/5"><X size={18} /></button>
        </div>
        <div className="grid grid-cols-3 gap-2 p-4">
          {items.map(({ key, to, label, icon: Icon, locked }) => (
            locked ? (
              <div key={key} className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-cream px-2 py-4 text-center text-muted">
                <Icon size={22} />
                <span className="text-[12px] font-medium leading-tight">{label}</span>
                <Lock size={12} />
              </div>
            ) : (
              <NavLink
                key={key}
                to={to}
                end
                onClick={onClose}
                className={({ isActive }) => cn(
                  'flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-center transition',
                  isActive
                    ? 'border-transparent bg-ink text-white'
                    : 'border-line bg-surface text-ink hover:bg-ink/5',
                )}
              >
                <Icon size={22} />
                <span className="text-[12px] font-medium leading-tight">{label}</span>
              </NavLink>
            )
          ))}
        </div>
      </div>
    </div>
  );
}
