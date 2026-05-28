import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { Plus, FileText } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Donut } from '@/components/ui/Donut';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { useTenantOverview, useTenantPayments } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { StatusBadge } from '@/components/ui/Badge';
export default function TenantOverviewPage() {
    const { t } = useTranslation();
    const overview = useTenantOverview();
    const payments = useTenantPayments();
    const o = overview.data;
    const statusSlices = [
        { key: 'active', label: t('status.active'), value: o?.installments_by_status.active ?? 0, color: '#2f8a5b' },
        { key: 'overdue', label: t('status.overdue'), value: o?.installments_by_status.overdue ?? 0, color: '#e07347' },
        { key: 'completed', label: t('status.completed'), value: o?.installments_by_status.completed ?? 0, color: '#1c1f29' },
    ];
    const total = statusSlices.reduce((a, s) => a + s.value, 0);
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `BUSINESS · ${(o?.tenant.name ?? 'BOSH SAHIFA').toUpperCase()}`, title: t('nav.overview'), subtitle: `${total} ta faol bo'lib to'lash · oxirgi 24 soat`, actions: _jsxs(DesktopActionBar, { children: [_jsxs(Button, { variant: "outline", size: "md", children: [_jsx(FileText, { size: 16 }), " ", t('common.report')] }), _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " ", t('common.newInstallment')] })] }) }), _jsxs("section", { className: "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4", children: [_jsx(KpiCard, { label: "Qarzdorlik (jami)", value: o?.debt_total_uzs ?? 0, unit: "UZS", hint: "faol mijozlar" }), _jsx(KpiCard, { label: "Muddati o'tgan", value: o?.overdue_uzs ?? 0, unit: "UZS", tone: "danger" }), _jsx(KpiCard, { label: "Bugun kutilmoqda", value: o?.due_today_uzs ?? 0, unit: "UZS", tone: "warn" }), _jsx(KpiCard, { label: "Tasdiqlash kerak", value: o?.pending_receipts ?? 0, tone: "accent" })] }), _jsxs("section", { className: "mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2", children: [_jsxs("div", { className: "card p-5 min-h-[300px]", children: [_jsx("h3", { className: "text-base font-semibold", children: "Tushum, oxirgi 6 oy" }), _jsx("p", { className: "mt-2 text-sm text-muted", children: "Chart Recharts bilan keyingi sprintda real ma'lumotga ulanadi." })] }), _jsxs("div", { className: "card p-5", children: [_jsx("h3", { className: "mb-4 text-base font-semibold", children: "Bo'lib to'lashlar holati" }), _jsx(Donut, { slices: statusSlices, total: total, totalLabel: "total" })] })] }), _jsxs("section", { className: "mt-6 card p-0 overflow-hidden", children: [_jsxs("div", { className: "flex items-center justify-between px-5 py-4 border-b border-line", children: [_jsx("h3", { className: "text-base font-semibold", children: "So'nggi to'lovlar" }), _jsx("span", { className: "text-[11px] uppercase tracking-wider text-muted", children: "tasdiqlash kutmoqda" })] }), payments.isLoading && _jsx("div", { className: "px-6 py-10 text-center text-sm text-muted", children: "Yuklanmoqda\u2026" }), !payments.isLoading && (payments.data?.items.length ?? 0) === 0 && (_jsx("div", { className: "px-6 py-10 text-center text-sm text-muted", children: "Hozircha to'lov yo'q. Bot orqali chek kelganda shu yerda ko'rinadi." })), _jsx("ul", { children: payments.data?.items.slice(0, 5).map((p) => (_jsxs("li", { className: "grid grid-cols-[1fr_120px_100px_80px] gap-4 border-b border-line px-5 py-3 last:border-0 text-sm", children: [_jsxs("span", { className: "truncate", children: [p.method.toUpperCase(), " \u00B7 ", p.customer_id.slice(0, 8)] }), _jsxs("span", { className: "tabular-nums text-right", children: [money(p.amount), " UZS"] }), _jsx(StatusBadge, { status: p.status }), _jsx("span", { className: "text-muted text-right tabular-nums", children: shortDate(p.created_at) })] }, p.id))) })] })] }));
}
