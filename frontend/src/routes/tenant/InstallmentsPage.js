import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { CreditCard, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { EmptyCard } from './CustomersPage';
export default function TenantInstallmentsPage() {
    const { t } = useTranslation();
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `BUSINESS · ${t('nav.installments').toUpperCase()}`, title: t('nav.installments'), subtitle: "Faol, kutilayotgan va yopilgan bo'lib to'lashlar.", actions: _jsx(DesktopActionBar, { children: _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " ", t('common.newInstallment')] }) }) }), _jsx(EmptyCard, { icon: _jsx(CreditCard, { size: 20, className: "text-muted" }), title: "Birinchi sotuvni boshlang", body: "Mahsulot va mijozni tanlang, oy sonini belgilang \u2014 Muddato avtomatik grafik tuzadi." })] }));
}
