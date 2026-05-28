import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { usePlatformPlans } from '@/lib/queries';
import { money } from '@/lib/format';
import { useParams } from 'react-router-dom';
export default function PlatformPlansPage() {
    const { t, i18n } = useTranslation();
    const { locale } = useParams();
    const lng = (locale ?? i18n.language);
    const query = usePlatformPlans();
    const plans = query.data ?? [];
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { kicker: `PLATFORM · ${t('nav.plans').toUpperCase()}`, title: t('nav.plans'), subtitle: "SaaS tariflari \u00B7 Lite / Pro / Scale.", actions: _jsx(DesktopActionBar, { children: _jsxs(Button, { variant: "primary", size: "md", children: [_jsx(Plus, { size: 16 }), " Yangi tarif"] }) }) }), query.isLoading && _jsx("div", { className: "card p-10 text-center text-sm text-muted", children: "Yuklanmoqda\u2026" }), query.isError && (_jsxs("div", { className: "card p-10 text-center text-sm text-danger", children: ["Ma'lumot olinmadi \u00B7 ", query.error?.message] })), _jsx("div", { className: "grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4", children: plans.map((p) => (_jsxs("article", { className: "card flex flex-col p-6", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsx("span", { className: "text-[11px] font-medium uppercase tracking-kicker text-accent", children: p.code }), p.is_active ? _jsx(Badge, { tone: "success", children: "Faol" }) : _jsx(Badge, { tone: "neutral", children: "Off" })] }), _jsx("h3", { className: "mt-3 text-xl font-semibold", children: lng === 'ru' ? p.name_ru : p.name_uz }), _jsxs("div", { className: "mt-3 flex items-baseline gap-1", children: [_jsx("span", { className: "text-[28px] font-semibold tabular-nums tracking-tight", children: money(p.price_monthly) }), _jsx("span", { className: "text-xs text-muted", children: "UZS / oy" })] }), p.max_active_installments !== null && (_jsxs("p", { className: "mt-2 text-sm text-ink-soft", children: [p.max_active_installments, " ta faol installment'gacha"] })), _jsx("p", { className: "mt-3 text-sm text-ink-soft", children: lng === 'ru' ? p.description_ru : p.description_uz }), _jsx(Button, { variant: "outline", size: "sm", className: "mt-auto", children: "Tahrirlash" })] }, p.id))) })] }));
}
