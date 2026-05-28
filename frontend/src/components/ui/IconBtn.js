import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { forwardRef } from 'react';
import { cn } from '@/lib/cn';
/** Compact icon-only button used in the topbar (notification bell, help, etc.). */
export const IconBtn = forwardRef(({ className, dot, children, ...rest }, ref) => (_jsxs("button", { ref: ref, className: cn('relative grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface text-ink-soft transition hover:bg-ink/5 hover:text-ink', className), ...rest, children: [children, dot && _jsx("span", { className: "absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent" })] })));
IconBtn.displayName = 'IconBtn';
