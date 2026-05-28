import { jsx as _jsx } from "react/jsx-runtime";
import { forwardRef } from 'react';
import { cn } from '@/lib/cn';
const variants = {
    primary: 'bg-accent text-accent-ink hover:brightness-105 active:brightness-95',
    dark: 'bg-ink text-white hover:bg-ink/90',
    ghost: 'bg-transparent text-ink hover:bg-ink/5',
    soft: 'bg-line text-ink hover:bg-ink/10',
    outline: 'border border-line text-ink hover:bg-ink/5',
    danger: 'bg-danger text-white hover:brightness-105',
};
const sizes = {
    sm: 'h-8  px-3 text-[13px] rounded-lg',
    md: 'h-10 px-4 text-sm    rounded-xl',
    lg: 'h-12 px-5 text-base  rounded-xl',
};
export const Button = forwardRef(({ className, variant = 'primary', size = 'md', block, ...rest }, ref) => (_jsx("button", { ref: ref, className: cn('inline-flex items-center justify-center gap-2 font-medium tracking-tight transition disabled:opacity-50 disabled:cursor-not-allowed select-none', variants[variant], sizes[size], block && 'w-full', className), ...rest })));
Button.displayName = 'Button';
