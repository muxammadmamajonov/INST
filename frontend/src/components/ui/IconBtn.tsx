import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  dot?: boolean;
}

/** Compact icon-only button used in the topbar (notification bell, help, etc.). */
export const IconBtn = forwardRef<HTMLButtonElement, Props>(
  ({ className, dot, children, ...rest }, ref) => (
    <button
      ref={ref}
      className={cn(
        'relative grid h-10 w-10 tap-target place-items-center rounded-xl border border-line bg-surface text-ink-soft transition hover:bg-ink/5 hover:text-ink',
        className,
      )}
      {...rest}
    >
      {children}
      {dot && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent" />}
    </button>
  ),
);
IconBtn.displayName = 'IconBtn';
