import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Filter, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { usePlatformTenants } from '@/lib/queries';
import { shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
const STATUS_TABS = ['all', 'active', 'demo', 'suspended', 'blocked'];
export default function PlatformTenantsPage() {
    const { t } = useTranslation();
    const [tab, setTab] = useState('all');
    const query = usePlatformTenants({ status: tab === 'all' ? undefined : tab, limit: 100 });
    const rows = query.data?.items ?? [];
    const total = query.data?.total ?? 0;
    const counts = useMemo(() => {
        const acc = { all: total, active: 0, demo: 0, suspended: 0, blocked: 0 };
        for (const r of rows)
            acc[r.status] = (acc[r.status] ?? 0) + 1;
        return acc;
    }, [rows, total]);
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `PLATFORM · ${t('nav.tenants').toUpperCase()}`, title: t('nav.tenants'), subtitle: `${total} ${t('common.all').toLowerCase()} · Muddato'da ro'yxatga olingan biznes`, actions: _jsxs(DesktopActionBar, { children: [_jsxs(Button, { variant: "outline", size: "md", children: [_jsx(Download, { size: 16 }), " ", t('common.export')] }), _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " Yangi tenant"] })] }) }), _jsxs("div", { className: "mb-5 flex flex-wrap items-center gap-2", children: [STATUS_TABS.map((s) => (_jsxs("button", { onClick: () => setTab(s), className: cn('h-9 rounded-pill border px-4 text-sm font-medium transition', tab === s ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-soft hover:text-ink'), children: [s === 'all' ? t('common.all') : t(`status.${s}`), _jsx("span", { className: "ml-2 text-[11px] tabular-nums opacity-70", children: counts[s] ?? 0 })] }, s))), _jsxs("button", { className: "ml-auto inline-flex h-9 items-center gap-1.5 rounded-pill border border-line bg-surface px-3 text-sm text-ink-soft hover:text-ink", children: [_jsx(Filter, { size: 14 }), " Filter"] })] }), _jsxs("div", { className: "card overflow-hidden p-0", children: [_jsxs("div", { className: "hidden grid-cols-[1.4fr_120px_100px_140px_140px_140px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid", children: [_jsx("span", { children: "Biznes" }), _jsx("span", { children: "Status" }), _jsx("span", { children: "Plan" }), _jsx("span", { children: "Installments" }), _jsx("span", { children: "Til / tel" }), _jsx("span", { children: "Created" })] }), query.isLoading && (_jsx("div", { className: "px-6 py-12 text-center text-sm text-muted", children: "Yuklanmoqda\u2026" })), query.isError && (_jsxs("div", { className: "px-6 py-12 text-center text-sm text-danger", children: ["Ma'lumot olinmadi \u00B7 ", query.error?.message] })), !query.isLoading && rows.length === 0 && (_jsx(EmptyState, {})), _jsx("ul", { children: rows.map((r) => _jsx(Row, { row: r }, r.id)) })] })] }));
}
function Row({ row }) {
    return (_jsxs("li", { className: "grid grid-cols-[1fr_auto] gap-4 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[1.4fr_120px_100px_140px_140px_140px] md:items-center", children: [_jsxs("div", { className: "flex items-center gap-3 min-w-0", children: [_jsx(Avatar, { name: row.name, size: "sm" }), _jsxs("div", { className: "min-w-0", children: [_jsx("div", { className: "truncate font-medium", children: row.name }), _jsx("div", { className: "truncate text-[12px] text-muted", children: row.slug })] })] }), _jsx("div", { className: "text-right md:text-left", children: _jsx(StatusBadge, { status: row.status }) }), _jsx("div", { className: "hidden text-sm text-ink-soft md:block", children: row.plan_code.toUpperCase() }), _jsx("div", { className: "hidden text-sm tabular-nums text-ink-soft md:block", children: "\u2014" }), _jsxs("div", { className: "hidden text-sm text-ink-soft md:block", children: [row.locale.toUpperCase(), " \u00B7 ", row.contact_phone ?? '—'] }), _jsx("div", { className: "hidden text-sm tabular-nums text-muted md:block", children: shortDate(row.created_at) })] }));
}
function EmptyState() {
    return (_jsxs("div", { className: "px-6 py-16 text-center", children: [_jsx("div", { className: "kicker", children: "HALI BO'SH" }), _jsx("h3", { className: "mt-2 text-lg font-semibold", children: "Birinchi tenant kelishini kutmoqda" }), _jsx("p", { className: "mt-2 text-sm text-muted max-w-md mx-auto", children: "Demo botni ishga tushirgan biznes egalari shu yerda paydo bo'ladi." })] }));
}
