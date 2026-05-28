import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from '@/lib/cn';
import { Avatar } from './Avatar';
/**
 * The repeating list-row layout used across the dashboards:
 * avatar  |  title + subtitle  |  badge column  |  trailing.
 */
export function RowCard({ initial, title, subtitle, leftBadge, trailing, onClick, href, className, }) {
    const inner = (_jsxs("div", { className: cn('flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 transition', (onClick || href) && 'cursor-pointer hover:border-ink/15 hover:shadow-card', className), children: [_jsx(Avatar, { name: initial ?? '?', size: "md" }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("div", { className: "truncate font-medium", children: title }), subtitle && _jsx("div", { className: "truncate text-[12px] text-muted", children: subtitle })] }), leftBadge, trailing && _jsx("div", { className: "ml-2 shrink-0", children: trailing })] }));
    if (href)
        return _jsx("a", { href: href, children: inner });
    if (onClick)
        return _jsx("button", { onClick: onClick, className: "block w-full text-left", children: inner });
    return inner;
}
