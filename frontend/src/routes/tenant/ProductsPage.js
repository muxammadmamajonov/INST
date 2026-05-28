import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { Plus, ShoppingBag } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { EmptyCard } from './CustomersPage';
export default function TenantProductsPage() {
    const { t } = useTranslation();
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `BUSINESS · ${t('nav.products').toUpperCase()}`, title: t('nav.products'), subtitle: "Sotiladigan mahsulotlar katalogi \u00B7 narx, omborda qoldiq, IMEI.", actions: _jsx(DesktopActionBar, { children: _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " Yangi mahsulot"] }) }) }), _jsx(EmptyCard, { icon: _jsx(ShoppingBag, { size: 20, className: "text-muted" }), title: "Katalog bo'sh", body: "Birinchi mahsulotni qo'shing \u2014 uni mijozga sotishingiz mumkin bo'ladi." })] }));
}
