import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Bell, HelpCircle, LogOut, Search } from 'lucide-react';
import { Logo } from './Logo';
import { LocaleToggle } from './LocaleToggle';
import { SearchInput } from '@/components/ui/SearchInput';
import { IconBtn } from '@/components/ui/IconBtn';
import { setSessionToken } from '@/lib/api';
/** Mobile topbar — desktop sidebar already shows the logo & search. */
export function TopBar() {
    return (_jsxs("header", { className: "sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-cream/95 px-4 backdrop-blur md:hidden", children: [_jsx(Logo, { size: 24 }), _jsxs("div", { className: "ml-auto flex items-center gap-1.5", children: [_jsx(LocaleToggle, {}), _jsx(IconBtn, { "aria-label": "Search", children: _jsx(Search, { size: 16 }) }), _jsx(IconBtn, { dot: true, "aria-label": "Notifications", children: _jsx(Bell, { size: 16 }) })] })] }));
}
function handleLogout() {
    setSessionToken(null);
    location.assign('/auth/login');
}
/** Right-side action cluster used on every desktop page (search + bell + help + logout). */
export function DesktopActionBar({ children }) {
    return (_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx(SearchInput, { className: "w-[280px] lg:w-[360px]", placeholder: "Search\u2026" }), _jsx(IconBtn, { dot: true, "aria-label": "Notifications", children: _jsx(Bell, { size: 16 }) }), _jsx(IconBtn, { "aria-label": "Help", children: _jsx(HelpCircle, { size: 16 }) }), _jsx(LocaleToggle, {}), children, _jsxs("button", { onClick: handleLogout, className: "flex h-10 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-[13px] font-medium text-ink-soft hover:bg-ink/5", children: [_jsx("span", { children: "Chiqish" }), _jsx(LogOut, { size: 14 })] })] }));
}
