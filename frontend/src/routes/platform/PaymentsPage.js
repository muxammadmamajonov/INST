import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { KpiCard } from '@/components/ui/KpiCard';
export default function PlatformPaymentsPage() {
    const { t } = useTranslation();
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `PLATFORM · ${t('nav.payments').toUpperCase()}`, title: t('nav.payments'), subtitle: "SaaS billing \u2014 har bir tenant'ning oylik to'lovi.", actions: _jsx(DesktopActionBar, { children: _jsxs(Button, { variant: "outline", size: "md", children: [_jsx(Download, { size: 16 }), " ", t('common.export')] }) }) }), _jsxs("section", { className: "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3", children: [_jsx(KpiCard, { label: "Bu oy yig'ildi", value: 0, unit: "UZS", tone: "success", hint: "0 ta paying tenant" }), _jsx(KpiCard, { label: "Kutilmoqda", value: 0, unit: "UZS", tone: "warn", hint: "0 invoice" }), _jsx(KpiCard, { label: "Past due", value: 0, unit: "UZS", tone: "danger", hint: "0 tenant" })] }), _jsx("div", { className: "card mt-6 p-10 text-center text-sm text-muted", children: "Hozircha to'lov yo'q. Birinchi tenant trial'dan o'tib to'lov qilganida shu yerda ko'rinadi." })] }));
}
