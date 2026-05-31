import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'ghost' | 'soft' | 'dark' | 'outline' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  /** Show a spinner and disable the button while an async action runs. */
  loading?: boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-[color:var(--c-accent-fill)] text-accent-ink hover:brightness-105 active:brightness-95',
  dark:    'bg-ink text-white hover:bg-ink/90',
  ghost:   'bg-transparent text-ink hover:bg-ink/5',
  soft:    'bg-line text-ink hover:bg-ink/10',
  outline: 'border border-line text-ink hover:bg-ink/5',
  danger:  'bg-danger text-white hover:brightness-105',
};

const sizes: Record<Size, string> = {
  // Touch-friendly heights — bumped sm to 36px and md to 44px on coarse pointers
  // is handled per-call; defaults stay compact for dense desktop toolbars.
  sm: 'h-9  px-3 text-[13px] rounded-lg',
  md: 'h-10 px-4 text-sm    rounded-xl',
  lg: 'h-12 px-5 text-base  rounded-xl',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', block, loading, disabled, children, ...rest }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium tracking-tight transition select-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30 focus-visible:ring-offset-1 focus-visible:ring-offset-cream',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 size={size === 'lg' ? 16 : 14} className="animate-spin" />}
      {children}
    </button>
  ),
);
Button.displayName = 'Button';
