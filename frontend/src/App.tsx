import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { authTelegram } from "./lib/api";
import { getInitData, getScopeAndTenant, isLocalhost, isTelegram } from "./lib/telegram";
import Layout from "./components/Layout";
import { Spinner } from "./components/ui";
import Login from "./pages/Login";
import Landing from "./pages/Landing";
import TelegramAuthError from "./pages/TelegramAuthError";
import TelegramCallback from "./pages/TelegramCallback";
import Product from "./pages/marketing/Product";
import Company from "./pages/marketing/Company";
import Legal from "./pages/marketing/Legal";
import Contact from "./pages/marketing/Contact";

// Platform pages
import PDashboard from "./pages/platform/Dashboard";
import PTenants from "./pages/platform/Tenants";
import PPlans from "./pages/platform/Plans";
import PPayments from "./pages/platform/Payments";
import PCatalog from "./pages/platform/Catalog";
import PAds from "./pages/platform/Ads";
import PSettings from "./pages/platform/Settings";
import PReferrals from "./pages/platform/Referrals";
import PUsers from "./pages/platform/Users";
import PPromos from "./pages/platform/Promos";
import PAudit from "./pages/platform/Audit";
import PricingPlans from "./pages/PricingPlans";

// Tenant pages
import TDashboard from "./pages/tenant/Dashboard";
import TClients from "./pages/tenant/Clients";
import TProducts from "./pages/tenant/Products";
import TInstallments from "./pages/tenant/Installments";
import TPayments from "./pages/tenant/Payments";
import TBroadcasts from "./pages/tenant/Broadcasts";
import TSettings from "./pages/tenant/Settings";

// Client pages
import CHome from "./pages/client/Home";

// Shared
import Profile from "./pages/Profile";
import ProfileSettings from "./pages/ProfileSettings";
import Referrals from "./pages/Referrals";

export default function App() {
  const { accessToken, principal, setAuth, activeTenantId } = useAuth();
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      if (accessToken) {
        setBooting(false);
        return;
      }
      if (isTelegram()) {
        try {
          const { scope, tenantId } = getScopeAndTenant();
          const res = await authTelegram(getInitData(), scope, tenantId);
          if (active) setAuth(res);
        } catch (e: any) {
          if (active) setError(e?.message ?? "Auth failed");
        }
      }
      if (active) setBooting(false);
    }
    bootstrap();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (booting) return <Spinner />;
  if (!accessToken || !principal) {
    // Production: web users (not inside Telegram, not localhost) see the
    // muddato.uz marketing site — landing + Product/Company/Legal/Contact
    // routes — with the Telegram Login Widget on the landing hero.
    // Telegram Mini App users go straight through the WebApp initData
    // flow (handled above). Localhost keeps the dev sign-in for testing.
    if (!isTelegram() && !isLocalhost()) {
      return (
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/product" element={<Product />} />
          <Route path="/company" element={<Company />} />
          <Route path="/legal" element={<Legal />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/login" element={<Login error={error} />} />
          <Route path="/auth/telegram-callback" element={<TelegramCallback />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      );
    }
    // Inside Telegram: if auth bootstrapped but failed, show a real error
    // screen (NOT the dev login form). Only localhost gets the dev form.
    if (isTelegram()) return <TelegramAuthError error={error} />;
    return <Login error={error} />;
  }

  // Platform owner "viewing a tenant" (impersonation) renders the tenant panel.
  const tenantView = principal.type === "tenant_admin" || (principal.type === "platform" && !!activeTenantId);
  const platformView = principal.type === "platform" && !activeTenantId;

  return (
    <Routes>
      <Route element={<Layout />}>
        {platformView && (
          <>
            <Route index element={<PDashboard />} />
            <Route path="tenants" element={<PTenants />} />
            <Route path="plans" element={<PPlans />} />
            <Route path="payments" element={<PPayments />} />
            <Route path="catalog" element={<PCatalog />} />
            <Route path="ads" element={<PAds />} />
            <Route path="settings" element={<PSettings />} />
            <Route path="referrals" element={<PReferrals />} />
            <Route path="users" element={<PUsers />} />
            <Route path="promos" element={<PPromos />} />
            <Route path="audit" element={<PAudit />} />
            <Route path="pricing" element={<PricingPlans />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/settings" element={<ProfileSettings />} />
            <Route path="referral" element={<Referrals />} />
          </>
        )}
        {tenantView && (
          <>
            <Route index element={<TDashboard />} />
            <Route path="clients" element={<TClients />} />
            <Route path="products" element={<TProducts />} />
            <Route path="installments" element={<TInstallments />} />
            <Route path="payments" element={<TPayments />} />
            <Route path="broadcasts" element={<TBroadcasts />} />
            <Route path="settings" element={<TSettings />} />
            <Route path="pricing" element={<PricingPlans />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/settings" element={<ProfileSettings />} />
            <Route path="referral" element={<Referrals />} />
          </>
        )}
        {principal.type === "client" && (
          <>
            <Route index element={<CHome />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/settings" element={<ProfileSettings />} />
          </>
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
