import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { Icon, type IconName } from "./icons";
import type { PrincipalType } from "../lib/types";

interface Tab { to: string; key: string; icon: IconName }

// Max 5 primary tabs per surface. Secondary pages live under Profile.
const TABS: Record<PrincipalType, Tab[]> = {
  platform: [
    { to: "/", key: "nav.overview", icon: "overview" },
    { to: "/tenants", key: "nav.tenants", icon: "tenants" },
    { to: "/payments", key: "nav.payments", icon: "payments" },
    { to: "/catalog", key: "nav.catalog", icon: "catalog" },
    { to: "/profile", key: "nav.profile", icon: "account" },
  ],
  tenant_admin: [
    { to: "/", key: "nav.overview", icon: "overview" },
    { to: "/clients", key: "nav.clients", icon: "clients" },
    { to: "/installments", key: "nav.installments", icon: "installments" },
    { to: "/payments", key: "nav.payments", icon: "payments" },
    { to: "/profile", key: "nav.profile", icon: "account" },
  ],
  client: [
    { to: "/", key: "nav.account", icon: "overview" },
    { to: "/profile", key: "nav.profile", icon: "account" },
  ],
};

export default function Layout() {
  const t = useT();
  const { principal, memberships, activeTenantId, setActiveTenant } = useAuth();
  const impersonating = principal?.type === "platform" && !!activeTenantId;
  const surface: PrincipalType = impersonating ? "tenant_admin" : principal?.type ?? "client";
  const tabs = TABS[surface];
  const title = impersonating ? t("app.tenantpanel")
    : principal?.type === "platform" ? t("app.superadmin")
    : principal?.type === "client" ? t("app.client") : t("app.business");

  const navLink = (tab: Tab, variant: "side" | "bottom") => {
    const I = Icon[tab.icon];
    return (
      <NavLink
        key={tab.to}
        to={tab.to}
        end={tab.to === "/"}
        className={({ isActive }) =>
          variant === "side"
            ? `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? "bg-ink text-white" : "text-ink-soft hover:bg-surface-subtle"}`
            : `flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[10px] font-medium transition ${isActive ? "text-accent" : "text-ink-muted"}`
        }
      >
        <I className={variant === "side" ? "h-5 w-5 shrink-0" : "h-[22px] w-[22px]"} />
        <span className={variant === "bottom" ? "leading-none" : ""}>{t(tab.key)}</span>
      </NavLink>
    );
  };

  return (
    <div className="flex min-h-full">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-black/5 bg-surface px-3 py-4 md:flex">
        <div className="px-2">
          <div className="text-[15px] font-semibold tracking-tight">{title}</div>
          <div className="truncate text-xs text-ink-muted">{principal?.name || principal?.type}</div>
        </div>
        {impersonating && (
          <button className="mt-3 rounded-lg bg-accent/10 px-3 py-2 text-xs font-medium text-accent" onClick={() => setActiveTenant(null)}>
            ← {t("common.back_to_admin")}
          </button>
        )}
        <nav className="mt-4 flex flex-1 flex-col gap-1">{tabs.map((tb) => navLink(tb, "side"))}</nav>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header — `tg-header` pads the top by the larger of
            env(safe-area-inset-top) and Telegram's contentSafeAreaInset.top
            so the Close/Minimize/3-dot buttons in fullscreen never overlap
            our title or action buttons. */}
        <header className="tg-header sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-black/5 bg-surface/85 px-4 pb-3 backdrop-blur md:hidden">
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-semibold tracking-tight text-ink">{title}</div>
            {impersonating ? (
              <button className="text-xs font-medium text-accent" onClick={() => setActiveTenant(null)}>← {t("common.back_to_admin")}</button>
            ) : (
              <div className="truncate text-xs text-ink-muted">{principal?.name || principal?.type || ""}</div>
            )}
          </div>
          {!impersonating && memberships.length > 1 && (
            <select className="max-w-[40%] shrink-0 truncate rounded-lg bg-surface-subtle px-2 py-1.5 text-xs ring-1 ring-black/5" value={activeTenantId ?? ""} onChange={(e) => setActiveTenant(e.target.value)}>
              {memberships.map((m) => <option key={m.tenant_id} value={m.tenant_id}>{m.business_name}</option>)}
            </select>
          )}
        </header>

        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      {tabs.length > 1 && (
        <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-black/5 bg-surface/95 backdrop-blur md:hidden safe-bottom">
          {tabs.map((tb) => navLink(tb, "bottom"))}
        </nav>
      )}
    </div>
  );
}
