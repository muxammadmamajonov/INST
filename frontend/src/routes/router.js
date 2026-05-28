import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Suspense, lazy, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { TenantContextCard } from '@/components/layout/Sidebar';
import { useSession } from '@/store/session';
import { useMe, bootstrapTelegramAutoLogin } from '@/hooks/useMe';
import { getSessionToken } from '@/lib/api';
import { isInsideTelegramClient, openInTelegramUrl, BOT_USERNAME } from '@/lib/telegram';
import { sidebarFor, bottomNavFor } from './_navConfig';
// Marketing + auth
const LandingPage = lazy(() => import('./marketing/LandingPage'));
const DemoPage = lazy(() => import('./marketing/DemoPage'));
const LoginPage = lazy(() => import('./auth/LoginPage'));
const TelegramCallbackPage = lazy(() => import('./auth/TelegramCallbackPage'));
// Persona dashboards
const PlatformOverviewPage = lazy(() => import('./platform/OverviewPage'));
const PlatformTenantsPage = lazy(() => import('./platform/TenantsPage'));
const PlatformPaymentsPage = lazy(() => import('./platform/PaymentsPage'));
const PlatformPlansPage = lazy(() => import('./platform/PlansPage'));
const TenantOverviewPage = lazy(() => import('./tenant/OverviewPage'));
const TenantCustomersPage = lazy(() => import('./tenant/CustomersPage'));
const TenantInstallmentsPage = lazy(() => import('./tenant/InstallmentsPage'));
const TenantProductsPage = lazy(() => import('./tenant/ProductsPage'));
const StaffTodayPage = lazy(() => import('./staff/TodayPage'));
const ClientHomePage = lazy(() => import('./client/HomePage'));
const PageLoading = ({ label } = {}) => (_jsx("div", { className: "grid min-h-[40vh] place-items-center text-sm text-muted", children: _jsxs("span", { className: "inline-flex items-center gap-2", children: [_jsx("span", { className: "h-2 w-2 animate-pulse rounded-full bg-accent" }), label ?? 'Yuklanmoqda…'] }) }));
const Placeholder = ({ title }) => (_jsxs("div", { className: "card p-10 text-center", children: [_jsx("h2", { className: "text-xl font-semibold", children: title }), _jsx("p", { className: "mt-2 text-sm text-muted", children: "Sahifa keyingi sprintda quriladi." })] }));
// ── App-level bootstrapping: detect Telegram WebApp once ───────────────────
function useTelegramBootstrap() {
    const [outcome, setOutcome] = useState(null);
    useEffect(() => {
        (async () => {
            const result = await bootstrapTelegramAutoLogin();
            setOutcome(result);
        })();
    }, []);
    return outcome;
}
// ── Auth guard ──────────────────────────────────────────────────────────────
function RequireAuth({ tgBootstrap }) {
    const { i18n } = useTranslation();
    const locale = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
    const token = getSessionToken();
    const meQuery = useMe();
    const location = useLocation();
    if (!token) {
        // We tried to auto-login via Telegram but it failed — show a clear error
        // instead of looping back into Telegram-only routes.
        if (tgBootstrap.kind === 'error' || tgBootstrap.kind === 'init-data-missing') {
            return _jsx(TelegramBootstrapError, { outcome: tgBootstrap });
        }
        return _jsx(Navigate, { to: `/auth/login?next=${encodeURIComponent(location.pathname)}`, replace: true });
    }
    if (meQuery.isLoading)
        return _jsx(PageLoading, {});
    if (meQuery.isError)
        return _jsx(Navigate, { to: `/auth/login?next=${encodeURIComponent(location.pathname)}`, replace: true });
    if (meQuery.data) {
        if (location.pathname === '/app' || location.pathname === `/${locale}/app`) {
            const me = meQuery.data;
            const target = me.platformRole
                ? `/${locale}/platform/overview`
                : (me.tenants?.[0]
                    ? (me.tenants[0].role === 'sales'
                        ? `/${locale}/staff/today`
                        : `/${locale}/tenant/overview`)
                    : `/${locale}/me/home`);
            return _jsx(Navigate, { to: target, replace: true });
        }
    }
    return _jsx(Outlet, {});
}
function TelegramBootstrapError({ outcome }) {
    const msg = outcome.kind === 'init-data-missing'
        ? "Telegram'dan ma'lumot kelmadi. Botni qaytadan oching va menyudagi \"Muddato'ni ochish\" tugmasini bosing."
        : outcome.kind === 'error'
            ? (outcome.message ?? 'Kirishda xatolik')
            : 'Noma\'lum holat';
    const debug = (outcome.kind === 'init-data-missing' || outcome.kind === 'error')
        ? outcome.debug
        : undefined;
    return (_jsx("main", { className: "grid min-h-screen place-items-center bg-cream px-6", children: _jsxs("div", { className: "card max-w-md p-8 text-center", children: [_jsx("div", { className: "kicker text-danger", children: "XATOLIK" }), _jsx("h1", { className: "mt-2 text-2xl font-semibold", children: "Telegram orqali kirib bo'lmadi" }), _jsx("p", { className: "mt-3 text-sm text-ink-soft", children: msg }), debug && (_jsx("pre", { className: "mt-4 max-h-40 overflow-auto rounded-lg bg-cream p-3 text-left text-[11px] font-mono text-muted", children: debug })), _jsxs("div", { className: "mt-6 flex flex-col items-center gap-2", children: [_jsxs("a", { href: openInTelegramUrl('login'), target: "_blank", rel: "noreferrer", className: "inline-flex h-11 w-full items-center justify-center rounded-xl bg-ink px-5 text-sm font-medium text-white hover:brightness-110", children: ["@", BOT_USERNAME, "'ni qaytadan ochish"] }), _jsx("button", { onClick: () => location.reload(), className: "text-[12px] text-muted hover:text-ink", children: "Sahifani yangilash" })] })] }) }));
}
// ── Persona shells ──────────────────────────────────────────────────────────
function PlatformShell() {
    const { t, i18n } = useTranslation();
    const locale = (useParams().locale ?? i18n.language);
    const me = useSession((s) => s.me);
    return (_jsx(AppShell, { sidebarItems: sidebarFor('platform', locale, t), bottomNavItems: bottomNavFor('platform', locale, t), contextCard: _jsx(TenantContextCard, { title: "Muddato HQ", subtitle: me?.platformRole ?? 'Super admin', tone: "dark" }), children: _jsx(Suspense, { fallback: _jsx(PageLoading, {}), children: _jsxs(Routes, { children: [_jsx(Route, { index: true, element: _jsx(Navigate, { to: "overview", replace: true }) }), _jsx(Route, { path: "overview", element: _jsx(PlatformOverviewPage, {}) }), _jsx(Route, { path: "tenants", element: _jsx(PlatformTenantsPage, {}) }), _jsx(Route, { path: "payments", element: _jsx(PlatformPaymentsPage, {}) }), _jsx(Route, { path: "catalog", element: _jsx(Placeholder, { title: t('nav.catalog') }) }), _jsx(Route, { path: "plans", element: _jsx(PlatformPlansPage, {}) }), _jsx(Route, { path: "ads", element: _jsx(Placeholder, { title: t('nav.ads') }) }), _jsx(Route, { path: "promos", element: _jsx(Placeholder, { title: t('nav.promos') }) }), _jsx(Route, { path: "referrals", element: _jsx(Placeholder, { title: t('nav.referrals') }) }), _jsx(Route, { path: "admins", element: _jsx(Placeholder, { title: t('nav.admins') }) }), _jsx(Route, { path: "audit", element: _jsx(Placeholder, { title: t('nav.audit') }) }), _jsx(Route, { path: "settings", element: _jsx(Placeholder, { title: t('nav.settings') }) }), _jsx(Route, { path: "profile", element: _jsx(Placeholder, { title: t('nav.profile') }) })] }) }) }));
}
function TenantShell() {
    const { t, i18n } = useTranslation();
    const locale = (useParams().locale ?? i18n.language);
    const me = useSession((s) => s.me);
    const activeTenantId = useSession((s) => s.activeTenantId);
    const tenant = me?.tenants.find((tn) => tn.id === activeTenantId) ?? me?.tenants?.[0];
    return (_jsx(AppShell, { sidebarItems: sidebarFor('tenant', locale, t), bottomNavItems: bottomNavFor('tenant', locale, t), contextCard: tenant && _jsx(TenantContextCard, { title: tenant.name, subtitle: "Business", tone: "accent" }), children: _jsx(Suspense, { fallback: _jsx(PageLoading, {}), children: _jsxs(Routes, { children: [_jsx(Route, { index: true, element: _jsx(Navigate, { to: "overview", replace: true }) }), _jsx(Route, { path: "overview", element: _jsx(TenantOverviewPage, {}) }), _jsx(Route, { path: "customers", element: _jsx(TenantCustomersPage, {}) }), _jsx(Route, { path: "products", element: _jsx(TenantProductsPage, {}) }), _jsx(Route, { path: "installments", element: _jsx(TenantInstallmentsPage, {}) }), _jsx(Route, { path: "payments", element: _jsx(Placeholder, { title: t('nav.payments') }) }), _jsx(Route, { path: "broadcasts", element: _jsx(Placeholder, { title: t('nav.broadcasts') }) }), _jsx(Route, { path: "staff", element: _jsx(Placeholder, { title: t('nav.staff') }) }), _jsx(Route, { path: "settings", element: _jsx(Placeholder, { title: t('nav.businessSettings') }) }), _jsx(Route, { path: "profile", element: _jsx(Placeholder, { title: t('nav.profile') }) })] }) }) }));
}
function StaffShell() {
    const { t, i18n } = useTranslation();
    const locale = (useParams().locale ?? i18n.language);
    const me = useSession((s) => s.me);
    const activeTenantId = useSession((s) => s.activeTenantId);
    const tenant = me?.tenants.find((tn) => tn.id === activeTenantId) ?? me?.tenants?.[0];
    return (_jsx(AppShell, { sidebarItems: sidebarFor('staff', locale, t), bottomNavItems: bottomNavFor('staff', locale, t), contextCard: tenant && _jsx(TenantContextCard, { title: tenant.name, subtitle: "STAFF \u00B7 Sotuvchi", tone: "accent" }), children: _jsx(Suspense, { fallback: _jsx(PageLoading, {}), children: _jsxs(Routes, { children: [_jsx(Route, { index: true, element: _jsx(Navigate, { to: "today", replace: true }) }), _jsx(Route, { path: "today", element: _jsx(StaffTodayPage, {}) }), _jsx(Route, { path: "customers", element: _jsx(Placeholder, { title: t('nav.customers') }) }), _jsx(Route, { path: "installments", element: _jsx(Placeholder, { title: t('nav.installments') }) }), _jsx(Route, { path: "payments", element: _jsx(Placeholder, { title: t('nav.payments') }) })] }) }) }));
}
function ClientShell() {
    const { t, i18n } = useTranslation();
    const locale = (useParams().locale ?? i18n.language);
    return (_jsx(AppShell, { sidebarItems: sidebarFor('client', locale, t), bottomNavItems: bottomNavFor('client', locale, t), children: _jsx(Suspense, { fallback: _jsx(PageLoading, {}), children: _jsxs(Routes, { children: [_jsx(Route, { index: true, element: _jsx(Navigate, { to: "home", replace: true }) }), _jsx(Route, { path: "home", element: _jsx(ClientHomePage, {}) }), _jsx(Route, { path: "products", element: _jsx(Placeholder, { title: t('nav.products') }) }), _jsx(Route, { path: "plans", element: _jsx(Placeholder, { title: t('nav.installments') }) }), _jsx(Route, { path: "profile", element: _jsx(Placeholder, { title: t('nav.profile') }) })] }) }) }));
}
// ── Top-level router ───────────────────────────────────────────────────────
export function AppRouter() {
    const tgBootstrap = useTelegramBootstrap();
    if (tgBootstrap === null)
        return _jsx(PageLoading, {});
    // If the page was launched inside Telegram and we got a token → go to /app
    // which picks the right persona dashboard. Otherwise → landing.
    const insideTg = isInsideTelegramClient();
    return (_jsx(Suspense, { fallback: _jsx(PageLoading, {}), children: _jsxs(Routes, { children: [_jsx(Route, { path: "/", element: insideTg && tgBootstrap.kind === 'logged-in'
                        ? _jsx(Navigate, { to: "/app", replace: true })
                        : _jsx(Navigate, { to: "/uz", replace: true }) }), _jsx(Route, { path: "/uz", element: _jsx(LandingPage, {}) }), _jsx(Route, { path: "/ru", element: _jsx(LandingPage, {}) }), _jsx(Route, { path: "/:locale/demo", element: _jsx(DemoPage, {}) }), _jsx(Route, { path: "/auth/login", element: _jsx(LoginPage, {}) }), _jsx(Route, { path: "/auth/telegram-callback", element: _jsx(TelegramCallbackPage, {}) }), _jsxs(Route, { element: _jsx(RequireAuth, { tgBootstrap: tgBootstrap }), children: [_jsx(Route, { path: "/app", element: _jsx(PageLoading, {}) }), _jsx(Route, { path: "/:locale/app", element: _jsx(PageLoading, {}) }), _jsx(Route, { path: "/:locale/platform/*", element: _jsx(PlatformShell, {}) }), _jsx(Route, { path: "/:locale/tenant/*", element: _jsx(TenantShell, {}) }), _jsx(Route, { path: "/:locale/staff/*", element: _jsx(StaffShell, {}) }), _jsx(Route, { path: "/:locale/me/*", element: _jsx(ClientShell, {}) })] }), _jsx(Route, { path: "*", element: _jsx(NotFound, {}) })] }) }));
}
function NotFound() {
    return (_jsx("main", { className: "grid min-h-screen place-items-center", children: _jsxs("div", { className: "text-center", children: [_jsx("div", { className: "kicker", children: "404" }), _jsx("h1", { className: "mt-2 text-3xl font-semibold", children: "Sahifa topilmadi" })] }) }));
}
