import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { Plus, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
export default function TenantCustomersPage() {
    const { t } = useTranslation();
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `BUSINESS · ${t('nav.customers').toUpperCase()}`, title: t('nav.customers'), subtitle: "Passport, telefon, to'lov tarixi \u2014 hammasi bir joyda.", actions: _jsx(DesktopActionBar, { children: _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " Yangi mijoz"] }) }) }), _jsx(EmptyCard, { icon: _jsx(Users, { size: 20, className: "text-muted" }), title: "Hali mijoz qo'shilmagan", body: "Birinchi mijozni qo'shing \u2014 Telegram orqali u bilan bog'lanasiz." })] }));
}
export function EmptyCard({ icon, title, body, }) {
    return (_jsxs("div", { className: "card flex flex-col items-center gap-3 px-6 py-16 text-center", children: [icon, _jsx("h3", { className: "text-lg font-semibold", children: title }), _jsx("p", { className: "max-w-md text-sm text-muted", children: body })] }));
}
