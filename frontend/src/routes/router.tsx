import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Suspense, lazy } from 'react';

import { AppShell } from '@/components/layout/AppShell';
import { TenantContextCard } from '@/components/layout/Sidebar';
import { useSession } from '@/store/session';
import { useMe } from '@/hooks/useMe';
import { getSessionToken } from '@/lib/api';
import { isInsideTelegramClient } from '@/lib/telegram';
import { sidebarFor, bottomNavFor } from './_navConfig';
import type { Locale } from '@/i18n';

// Eager — these are the critical paths the user lands on first; Suspense
// fallbacks on these would re-introduce the "Yuklanmoqda…" loop seen in
// the Telegram Mini-App in-browser webview.
import LoginPage from './auth/LoginPage';
import TelegramCallbackPage from './auth/TelegramCallbackPage';
import ProfilePage from './shared/ProfilePage';

// Marketing — fine to lazy-load (visitors are on Wi-Fi, not Telegram webview).
const LandingPage          = lazy(() => import('./marketing/LandingPage'));
const DemoPage             = lazy(() => import('./marketing/DemoPage'));
const ContactPage          = lazy(() => import('./marketing/ContactPage'));
const CareersPage          = lazy(() => import('./marketing/CareersPage'));
const RoadmapPage          = lazy(() => import('./marketing/RoadmapPage'));
const TermsPage            = lazy(() => import('./marketing/legal/TermsPage'));
const PrivacyPage          = lazy(() => import('./marketing/legal/PrivacyPage'));
const RefundPage           = lazy(() => import('./marketing/legal/RefundPage'));
const CookiesPage          = lazy(() => import('./marketing/legal/CookiesPage'));

// Persona dashboards
const PlatformOverviewPage  = lazy(() => import('./platform/OverviewPage'));
const PlatformTenantsPage   = lazy(() => import('./platform/TenantsPage'));
const PlatformPaymentsPage  = lazy(() => import('./platform/PaymentsPage'));
const PlatformPlansPage     = lazy(() => import('./platform/PlansPage'));
const TenantOverviewPage    = lazy(() => import('./tenant/OverviewPage'));
const TenantCustomersPage   = lazy(() => import('./tenant/CustomersPage'));
const TenantInstallmentsPage= lazy(() => import('./tenant/InstallmentsPage'));
const TenantProductsPage    = lazy(() => import('./tenant/ProductsPage'));
const StaffTodayPage        = lazy(() => import('./staff/TodayPage'));
const ClientHomePage        = lazy(() => import('./client/HomePage'));

const PageLoading = ({ label }: { label?: string } = {}) => (
  <div className="grid min-h-[40vh] place-items-center text-sm text-muted">
    <span className="inline-flex items-center gap-2">
      <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
      {label ?? 'Yuklanmoqda…'}
    </span>
  </div>
);

const Placeholder = ({ title }: { title: string }) => (
  <div className="card p-10 text-center">
    <h2 className="text-xl font-semibold">{title}</h2>
    <p className="mt-2 text-sm text-muted">Sahifa keyingi sprintda quriladi.</p>
  </div>
);

// ── Auth guard (no global bootstrap — never blocks the router) ─────────────

function RequireAuth() {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const token = getSessionToken();
  const meQuery = useMe();
  const location = useLocation();

  // If we're inside the Telegram Mini-App without a token, jumping to
  // /auth/login lets that page bootstrap with initData (no loop). If
  // we're in a browser, same destination but the page will show the
  // OAuth widget.
  if (!token) {
    return <Navigate
      to={`/auth/login?next=${encodeURIComponent(location.pathname)}`}
      replace
    />;
  }

  if (meQuery.isLoading) return <PageLoading />;

  // /me failed (almost always 401 because the token is stale or signed
  // by an older deploy). The response interceptor has already removed
  // the token from localStorage; redirect to /auth/login *without*
  // a `next=` so we don't bounce back here while another /me request
  // is still in flight.
  if (meQuery.isError) {
    return <Navigate to="/auth/login" replace />;
  }

  if (meQuery.data) {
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
          <Route path="tenants"   element={<PlatformTenantsPage />} />
          <Route path="payments"  element={<PlatformPaymentsPage />} />
          <Route path="catalog"   element={<Placeholder title={t('nav.catalog')} />} />
          <Route path="plans"     element={<PlatformPlansPage />} />
          <Route path="ads"       element={<Placeholder title={t('nav.ads')} />} />
          <Route path="promos"    element={<Placeholder title={t('nav.promos')} />} />
          <Route path="referrals" element={<Placeholder title={t('nav.referrals')} />} />
          <Route path="admins"    element={<Placeholder title={t('nav.admins')} />} />
          <Route path="audit"     element={<Placeholder title={t('nav.audit')} />} />
          <Route path="settings"  element={<Placeholder title={t('nav.settings')} />} />
          <Route path="profile"   element={<ProfilePage />} />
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
          <Route path="customers"    element={<TenantCustomersPage />} />
          <Route path="products"     element={<TenantProductsPage />} />
          <Route path="installments" element={<TenantInstallmentsPage />} />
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
  // No global bootstrap! Login is a per-page concern handled by LoginPage.
  const tgEntry = isInsideTelegramClient();

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        {/* Inside a Mini-App the page launches at "/" → straight to /app via login bootstrap */}
        <Route path="/" element={<Navigate to={tgEntry ? '/auth/login' : '/uz'} replace />} />

        {/* Public marketing */}
        <Route path="/uz" element={<LandingPage />} />
        <Route path="/ru" element={<LandingPage />} />

        {/* Per-locale marketing extras (English slugs) */}
        <Route path="/:locale/demo"     element={<DemoPage />} />
        <Route path="/:locale/contact"  element={<ContactPage />} />
        <Route path="/:locale/careers"  element={<CareersPage />} />
        <Route path="/:locale/roadmap"  element={<RoadmapPage />} />
        <Route path="/:locale/terms"    element={<TermsPage />} />
        <Route path="/:locale/privacy"  element={<PrivacyPage />} />
        <Route path="/:locale/refund"   element={<RefundPage />} />
        <Route path="/:locale/cookies"  element={<CookiesPage />} />
        {/* Backwards-compat for the old Uzbek slugs */}
        <Route path="/:locale/bog-lanish"            element={<Navigate to="../contact" replace />} />
        <Route path="/:locale/vakansiyalar"          element={<Navigate to="../careers" replace />} />
        <Route path="/:locale/yo-l-xaritasi"         element={<Navigate to="../roadmap" replace />} />
        <Route path="/:locale/foydalanish-shartlari" element={<Navigate to="../terms"   replace />} />
        <Route path="/:locale/maxfiylik"             element={<Navigate to="../privacy" replace />} />
        <Route path="/:locale/pul-qaytarish"         element={<Navigate to="../refund"  replace />} />
        <Route path="/:locale/cookielar"             element={<Navigate to="../cookies" replace />} />

        {/* Auth */}
        <Route path="/auth/login"              element={<LoginPage />} />
        <Route path="/auth/telegram-callback" element={<TelegramCallbackPage />} />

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
