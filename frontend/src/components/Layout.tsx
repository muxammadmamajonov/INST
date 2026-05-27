import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { Icon, type IconName } from "./icons";
import { Lockup } from "./Logo";
import { RouteErrorBoundary } from "./ErrorBoundary";
import { Dropdown } from "./Dropdown";
import type { PrincipalType } from "../lib/types";

interface Tab { to: string; key: string; icon: IconName }

// Per-route crash isolation. The `key={pathname}` forces the boundary to
// unmount and remount whenever the user navigates — so a page that crashed
// gets a fresh boundary on the next route, and the user "heals" by simply
// switching tabs and coming back, exactly as requested.
function ScopedRouteBoundary({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return <RouteErrorBoundary key={pathname}>{children}</RouteErrorBoundary>;
}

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
            ? `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-ink-900 text-white"
                  : "text-ink-700 hover:bg-surface-subtle"
              }`
            : `flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[10px] font-semibold transition ${
                isActive ? "text-accent" : "text-ink-muted"
              }`
        }
      >
        <I className={variant === "side" ? "h-5 w-5 shrink-0" : "h-[22px] w-[22px]"} />
        <span className={variant === "bottom" ? "leading-none" : ""}>{t(tab.key)}</span>
      </NavLink>
    );
  };

  return (
    <div className="flex min-h-full" style={{ background: "var(--bg)" }}>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-black/[0.06] bg-surface px-3 py-4 md:flex">
        <div className="mb-1 flex items-center gap-2 px-2 py-1">
          <Lockup size={18} />
        </div>
        <div className="px-2 pt-3">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">
            {title}
          </div>
          <div className="mt-0.5 truncate text-[13px] font-medium text-ink-700">
            {principal?.name || principal?.type}
          </div>
        </div>
        {impersonating && (
          <button
            className="mt-3 rounded-xl px-3 py-2 text-xs font-semibold"
            style={{ background: "var(--primary-soft)", color: "var(--primary)" }}
            onClick={() => setActiveTenant(null)}
          >
            ← {t("common.back_to_admin")}
          </button>
        )}
        <nav className="mt-4 flex flex-1 flex-col gap-1">{tabs.map((tb) => navLink(tb, "side"))}</nav>
        <div className="px-2 pb-2 font-mono text-[10px] tracking-wider text-ink-muted">
          muddato.uz
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header — `.tg-header` pads top by max(env(safe-area-inset-top),
            Telegram's contentSafeAreaInset.top) AND right/left by the safe-area
            insets so the Close/Min/3-dot overlay never covers the title or the
            right-side action button. */}
        <header className="tg-header sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-black/[0.06] pb-3 md:hidden"
                style={{ background: "color-mix(in oklch, var(--bg) 92%, transparent)", backdropFilter: "blur(10px)" }}>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Lockup size={15} />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-500">
                {title}
              </div>
              {impersonating ? (
                <button
                  className="text-xs font-semibold"
                  style={{ color: "var(--primary)" }}
                  onClick={() => setActiveTenant(null)}
                >
                  ← {t("common.back_to_admin")}
                </button>
              ) : (
                <div className="truncate text-[13px] font-semibold text-ink-900">
                  {principal?.name || principal?.type || ""}
                </div>
              )}
            </div>
          </div>
          {!impersonating && memberships.length > 1 && (
            <Dropdown
              value={activeTenantId ?? memberships[0]?.tenant_id ?? ""}
              onChange={(v) => setActiveTenant(v)}
              options={memberships.map((m) => ({ value: m.tenant_id, label: m.business_name }))}
              size="sm"
              align="end"
              ariaLabel="business"
              className="max-w-[40%]"
            />
          )}
        </header>

        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6">
          <ScopedRouteBoundary>
            <Outlet />
          </ScopedRouteBoundary>
        </main>
      </div>

      {/* Mobile bottom nav */}
      {tabs.length > 1 && (
        <nav
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex border-t border-black/[0.06] md:hidden"
          style={{ background: "color-mix(in oklch, white 92%, transparent)", backdropFilter: "blur(12px)" }}
        >
          {tabs.map((tb) => navLink(tb, "bottom"))}
        </nav>
      )}
    </div>
  );
}
