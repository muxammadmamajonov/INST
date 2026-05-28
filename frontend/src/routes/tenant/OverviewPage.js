import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { Plus, FileText } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Donut } from '@/components/ui/Donut';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
export default function TenantOverviewPage() {
    const { t } = useTranslation();
    const statusSlices = [
        { key: 'active', label: t('status.active'), value: 0, color: '#2f8a5b' },
        { key: 'overdue', label: t('status.overdue'), value: 0, color: '#e07347' },
        { key: 'completed', label: t('status.completed'), value: 0, color: '#1c1f29' },
    ];
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: "BUSINESS \u00B7 BOSH SAHIFA", title: t('nav.overview'), subtitle: "0 ta faol bo'lib to'lash \u00B7 oxirgi 24 soat", actions: _jsxs(DesktopActionBar, { children: [_jsxs(Button, { variant: "outline", size: "md", children: [_jsx(FileText, { size: 16 }), " ", t('common.report')] }), _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " ", t('common.newInstallment')] })] }) }), _jsxs("section", { className: "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4", children: [_jsx(KpiCard, { label: "Qarzdorlik (jami)", value: 0, unit: "UZS", hint: "0 mijozda", tone: "default" }), _jsx(KpiCard, { label: "Muddati o'tgan", value: 0, unit: "UZS", hint: "0 mijoz", delta: { value: '0%', positive: false }, tone: "danger" }), _jsx(KpiCard, { label: "Bugun kutilmoqda", value: 0, unit: "UZS", hint: "0 ta to'lov", tone: "warn" }), _jsx(KpiCard, { label: "Tasdiqlash kerak", value: 0, hint: "o'rtacha 0s kutadi", tone: "accent" })] }), _jsxs("section", { className: "mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2", children: [_jsxs("div", { className: "card p-5 min-h-[300px]", children: [_jsx("h3", { className: "text-base font-semibold", children: "Tushum, oxirgi 6 oy" }), _jsx("p", { className: "mt-2 text-sm text-muted", children: "Ma'lumotlar yo'q. Birinchi to'lov qabul qilinganda chart shu yerda ko'rinadi." })] }), _jsxs("div", { className: "card p-5", children: [_jsx("h3", { className: "mb-4 text-base font-semibold", children: "Bo'lib to'lashlar holati" }), _jsx(Donut, { slices: statusSlices, total: 0, totalLabel: "total" })] })] })] }));
}
