import { NavLink } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface BottomNavItem {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
}

/** Mobile bottom-bar — at most 5 items. The active item gets the accent block. */
export function MobileBottomNav({ items }: { items: BottomNavItem[] }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 gap-1 border-t border-line bg-surface/95 backdrop-blur pb-[max(8px,env(safe-area-inset-bottom))] pt-2 md:hidden">
      {items.slice(0, 5).map(({ key, to, label, icon: Icon }) => (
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
    </nav>
  );
}
