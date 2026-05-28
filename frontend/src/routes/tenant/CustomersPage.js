import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { Plus, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { useTenantCustomers } from '@/lib/queries';
import { shortDate } from '@/lib/format';
export default function TenantCustomersPage() {
    const { t } = useTranslation();
    const query = useTenantCustomers();
    const rows = query.data?.items ?? [];
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `BUSINESS · ${t('nav.customers').toUpperCase()}`, title: t('nav.customers'), subtitle: `${query.data?.total ?? 0} ta mijoz`, actions: _jsx(DesktopActionBar, { children: _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " Yangi mijoz"] }) }) }), _jsxs("div", { className: "card overflow-hidden p-0", children: [_jsxs("div", { className: "hidden grid-cols-[1.4fr_180px_140px_120px_120px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid", children: [_jsx("span", { children: "Mijoz" }), _jsx("span", { children: "Telefon" }), _jsx("span", { children: "Passport" }), _jsx("span", { children: "Status" }), _jsx("span", { className: "text-right", children: "Qo'shildi" })] }), query.isLoading && _jsx("div", { className: "px-6 py-12 text-center text-sm text-muted", children: "Yuklanmoqda\u2026" }), query.isError && (_jsxs("div", { className: "px-6 py-12 text-center text-sm text-danger", children: ["Ma'lumot olinmadi \u00B7 ", query.error?.message] })), !query.isLoading && rows.length === 0 && _jsx(EmptyCustomers, {}), _jsx("ul", { children: rows.map((c) => _jsx(CustomerRowItem, { c: c }, c.id)) })] })] }));
}
function CustomerRowItem({ c }) {
    return (_jsxs("li", { className: "grid grid-cols-[1fr_auto] gap-4 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[1.4fr_180px_140px_120px_120px] md:items-center", children: [_jsxs("div", { className: "flex items-center gap-3 min-w-0", children: [_jsx(Avatar, { name: c.full_name, size: "sm" }), _jsxs("div", { className: "min-w-0", children: [_jsx("div", { className: "truncate font-medium", children: c.full_name }), _jsx("div", { className: "truncate text-[12px] text-muted", children: c.address ?? '—' })] })] }), _jsx("div", { className: "text-right text-sm md:text-left md:text-ink-soft", children: c.phone }), _jsx("div", { className: "hidden text-sm text-ink-soft md:block", children: c.passport_id ?? '—' }), _jsx("div", { className: "hidden md:block", children: _jsx(StatusBadge, { status: c.status }) }), _jsx("div", { className: "hidden text-sm tabular-nums text-muted md:text-right md:block", children: shortDate(c.created_at) })] }));
}
function EmptyCustomers() {
    return (_jsxs("div", { className: "flex flex-col items-center gap-3 px-6 py-16 text-center", children: [_jsx(Users, { size: 20, className: "text-muted" }), _jsx("h3", { className: "text-lg font-semibold", children: "Hali mijoz qo'shilmagan" }), _jsx("p", { className: "max-w-md text-sm text-muted", children: "Birinchi mijozni qo'shing \u2014 Telegram orqali u bilan bog'lanasiz." })] }));
}
// Re-export for InstallmentsPage / ProductsPage that need an empty state.
export function EmptyCard({ icon, title, body, }) {
    return (_jsxs("div", { className: "card flex flex-col items-center gap-3 px-6 py-16 text-center", children: [icon, _jsx("h3", { className: "text-lg font-semibold", children: title }), _jsx("p", { className: "max-w-md text-sm text-muted", children: body })] }));
}
