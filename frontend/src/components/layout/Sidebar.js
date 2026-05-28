import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link, NavLink, useLocation, useParams } from 'react-router-dom';
import { ChevronRight, Lock } from 'lucide-react';
import { Logo } from './Logo';
import { Avatar } from '@/components/ui/Avatar';
import { cn } from '@/lib/cn';
import { useSession } from '@/store/session';
import { useTranslation } from 'react-i18next';
/** Desktop / tablet sidebar. Hidden on `< md`; pair with `<MobileBottomNav>` for phones. */
export function Sidebar({ items, contextCard }) {
    const { t } = useTranslation();
    const { locale } = useParams();
    const { pathname } = useLocation();
    const me = useSession((s) => s.me);
    // The logo inside a dashboard shell points to the persona's home (first nav
    // item). On the active page it's a no-op so it never bumps to the landing.
    const homeHref = items[0]?.to ?? `/${locale ?? 'uz'}`;
    const onHome = pathname === homeHref;
    return (_jsxs("aside", { className: "hidden md:flex h-full w-[280px] shrink-0 flex-col border-r border-line bg-surface", children: [_jsx("div", { className: "px-6 pt-6 pb-4", children: onHome ? (_jsx(Logo, {})) : (_jsx(Link, { to: homeHref, "aria-label": "Home", children: _jsx(Logo, {}) })) }), contextCard && _jsx("div", { className: "px-3 pb-3", children: contextCard }), _jsx("nav", { className: "flex-1 overflow-y-auto px-3 pb-4", children: _jsx("ul", { className: "space-y-0.5", children: items.map(({ key, to, label, icon: Icon, locked }) => (_jsx("li", { children: locked ? (_jsxs("div", { className: "flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] text-muted", children: [_jsx(Icon, { size: 18 }), _jsx("span", { className: "flex-1", children: label }), _jsx(Lock, { size: 14 })] })) : (_jsxs(NavLink, { to: to, end: true, className: ({ isActive }) => cn('flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition', isActive
                                ? 'bg-ink text-white'
                                : 'text-ink-soft hover:bg-ink/5 hover:text-ink'), children: [_jsx(Icon, { size: 18 }), _jsx("span", { children: label })] })) }, key))) }) }), me && (_jsxs(Link, { to: `/${locale ?? 'uz'}/me/profile`, className: "m-3 flex items-center gap-3 rounded-card border border-line bg-cream px-3 py-2.5 transition hover:border-ink/15", children: [_jsx(Avatar, { name: me.firstName ?? me.telegramUsername ?? '?', photoUrl: me.photoUrl, size: "sm" }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("div", { className: "truncate text-sm font-medium", children: [me.firstName, " ", me.lastName] }), _jsx("div", { className: "truncate text-[11px] text-muted", children: me.telegramUsername ? `@${me.telegramUsername}` : t('common.profile') })] }), _jsx(ChevronRight, { size: 16, className: "text-muted" })] }))] }));
}
/** "Active tenant" card the dashboards put above the nav. */
export function TenantContextCard({ title, subtitle, tone = 'dark', }) {
    return (_jsxs("div", { className: cn('flex items-center gap-3 rounded-card border px-3 py-2.5 transition', tone === 'dark' && 'border-line bg-cream', tone === 'accent' && 'border-line bg-[color:var(--c-accent-soft)]', tone === 'plain' && 'border-line bg-surface'), children: [_jsx(Avatar, { name: title, size: "sm" }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("div", { className: "truncate text-sm font-semibold", children: title }), _jsx("div", { className: "truncate text-[11px] text-muted", children: subtitle })] }), _jsx(ChevronRight, { size: 16, className: "text-muted" })] }));
}
