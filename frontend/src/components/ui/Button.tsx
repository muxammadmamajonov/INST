import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'ghost' | 'soft' | 'dark' | 'outline' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  block?: boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-105 active:brightness-95',
  dark:    'bg-ink text-white hover:bg-ink/90',
  ghost:   'bg-transparent text-ink hover:bg-ink/5',
  soft:    'bg-line text-ink hover:bg-ink/10',
  outline: 'border border-line text-ink hover:bg-ink/5',
  danger:  'bg-danger text-white hover:brightness-105',
};

const sizes: Record<Size, string> = {
  sm: 'h-8  px-3 text-[13px] rounded-lg',
  md: 'h-10 px-4 text-sm    rounded-xl',
  lg: 'h-12 px-5 text-base  rounded-xl',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', block, ...rest }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium tracking-tight transition disabled:opacity-50 disabled:cursor-not-allowed select-none',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    />
  ),
);
Button.displayName = 'Button';
