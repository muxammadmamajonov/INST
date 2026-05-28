import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Sidebar } from './Sidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { TopBar } from './TopBar';
/**
 * Responsive shell:
 *  • ≥ md  → sidebar (280px) + main
 *  • <  md → topbar + main + bottom nav
 */
export function AppShell({ sidebarItems, bottomNavItems, contextCard, children }) {
    return (_jsxs("div", { className: "flex min-h-screen w-full bg-cream", children: [_jsx(Sidebar, { items: sidebarItems, contextCard: contextCard }), _jsxs("div", { className: "flex min-w-0 flex-1 flex-col", children: [_jsx(TopBar, {}), _jsx("main", { className: "flex-1 px-4 pb-24 pt-6 md:px-10 md:pb-10 md:pt-10", children: _jsx("div", { className: "mx-auto w-full max-w-content", children: children }) })] }), _jsx(MobileBottomNav, { items: bottomNavItems })] }));
}
