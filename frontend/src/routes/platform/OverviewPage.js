import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Download } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
/** Platforma admin · Overview — 1:1 with the v4 design. */
export default function PlatformOverviewPage() {
    const { t } = useTranslation();
    // These hooks will switch to TanStack Query against /api/platform/overview
    // once the corresponding backend endpoint lands. Until then the layout
    // renders empty/zero states so the chrome is visible end-to-end.
    const revenueSeries = [
        { x: 'may', y: 0 }, { x: 'iyn', y: 0 }, { x: 'iyl', y: 0 },
        { x: 'avg', y: 0 }, { x: 'sen', y: 0 }, { x: 'okt', y: 0 }, { x: 'noy', y: 0 },
    ];
    const statusSlices = [
        { key: 'active', label: t('status.active'), value: 0, color: '#2f8a5b' },
        { key: 'demo', label: t('status.demo'), value: 0, color: '#e07347' },
        { key: 'suspended', label: t('status.suspended'), value: 0, color: '#c98b2e' },
        { key: 'blocked', label: t('status.blocked'), value: 0, color: '#1c1f29' },
    ];
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: "PLATFORM \u00B7 OVERVIEW", title: t('nav.overview'), subtitle: "0 tenants \u00B7 0 active installments \u00B7 all systems normal", actions: _jsx(DesktopActionBar, { children: _jsxs(Button, { variant: "outline", size: "md", children: [_jsx(Download, { size: 16 }), " ", t('common.export')] }) }) }), _jsxs("section", { className: "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4", children: [_jsx(KpiCard, { label: "MRR estimate", value: 0, unit: "UZS", hint: "Across 0 paying tenants", delta: { value: '+0%', positive: true }, tone: "success" }), _jsx(KpiCard, { label: "Approved this month", value: 0, unit: "UZS", hint: "vs 0 last month", delta: { value: '+0%', positive: true }, tone: "success" }), _jsx(KpiCard, { label: "Pending receipts", value: 0, hint: "0 tenants awaiting review", tone: "warn" }), _jsx(KpiCard, { label: "Active installments", value: 0, hint: "+0 since last week", tone: "accent" })] }), _jsxs("section", { className: "mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2", children: [_jsxs("div", { className: "card p-5", children: [_jsxs("div", { className: "mb-4 flex items-center justify-between", children: [_jsx("h3", { className: "text-base font-semibold", children: "Recurring revenue \u00B7 6M" }), _jsx("div", { className: "flex items-center rounded-pill border border-line bg-cream p-1 text-xs", children: ['3M', '6M', '12M'].map((tab, i) => (_jsx("button", { className: `h-6 rounded-pill px-2.5 ${i === 1 ? 'bg-ink text-white' : 'text-ink-soft'}`, children: tab }, tab))) })] }), _jsx(Spark, { data: revenueSeries })] }), _jsxs("div", { className: "card p-5", children: [_jsxs("div", { className: "mb-4 flex items-center justify-between", children: [_jsx("h3", { className: "text-base font-semibold", children: "Tenants by status" }), _jsxs("span", { className: "text-xs text-muted", children: ["0 ", t('common.all').toLowerCase()] })] }), _jsx(Donut, { slices: statusSlices, totalLabel: "total", total: 0 })] })] }), _jsxs("section", { className: "mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2", children: [_jsxs("div", { className: "rounded-card bg-ink text-white p-6 flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("div", { className: "kicker text-white/55 mb-2", children: "AWAITING YOUR APPROVAL" }), _jsxs("div", { className: "text-3xl font-semibold tracking-tight", children: ["0 receipts ", _jsx("span", { className: "text-white/55 text-base font-normal", children: "across 0 tenants" })] })] }), _jsxs(Button, { variant: "primary", size: "lg", className: "rounded-pill", children: ["Review ", _jsx(ArrowUpRight, { size: 16 })] })] }), _jsxs("div", { className: "card p-5", children: [_jsx("h3", { className: "text-base font-semibold mb-4", children: "Ad reach" }), _jsxs("div", { className: "grid grid-cols-2 gap-6", children: [_jsxs("div", { children: [_jsx("div", { className: "text-[12px] text-muted", children: "Ad-supported tenants" }), _jsx("div", { className: "text-3xl font-semibold tabular-nums", children: "0" })] }), _jsxs("div", { children: [_jsx("div", { className: "text-[12px] text-muted", children: "End clients reached" }), _jsx("div", { className: "text-3xl font-semibold tabular-nums", children: "0" })] })] })] })] })] }));
}
