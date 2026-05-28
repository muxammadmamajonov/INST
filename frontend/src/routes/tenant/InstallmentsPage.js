import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { CreditCard, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { useTenantInstallments } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { EmptyCard } from './CustomersPage';
export default function TenantInstallmentsPage() {
    const { t } = useTranslation();
    const query = useTenantInstallments();
    const rows = query.data?.items ?? [];
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `BUSINESS · ${t('nav.installments').toUpperCase()}`, title: t('nav.installments'), subtitle: `${query.data?.total ?? 0} ta bo'lib to'lash`, actions: _jsx(DesktopActionBar, { children: _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " ", t('common.newInstallment')] }) }) }), _jsxs("div", { className: "card overflow-hidden p-0", children: [_jsxs("div", { className: "hidden grid-cols-[160px_140px_120px_160px_120px_140px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid", children: [_jsx("span", { children: "Kod" }), _jsx("span", { children: "Asosiy summa" }), _jsx("span", { children: "Status" }), _jsx("span", { children: "Jadval" }), _jsx("span", { children: "To'langan" }), _jsx("span", { className: "text-right", children: "Keyingi" })] }), query.isLoading && _jsx("div", { className: "px-6 py-12 text-center text-sm text-muted", children: "Yuklanmoqda\u2026" }), !query.isLoading && rows.length === 0 && (_jsx(EmptyCard, { icon: _jsx(CreditCard, { size: 20, className: "text-muted" }), title: "Birinchi sotuvni boshlang", body: "Mahsulot va mijozni tanlang, oy sonini belgilang \u2014 Muddato avtomatik grafik tuzadi." })), _jsx("ul", { children: rows.map((i) => _jsx(InstallmentRowItem, { i: i }, i.id)) })] })] }));
}
function InstallmentRowItem({ i }) {
    return (_jsxs("li", { className: "grid grid-cols-1 gap-2 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[160px_140px_120px_160px_120px_140px] md:items-center md:gap-4", children: [_jsx("span", { className: "font-mono text-sm", children: i.reference ?? i.id.slice(0, 8) }), _jsxs("span", { className: "tabular-nums text-sm", children: [money(i.principal), " UZS"] }), _jsx(StatusBadge, { status: i.status }), _jsxs("span", { className: "text-sm text-ink-soft", children: [i.paid_count, "/", i.months, " \u00B7 ", money(i.monthly_amount), " UZS/oy"] }), _jsxs("span", { className: "tabular-nums text-sm", children: [money(i.paid_amount), " UZS"] }), _jsx("span", { className: "text-sm text-muted md:text-right", children: shortDate(i.next_due_date) })] }));
}
