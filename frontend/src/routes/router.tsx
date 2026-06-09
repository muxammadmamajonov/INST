import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Suspense, lazy, useEffect, useRef } from 'react';

import { AppShell } from '@/components/layout/AppShell';
import { ClientShell as ClientFrame } from '@/components/layout/ClientShell';
import { TrialBanner, BlockedGate } from '@/components/layout/TrialBanner';
import { LoadingSplash } from '@/components/ui/LoadingSplash';
import { useMe } from '@/hooks/useMe';
import { getSessionToken, setSessionToken } from '@/lib/api';
import { isInsideTelegramClient } from '@/lib/telegram';
import { sidebarFor, bottomNavFor } from './_navConfig';
import { useSession } from '@/store/session';
import { personaFor, personaHome } from '@/store/persona';
import type { Locale } from '@/i18n';
import type { Persona } from '@/types';

// Eager — these are the critical paths the user lands on first; Suspense
// fallbacks on these would re-introduce the "Yuklanmoqda…" loop seen in
// the Telegram Mini-App in-browser webview.
import LoginPage from './auth/LoginPage';
import SignupPage from './auth/SignupPage';
import TelegramCallbackPage from './auth/TelegramCallbackPage';
import ProfilePage from './shared/ProfilePage';

// Marketing — fine to lazy-load (visitors are on Wi-Fi, not Telegram webview).
const LandingPage          = lazy(() => import('./marketing/LandingPage'));
const PricingPage          = lazy(() => import('./marketing/PricingPage'));
const FeaturesPage         = lazy(() => import('./marketing/FeaturesPage'));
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
const PlatformAdminsPage    = lazy(() => import('./platform/AdminsPage'));
const PlatformAuditPage     = lazy(() => import('./platform/AuditPage'));
const PlatformPromosPage    = lazy(() => import('./platform/PromosPage'));
const PlatformAdsPage       = lazy(() => import('./platform/AdsPage'));
const PlatformReferralsPage = lazy(() => import('./platform/ReferralsPage'));
const PlatformSettingsPage  = lazy(() => import('./platform/SettingsPage'));
const PlatformCatalogPage   = lazy(() => import('./platform/CatalogPage'));
const PlatformUsersPage     = lazy(() => import('./platform/UsersPage'));
const PlatformBroadcastsPage = lazy(() => import('./platform/BroadcastsPage'));
const TenantOverviewPage    = lazy(() => import('./tenant/OverviewPage'));
const TenantCustomersPage   = lazy(() => import('./tenant/CustomersPage'));
const TenantInstallmentsPage= lazy(() => import('./tenant/InstallmentsPage'));
const TenantPaymentsPage    = lazy(() => import('./tenant/PaymentsPage'));
const TenantBroadcastsPage  = lazy(() => import('./tenant/BroadcastsPage'));
const TenantSettingsPage    = lazy(() => import('./tenant/SettingsPage'));
const TenantStaffPage       = lazy(() => import('./tenant/StaffPage'));
const TenantReportsPage     = lazy(() => import('./tenant/ReportsPage'));
const TenantBillingPage     = lazy(() => import('./tenant/BillingPage'));
const TenantImportPage      = lazy(() => import('./tenant/ImportPage'));
const JoinPage              = lazy(() => import('./m/JoinPage'));
const ClientWelcomePage     = lazy(() => import('./client/WelcomePage'));
const StaffTodayPage        = lazy(() => import('./staff/TodayPage'));
const StaffCustomersPage    = lazy(() => import('./staff/CustomersPage'));
const StaffSalesPage        = lazy(() => import('./staff/SalesPage'));
const StaffPaymentsPage     = lazy(() => import('./staff/PaymentsPage'));
const ClientHomePage        = lazy(() => import('./client/HomePage'));
const ClientInstallmentDetailPage = lazy(() => import('./client/InstallmentDetailPage'));
const ClientPayPage         = lazy(() => import('./client/PayPage'));
const ClientReceiptUploadPage = lazy(() => import('./client/ReceiptUploadPage'));
const ClientPayoffPage      = lazy(() => import('./client/PayoffPage'));
const ClientPrivacyPage     = lazy(() => import('./client/PrivacyPage'));

/** Inline loader for inner Suspense boundaries (e.g. lazy page swap inside
 *  an AppShell). The first-paint splash uses <LoadingSplash /> instead. */
const PageLoading = ({ label }: { label?: string } = {}) => (
  <div className="grid min-h-[40vh] place-items-center text-sm text-muted">
    <span className="inline-flex items-center gap-2">
      <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
      {label ?? '…'}
    </span>
  </div>
);

// ── Auth guard (no global bootstrap — never blocks the router) ─────────────

function RequireAuth() {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const token = getSessionToken();
  const meQuery = useMe();
  const location = useLocation();
  const activeTenantId = useSession((s) => s.activeTenantId);
  const impersonating = useSession((s) => s.impersonating);

  if (!token) {
    return <Navigate
      to={`/auth/login?next=${encodeURIComponent(location.pathname)}`}
      replace
    />;
  }

  // Branded fullscreen splash instead of bouncing through /auth/login while
  // /auth/me is in-flight on the first dashboard hit.
  if (meQuery.isLoading) return <LoadingSplash />;

  // /me failed → the bearer is bad. Wipe it explicitly here (don't rely on
  // the axios interceptor racing with React's render) and send the user to
  // /auth/login. LoginPage has no auto-redirect any more, so this is a
  // terminal state — no loop possible.
  if (meQuery.isError) {
    setSessionToken(null);
    return <Navigate to="/auth/login" replace />;
  }

  if (meQuery.data) {
    if (location.pathname === '/app' || location.pathname === `/${locale}/app`) {
      // Land via the SAME persona logic the per-route PersonaGuard uses, so the
      // /app redirect and the guards can never disagree (#58). personaFor falls
      // back to the user's first tenant when the persisted activeTenantId is
      // null/stale, so a fresh-login or just-provisioned-demo owner isn't bounced
      // to the non-client page.
      const persona = personaFor(meQuery.data, activeTenantId, impersonating);
      return <Navigate to={personaHome(persona, locale)} replace />;
    }
  }
  return <Outlet />;
}

// ── Persona gate ─────────────────────────────────────────────────────────────
// The backend enforces authorization (403s), but the SPA must not *render* a
// persona's control surface to the wrong user. Each privileged shell is wrapped
// so a user whose real role doesn't match the URL persona is redirected to
// their own home instead of seeing (and firing queries for) another role's UI.

function PersonaGuard({ allow, children }: { allow: Persona[]; children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const { data: me } = useMe();
  const storeMe = useSession((s) => s.me);
  // On a cold reload (e.g. Telegram ⋮ → Reload) the zustand store lags
  // react-query by one effect tick. resolvePersona() would briefly see me=null,
  // return 'client', and bounce a real owner to the non-client page. Wait for
  // the store to catch up before resolving the persona. (#36)
  // Resolve the persona unconditionally — useSession is a hook and must run on
  // every render (Rules of Hooks), before any early return below.
  const persona = useSession((s) => s.resolvePersona());
  if (me && !storeMe) return <LoadingSplash />;
  if (!allow.includes(persona)) {
    return <Navigate to={personaHome(persona, locale)} replace />;
  }
  return <>{children}</>;
}

// ── Persona shells ──────────────────────────────────────────────────────────

function PlatformShell() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  return (
    <AppShell
      sidebarItems={sidebarFor('platform', locale, t)}
      bottomNavItems={bottomNavFor('platform', locale, t)}
    >
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview"  element={<PlatformOverviewPage />} />
          <Route path="tenants"   element={<PlatformTenantsPage />} />
          <Route path="users"     element={<PlatformUsersPage />} />
          <Route path="payments"  element={<PlatformPaymentsPage />} />
          <Route path="broadcasts" element={<PlatformBroadcastsPage />} />
          <Route path="catalog"   element={<PlatformCatalogPage />} />
          <Route path="plans"     element={<PlatformPlansPage />} />
          <Route path="ads"       element={<PlatformAdsPage />} />
          <Route path="promos"    element={<PlatformPromosPage />} />
          <Route path="referrals" element={<PlatformReferralsPage />} />
          <Route path="admins"    element={<PlatformAdminsPage />} />
          <Route path="audit"     element={<PlatformAuditPage />} />
          <Route path="settings"  element={<PlatformSettingsPage />} />
          <Route path="profile"   element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="overview" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

function TenantShell() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  const { data: me } = useMe();
  const blocked = me?.tenants?.[0]?.status === 'blocked';
  return (
    <AppShell
      sidebarItems={sidebarFor('tenant', locale, t)}
      bottomNavItems={bottomNavFor('tenant', locale, t)}
    >
      <TrialBanner />
      {blocked ? (
        <BlockedGate />
      ) : (
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview"     element={<TenantOverviewPage />} />
          <Route path="customers"    element={<TenantCustomersPage />} />
          <Route path="installments" element={<TenantInstallmentsPage />} />
          <Route path="payments"     element={<TenantPaymentsPage />} />
          <Route path="broadcasts"   element={<TenantBroadcastsPage />} />
          <Route path="staff"        element={<TenantStaffPage />} />
          <Route path="reports"      element={<TenantReportsPage />} />
          <Route path="billing"      element={<TenantBillingPage />} />
          <Route path="import"       element={<TenantImportPage />} />
          <Route path="settings"     element={<TenantSettingsPage />} />
          <Route path="profile"      element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="overview" replace />} />
        </Routes>
      </Suspense>
      )}
    </AppShell>
  );
}

function StaffShell() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  return (
    <AppShell
      sidebarItems={sidebarFor('staff', locale, t)}
      bottomNavItems={bottomNavFor('staff', locale, t)}
    >
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Navigate to="today" replace />} />
          <Route path="today"        element={<StaffTodayPage />} />
          <Route path="customers"    element={<StaffCustomersPage />} />
          <Route path="installments" element={<StaffSalesPage />} />
          <Route path="payments"     element={<StaffPaymentsPage />} />
          <Route path="*" element={<Navigate to="today" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

function ClientShell() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  return (
    <ClientFrame navItems={bottomNavFor('client', locale, t)}>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Navigate to="home" replace />} />
          {/* "home" route = Welcome Hub when the user has no installments yet;
              ClientHomePage takes over once installments exist. */}
          <Route path="home"     element={<ClientWelcomePage />} />
          <Route path="my"       element={<ClientHomePage />} />
          <Route path="installments/:id" element={<ClientInstallmentDetailPage />} />
          <Route path="installments/:id/pay" element={<ClientPayPage />} />
          <Route path="installments/:id/receipt" element={<ClientReceiptUploadPage />} />
          <Route path="installments/:id/payoff" element={<ClientPayoffPage />} />
          <Route path="privacy"  element={<ClientPrivacyPage />} />
          <Route path="profile"  element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="home" replace />} />
        </Routes>
      </Suspense>
    </ClientFrame>
  );
}

// ── Route-change focus + scroll management (#559) ───────────────────────────
// SPAs swap content without the native page-load focus reset, so SR users never
// hear the new page and sighted users inherit the old scroll position. On every
// pathname change (after the initial mount, so we don't steal focus on load) we
// scroll to top and move focus to the <main> landmark. tabindex=-1 makes <main>
// programmatically focusable without adding it to the tab order; the scroll
// respects prefers-reduced-motion.
function RouteFocusManager() {
  const { pathname } = useLocation();
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, left: 0, behavior: reduce ? 'auto' : 'smooth' });
    const main = document.querySelector('main');
    if (main instanceof HTMLElement) {
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
    }
  }, [pathname]);
  return null;
}

// ── Per-route document title (#555) ─────────────────────────────────────────
// SPAs don't reset <title> on navigation. Map the deepest recognised path
// segment to a label (reusing the nav.* keys for dashboard routes + a small
// routeTitle.* block for client/marketing/auth) and set "<Page> · Muddato".
// Scanning from the end skips dynamic ids (e.g. /me/installments/:id). Landing
// roots reset to the brand; truly-unmatched paths are left for NotFound's own
// title so the 404 page keeps its specific title.
const ROUTE_TITLE_KEYS: Record<string, string> = {
  overview: 'nav.overview', tenants: 'nav.tenants', users: 'nav.users', customers: 'nav.customers',
  payments: 'nav.payments', broadcasts: 'nav.broadcasts', catalog: 'nav.catalog', plans: 'nav.plans',
  ads: 'nav.ads', promos: 'nav.promos', referrals: 'nav.referrals', admins: 'nav.admins', audit: 'nav.audit',
  settings: 'nav.settings', profile: 'nav.profile', billing: 'nav.billing', import: 'nav.import',
  reports: 'nav.reports', staff: 'nav.staff', installments: 'nav.installments',
  today: 'routeTitle.today', my: 'routeTitle.my', home: 'routeTitle.home', pay: 'routeTitle.pay',
  receipt: 'routeTitle.receipt', payoff: 'routeTitle.payoff', privacy: 'routeTitle.privacy',
  pricing: 'routeTitle.pricing', features: 'routeTitle.features', demo: 'routeTitle.demo',
  contact: 'routeTitle.contact', careers: 'routeTitle.careers', roadmap: 'routeTitle.roadmap',
  terms: 'routeTitle.terms', refund: 'routeTitle.refund', cookies: 'routeTitle.cookies',
  login: 'routeTitle.login', callback: 'routeTitle.login', 'telegram-callback': 'routeTitle.login',
  signup: 'routeTitle.signup', i: 'routeTitle.join',
};

function RouteTitleManager() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  useEffect(() => {
    const segs = pathname.split('/').filter(Boolean);
    let key: string | undefined;
    for (let i = segs.length - 1; i >= 0; i--) {
      if (ROUTE_TITLE_KEYS[segs[i]]) { key = ROUTE_TITLE_KEYS[segs[i]]; break; }
    }
    const isLanding = segs.length === 0 || (segs.length === 1 && (segs[0] === 'uz' || segs[0] === 'ru'));
    if (key) document.title = `${t(key)} · Muddato`;
    else if (isLanding) document.title = 'Muddato';
    // else: unmatched path → leave it for NotFound to title.
  }, [pathname, t]);
  return null;
}

// ── Top-level router ───────────────────────────────────────────────────────

export function AppRouter() {
  // No global bootstrap! Login is a per-page concern handled by LoginPage.
  const tgEntry = isInsideTelegramClient();

  return (
    <Suspense fallback={<PageLoading />}>
      <RouteFocusManager />
      <RouteTitleManager />
      <Routes>
        {/* Inside a Mini-App the page launches at "/" → straight to /app via login bootstrap */}
        <Route path="/" element={<Navigate to={tgEntry ? '/auth/login' : '/uz'} replace />} />

        {/* Public marketing */}
        <Route path="/uz" element={<LandingPage />} />
        <Route path="/ru" element={<LandingPage />} />

        {/* Per-locale marketing extras (English slugs) */}
        <Route path="/:locale/pricing"  element={<PricingPage />} />
        <Route path="/:locale/features" element={<FeaturesPage />} />
        <Route path="/:locale/demo"     element={<DemoPage />} />
        <Route path="/:locale/contact"  element={<ContactPage />} />
        <Route path="/:locale/careers"  element={<CareersPage />} />
        <Route path="/:locale/roadmap"  element={<RoadmapPage />} />
        <Route path="/:locale/terms"    element={<TermsPage />} />
        <Route path="/:locale/privacy"  element={<PrivacyPage />} />
        <Route path="/:locale/refund"   element={<RefundPage />} />
        <Route path="/:locale/cookies"  element={<CookiesPage />} />
        {/* Backwards-compat for the old Uzbek slugs */}
        <Route path="/:locale/tariflar"              element={<Navigate to="../pricing"  replace />} />
        <Route path="/:locale/imkoniyatlar"          element={<Navigate to="../features" replace />} />
        <Route path="/:locale/mahsulot"              element={<Navigate to="../features" replace />} />
        <Route path="/:locale/bog-lanish"            element={<Navigate to="../contact" replace />} />
        <Route path="/:locale/vakansiyalar"          element={<Navigate to="../careers" replace />} />
        <Route path="/:locale/yo-l-xaritasi"         element={<Navigate to="../roadmap" replace />} />
        <Route path="/:locale/foydalanish-shartlari" element={<Navigate to="../terms"   replace />} />
        <Route path="/:locale/maxfiylik"             element={<Navigate to="../privacy" replace />} />
        <Route path="/:locale/pul-qaytarish"         element={<Navigate to="../refund"  replace />} />
        <Route path="/:locale/cookielar"             element={<Navigate to="../cookies" replace />} />

        {/* Public Mini-App: invitation join (customer + staff) */}
        {/* Short slug-less URL is the canonical form; we lookup tenant via token */}
        <Route path="/i/:token"               element={<JoinPage />} />
        <Route path="/m/:slug/i/:token"       element={<JoinPage />} />

        {/* Self-service signup (Round 26) — per-locale */}
        <Route path="/:locale/signup"         element={<SignupPage />} />

        {/* Auth */}
        <Route path="/auth/login"             element={<LoginPage />} />
        {/* Modern OIDC redirect target — registered in @BotFather → Web Login. */}
        <Route path="/auth/callback"          element={<TelegramCallbackPage />} />
        {/* Backwards-compat alias for the legacy widget redirect path. */}
        <Route path="/auth/telegram-callback" element={<TelegramCallbackPage />} />

        {/* Authenticated app */}
        <Route element={<RequireAuth />}>
          <Route path="/app" element={<PageLoading />} />
          <Route path="/:locale/app" element={<PageLoading />} />
          <Route path="/:locale/platform/*" element={<PersonaGuard allow={['platform']}><PlatformShell /></PersonaGuard>} />
          <Route path="/:locale/tenant/*"   element={<PersonaGuard allow={['tenant']}><TenantShell /></PersonaGuard>} />
          <Route path="/:locale/staff/*"    element={<PersonaGuard allow={['staff', 'tenant']}><StaffShell /></PersonaGuard>} />
          <Route path="/:locale/me/*"       element={<ClientShell />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function NotFound() {
  const { t } = useTranslation();
  useEffect(() => { document.title = `${t('common.notFound')} · Muddato`; }, [t]);
  return (
    <main id="main" tabIndex={-1} className="grid min-h-screen place-items-center focus:outline-none">
      <div className="text-center">
        <div className="kicker">404</div>
        <h1 className="mt-2 text-3xl font-semibold">{t('common.notFound')}</h1>
      </div>
    </main>
  );
}
