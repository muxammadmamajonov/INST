import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Button } from '@/components/ui/Button';
export default function StaffTodayPage() {
    const { t } = useTranslation();
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: "BIZNES \u00B7 BOSH SAHIFA", title: t('common.today'), subtitle: "Sizning smenangiz \u00B7 09:00 \u2013 21:00", actions: _jsxs(Button, { variant: "primary", children: [_jsx(Plus, { size: 16 }), " ", t('common.newSale')] }) }), _jsxs("section", { className: "grid grid-cols-1 gap-4 sm:grid-cols-3", children: [_jsx(KpiCard, { label: "Reja", value: 0, unit: "UZS", hint: "0 ta to'lov", tone: "default" }), _jsx(KpiCard, { label: "Olingan", value: 0, unit: "UZS", hint: "0% / 100%", tone: "success" }), _jsx(KpiCard, { label: "Bugun mijozlar", value: 0, hint: "0 yangi", tone: "accent" })] }), _jsxs("section", { className: "mt-6 card p-5", children: [_jsxs("div", { className: "mb-4 flex items-center justify-between", children: [_jsx("h3", { className: "text-base font-semibold", children: "So'nggi to'lovlar" }), _jsx("span", { className: "text-[11px] uppercase tracking-wider text-muted", children: "tasdiqlash kutmoqda" })] }), _jsx("p", { className: "text-sm text-muted", children: "Bugun hali to'lov yo'q. Birinchi to'lov qabul qilinganda shu yerda ko'rinadi." })] })] }));
}
