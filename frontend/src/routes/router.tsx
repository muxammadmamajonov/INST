import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Suspense, lazy, useEffect, useState } from 'react';

import { AppShell } from '@/components/layout/AppShell';
import { TenantContextCard } from '@/components/layout/Sidebar';
import { useSession } from '@/store/session';
import { useMe, bootstrapTelegramAutoLogin } from '@/hooks/useMe';
import { getSessionToken } from '@/lib/api';
import { isInsideTelegram } from '@/lib/telegram';
import { sidebarFor, bottomNavFor } from './_navConfig';
import type { Locale } from '@/i18n';

// Marketing + auth
const LandingPage           = lazy(() => import('./marketing/LandingPage'));
const LoginPage             = lazy(() => import('./auth/LoginPage'));

// Persona dashboards
const PlatformOverviewPage  = lazy(() => import('./platform/OverviewPage'));
const TenantOverviewPage    = lazy(() => import('./tenant/OverviewPage'));
const StaffTodayPage        = lazy(() => import('./staff/TodayPage'));
const ClientHomePage        = lazy(() => import('./client/HomePage'));

const PageLoading = () => (
  <div className="grid min-h-[40vh] place-items-center text-sm text-muted">…</div>
);

const Placeholder = ({ title }: { title: string }) => (
  <div className="card p-10 text-center">
    <h2 className="text-xl font-semibold">{title}</h2>
    <p className="mt-2 text-sm text-muted">Sahifa keyingi sprintda quriladi.</p>
  </div>
);

// ── App-level bootstrapping: detect Telegram WebApp once ───────────────────

function useTelegramBootstrap() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        await bootstrapTelegramAutoLogin();
      } finally {
        setReady(true);
      }
    })();
  }, []);
  return ready;
}

// ── Auth guard ──────────────────────────────────────────────────────────────

function RequireAuth() {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const token = getSessionToken();
  const meQuery = useMe();
  const location = useLocation();

  if (!token) {
    // Inside Telegram → bootstrap is still settling; wait a tick.
    if (isInsideTelegram()) return <PageLoading />;
    return <Navigate to={`/auth/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (meQuery.isLoading) return <PageLoading />;
  if (meQuery.isError) return <Navigate to={`/auth/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (meQuery.data) {
    // First navigation after auth → /app → pick the right persona dashboard.
    if (location.pathname === '/app' || location.pathname === `/${locale}/app`) {
      const me = meQuery.data;
      const target = me.platformRole
        ? `/${locale}/platform/overview`
        : (me.tenants?.[0]
            ? (me.tenants[0]!.role === 'sales'
                ? `/${locale}/staff/today`
                : `/${locale}/tenant/overview`)
            : `/${locale}/me/home`);
      return <Navigate to={target} replace />;
    }
  }
  return <Outlet />;
}

// ── Persona shells ──────────────────────────────────────────────────────────

function PlatformShell() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  const me = useSession((s) => s.me);
  return (
    <AppShell
      sidebarItems={sidebarFor('platform', locale, t)}
      bottomNavItems={bottomNavFor('platform', locale, t)}
      contextCard={<TenantContextCard title="Muddato HQ" subtitle={me?.platformRole ?? 'Super admin'} tone="dark" />}
    >
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview"  element={<PlatformOverviewPage />} />
          <Route path="tenants"   element={<Placeholder title={t('nav.tenants')} />} />
          <Route path="payments"  element={<Placeholder title={t('nav.payments')} />} />
          <Route path="catalog"   element={<Placeholder title={t('nav.catalog')} />} />
          <Route path="plans"     element={<Placeholder title={t('nav.plans')} />} />
          <Route path="ads"       element={<Placeholder title={t('nav.ads')} />} />
          <Route path="promos"    element={<Placeholder title={t('nav.promos')} />} />
          <Route path="referrals" element={<Placeholder title={t('nav.referrals')} />} />
          <Route path="admins"    element={<Placeholder title={t('nav.admins')} />} />
          <Route path="audit"     element={<Placeholder title={t('nav.audit')} />} />
          <Route path="settings"  element={<Placeholder title={t('nav.settings')} />} />
          <Route path="profile"   element={<Placeholder title={t('nav.profile')} />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

function TenantShell() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  const me = useSession((s) => s.me);
  const activeTenantId = useSession((s) => s.activeTenantId);
  const tenant = me?.tenants.find((tn) => tn.id === activeTenantId) ?? me?.tenants?.[0];

  return (
    <AppShell
      sidebarItems={sidebarFor('tenant', locale, t)}
      bottomNavItems={bottomNavFor('tenant', locale, t)}
      contextCard={tenant && <TenantContextCard title={tenant.name} subtitle="Business" tone="accent" />}
    >
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview"     element={<TenantOverviewPage />} />
          <Route path="customers"    element={<Placeholder title={t('nav.customers')} />} />
          <Route path="products"     element={<Placeholder title={t('nav.products')} />} />
          <Route path="installments" element={<Placeholder title={t('nav.installments')} />} />
          <Route path="payments"     element={<Placeholder title={t('nav.payments')} />} />
          <Route path="broadcasts"   element={<Placeholder title={t('nav.broadcasts')} />} />
          <Route path="staff"        element={<Placeholder title={t('nav.staff')} />} />
          <Route path="settings"     element={<Placeholder title={t('nav.businessSettings')} />} />
          <Route path="profile"      element={<Placeholder title={t('nav.profile')} />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

function StaffShell() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  const me = useSession((s) => s.me);
  const activeTenantId = useSession((s) => s.activeTenantId);
  const tenant = me?.tenants.find((tn) => tn.id === activeTenantId) ?? me?.tenants?.[0];

  return (
    <AppShell
      sidebarItems={sidebarFor('staff', locale, t)}
      bottomNavItems={bottomNavFor('staff', locale, t)}
      contextCard={tenant && <TenantContextCard title={tenant.name} subtitle="STAFF · Sotuvchi" tone="accent" />}
    >
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Navigate to="today" replace />} />
          <Route path="today"        element={<StaffTodayPage />} />
          <Route path="customers"    element={<Placeholder title={t('nav.customers')} />} />
          <Route path="installments" element={<Placeholder title={t('nav.installments')} />} />
          <Route path="payments"     element={<Placeholder title={t('nav.payments')} />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

function ClientShell() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  return (
    <AppShell
      sidebarItems={sidebarFor('client', locale, t)}
      bottomNavItems={bottomNavFor('client', locale, t)}
    >
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home"     element={<ClientHomePage />} />
          <Route path="products" element={<Placeholder title={t('nav.products')} />} />
          <Route path="plans"    element={<Placeholder title={t('nav.installments')} />} />
          <Route path="profile"  element={<Placeholder title={t('nav.profile')} />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

// ── Top-level router ───────────────────────────────────────────────────────

export function AppRouter() {
  const tgReady = useTelegramBootstrap();
  if (!tgReady) return <PageLoading />;

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* If the page loads inside Telegram, /app does the persona pivot. */}
        <Route path="/" element={isInsideTelegram() ? <Navigate to="/app" replace /> : <Navigate to="/uz" replace />} />

        {/* Public marketing */}
        <Route path="/uz" element={<LandingPage />} />
        <Route path="/ru" element={<LandingPage />} />

        {/* Auth */}
        <Route path="/auth/login" element={<LoginPage />} />

        {/* Authenticated app */}
        <Route element={<RequireAuth />}>
          <Route path="/app" element={<PageLoading />} />
          <Route path="/:locale/app" element={<PageLoading />} />
          <Route path="/:locale/platform/*" element={<PlatformShell />} />
          <Route path="/:locale/tenant/*"   element={<TenantShell />} />
          <Route path="/:locale/staff/*"    element={<StaffShell />} />
          <Route path="/:locale/me/*"       element={<ClientShell />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center">
      <div className="text-center">
        <div className="kicker">404</div>
        <h1 className="mt-2 text-3xl font-semibold">Sahifa topilmadi</h1>
      </div>
    </main>
  );
}
