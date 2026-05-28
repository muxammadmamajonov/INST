import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Suspense, lazy, useEffect, useState } from 'react';

import { AppShell } from '@/components/layout/AppShell';
import { TenantContextCard } from '@/components/layout/Sidebar';
import { useSession } from '@/store/session';
import { useMe, bootstrapTelegramAutoLogin, type BootstrapOutcome } from '@/hooks/useMe';
import { getSessionToken } from '@/lib/api';
import { isInsideTelegramClient, openInTelegramUrl, BOT_USERNAME } from '@/lib/telegram';
import { sidebarFor, bottomNavFor } from './_navConfig';
import type { Locale } from '@/i18n';

// Marketing + auth
const LandingPage           = lazy(() => import('./marketing/LandingPage'));
const DemoPage              = lazy(() => import('./marketing/DemoPage'));
const LoginPage             = lazy(() => import('./auth/LoginPage'));
const TelegramCallbackPage  = lazy(() => import('./auth/TelegramCallbackPage'));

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

// ── App-level bootstrapping: detect Telegram WebApp once ───────────────────

function useTelegramBootstrap() {
  const [outcome, setOutcome] = useState<BootstrapOutcome | null>(null);
  useEffect(() => {
    (async () => {
      const result = await bootstrapTelegramAutoLogin();
      setOutcome(result);
    })();
  }, []);
  return outcome;
}

// ── Auth guard ──────────────────────────────────────────────────────────────

function RequireAuth({ tgBootstrap }: { tgBootstrap: BootstrapOutcome }) {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const token = getSessionToken();
  const meQuery = useMe();
  const location = useLocation();

  if (!token) {
    // We tried to auto-login via Telegram but it failed — show a clear error
    // instead of looping back into Telegram-only routes.
    if (tgBootstrap.kind === 'error' || tgBootstrap.kind === 'init-data-missing') {
      return <TelegramBootstrapError outcome={tgBootstrap} />;
    }
    return <Navigate to={`/auth/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (meQuery.isLoading) return <PageLoading />;
  if (meQuery.isError) return <Navigate to={`/auth/login?next=${encodeURIComponent(location.pathname)}`} replace />;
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

function TelegramBootstrapError({ outcome }: { outcome: BootstrapOutcome }) {
  const msg =
    outcome.kind === 'init-data-missing'
      ? "Telegram'dan ma'lumot kelmadi. Botni qaytadan oching va menyudagi \"Muddato'ni ochish\" tugmasini bosing."
      : outcome.kind === 'error'
        ? (outcome.message ?? 'Kirishda xatolik')
        : 'Noma\'lum holat';
  const debug =
    (outcome.kind === 'init-data-missing' || outcome.kind === 'error')
      ? outcome.debug
      : undefined;

  return (
    <main className="grid min-h-screen place-items-center bg-cream px-6">
      <div className="card max-w-md p-8 text-center">
        <div className="kicker text-danger">XATOLIK</div>
        <h1 className="mt-2 text-2xl font-semibold">Telegram orqali kirib bo'lmadi</h1>
        <p className="mt-3 text-sm text-ink-soft">{msg}</p>
        {debug && (
          <pre className="mt-4 max-h-40 overflow-auto rounded-lg bg-cream p-3 text-left text-[11px] font-mono text-muted">
            {debug}
          </pre>
        )}
        <div className="mt-6 flex flex-col items-center gap-2">
          <a
            href={openInTelegramUrl('login')}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-ink px-5 text-sm font-medium text-white hover:brightness-110"
          >
            @{BOT_USERNAME}'ni qaytadan ochish
          </a>
          <button
            onClick={() => location.reload()}
            className="text-[12px] text-muted hover:text-ink"
          >
            Sahifani yangilash
          </button>
        </div>
      </div>
    </main>
  );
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
  const tgBootstrap = useTelegramBootstrap();
  if (tgBootstrap === null) return <PageLoading />;

  // If the page was launched inside Telegram and we got a token → go to /app
  // which picks the right persona dashboard. Otherwise → landing.
  const insideTg = isInsideTelegramClient();

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={
          insideTg && tgBootstrap.kind === 'logged-in'
            ? <Navigate to="/app" replace />
            : <Navigate to="/uz" replace />
        } />

        {/* Public marketing */}
        <Route path="/uz" element={<LandingPage />} />
        <Route path="/ru" element={<LandingPage />} />
        <Route path="/:locale/demo" element={<DemoPage />} />

        {/* Auth */}
        <Route path="/auth/login" element={<LoginPage />} />
        <Route path="/auth/telegram-callback" element={<TelegramCallbackPage />} />

        {/* Authenticated app */}
        <Route element={<RequireAuth tgBootstrap={tgBootstrap} />}>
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
