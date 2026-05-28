import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';
/** Mobile bottom-bar — at most 5 items. The active item gets the accent block. */
export function MobileBottomNav({ items }) {
    return (_jsx("nav", { className: "fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 gap-1 border-t border-line bg-surface/95 backdrop-blur pb-[max(8px,env(safe-area-inset-bottom))] pt-2 md:hidden", children: items.slice(0, 5).map(({ key, to, label, icon: Icon }) => (_jsx(NavLink, { to: to, end: true, className: ({ isActive }) => cn('flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium', isActive ? 'text-accent' : 'text-muted'), children: ({ isActive }) => (_jsxs(_Fragment, { children: [_jsx("span", { className: cn('grid h-8 w-12 place-items-center rounded-lg transition', isActive ? 'bg-[color:var(--c-accent-soft)] text-accent' : 'bg-transparent'), children: _jsx(Icon, { size: 18 }) }), _jsx("span", { children: label })] })) }, key))) }));
}
