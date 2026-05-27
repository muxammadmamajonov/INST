import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { useState } from "react";
import { Icon, type IconName } from "./icons";
import { Lockup } from "./Logo";
import { RouteErrorBoundary } from "./ErrorBoundary";
import { Dropdown } from "./Dropdown";
import { useI18n, LANGS, type Lang } from "../lib/i18n";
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

// FULL nav per the v4 design — 11 platform routes, 7 tenant routes, 4 staff.
// Desktop sidebar shows every item. Mobile bottom-nav is capped at 5 (the
// physical viewport limit) and overflow is reachable via Profile.
const SIDEBAR_TABS: Record<PrincipalType, Tab[]> = {
  platform: [
    { to: "/", key: "nav.overview", icon: "overview" },
    { to: "/tenants", key: "nav.tenants", icon: "tenants" },
    { to: "/payments", key: "nav.payments", icon: "payments" },
    { to: "/catalog", key: "nav.catalog", icon: "catalog" },
    { to: "/plans", key: "nav.plans", icon: "plans" },
    { to: "/ads", key: "nav.ads", icon: "ads" },
    { to: "/promos", key: "promos.title", icon: "promos" },
    { to: "/referrals", key: "refadmin.title", icon: "referrals" },
    { to: "/users", key: "plusers.title", icon: "users" },
    { to: "/audit", key: "feat.audit_log", icon: "audit" },
    { to: "/settings", key: "nav.settings", icon: "settings" },
  ],
  tenant_admin: [
    { to: "/", key: "nav.overview", icon: "overview" },
    { to: "/clients", key: "nav.clients", icon: "clients" },
    { to: "/products", key: "nav.products", icon: "products" },
    { to: "/installments", key: "nav.installments", icon: "installments" },
    { to: "/payments", key: "nav.payments", icon: "payments" },
    { to: "/broadcasts", key: "nav.broadcasts", icon: "broadcasts" },
    { to: "/settings", key: "nav.settings", icon: "settings" },
  ],
  client: [
    { to: "/", key: "nav.account", icon: "overview" },
    { to: "/profile", key: "nav.profile", icon: "account" },
  ],
};

// Mobile bottom-nav — top 5 items by frequency. Overflow lives under Profile.
const MOBILE_TABS: Record<PrincipalType, Tab[]> = {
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

// Staff (tenant operator) — strict subset per the design: only the 4 core
// routes plus Profile. No Products / Broadcasts / Settings.
const STAFF_SIDEBAR_TABS: Tab[] = [
  { to: "/", key: "nav.overview", icon: "overview" },
  { to: "/clients", key: "nav.clients", icon: "clients" },
  { to: "/installments", key: "nav.installments", icon: "installments" },
  { to: "/payments", key: "nav.payments", icon: "payments" },
  { to: "/profile", key: "nav.profile", icon: "account" },
];

export default function Layout() {
  const t = useT();
  const { lang, setLang } = useI18n();
  const { principal, memberships, activeTenantId, setActiveTenant } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const impersonating = principal?.type === "platform" && !!activeTenantId;
  const surface: PrincipalType = impersonating ? "tenant_admin" : principal?.type ?? "client";
  // Tenant sub-role: "operator" / "admin" mapped to the design's Staff role.
  // Owner sees the full nav; staff sees the reduced one.
  const isStaff = surface === "tenant_admin" && !impersonating &&
    principal?.role && principal.role !== "owner";
  const sidebarTabs = isStaff ? STAFF_SIDEBAR_TABS : SIDEBAR_TABS[surface];
  const mobileTabs = isStaff ? STAFF_SIDEBAR_TABS : MOBILE_TABS[surface];
  const title = impersonating ? t("app.tenantpanel")
    : isStaff ? t("app.staff")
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
        <div className="mb-3 flex items-center gap-2 px-2 py-1">
          <Lockup size={18} />
        </div>
        {/* Org / role chip — matches the v4 design's sidebar header card.
            Bigger ink/coral square avatar + business name + role line. */}
        <div className="mx-1 mb-2 flex items-center gap-2.5 rounded-xl bg-surface-subtle p-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white"
            style={{ background: principal?.type === "platform" ? "var(--ink-900)" : "var(--primary)" }}
          >
            {(principal?.name || "?")
              .split(/\s+/)
              .map((w) => w[0])
              .filter(Boolean)
              .slice(0, 2)
              .join("")
              .toUpperCase() || "?"}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-semibold tracking-tight">
              {principal?.name || principal?.type}
            </div>
            <div className="truncate text-[10.5px] text-ink-500">{title}</div>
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
        <nav className="mt-4 flex flex-1 flex-col gap-1 overflow-y-auto">
          {sidebarTabs.map((tb) => navLink(tb, "side"))}
        </nav>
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

        {/* Desktop topbar — search + bell + language only.
            The page-level kicker + title live in the PageHeader of each
            routed page, so the topbar stays clean (no duplicate name). */}
        <header className="hidden items-center justify-end gap-4 border-b border-black/[0.05] bg-white px-8 py-4 md:flex">
          <div className="flex items-center gap-2.5">
            <div className="flex w-60 items-center gap-2 rounded-xl border border-black/[0.04] bg-surface-subtle px-3 py-2 text-[12.5px] text-ink-500">
              <span aria-hidden>⌕</span>
              <span className="flex-1 truncate">{t("common.search")}…</span>
              <span className="rounded border border-black/10 px-1.5 font-mono text-[10px]">
                ⌘K
              </span>
            </div>
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-black/[0.04] bg-surface-subtle hover:bg-white"
              aria-label="Notifications"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 10a6 6 0 0112 0c0 4 2 5 2 6H4c0-1 2-2 2-6z" />
                <path d="M10 19a2 2 0 004 0" />
              </svg>
              <span
                className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full"
                style={{ background: "var(--primary)" }}
              />
            </button>
            <Dropdown<Lang>
              value={lang}
              onChange={setLang}
              options={LANGS.map((l) => ({ value: l.code, label: l.label }))}
              size="sm"
              align="end"
              ariaLabel="language"
              buttonClassName="!w-auto !px-2.5"
            />
            {notifOpen && (
              <div
                className="absolute right-8 top-[68px] z-40 w-72 rounded-2xl border border-black/[0.06] bg-white p-4 shadow-soft"
              >
                <div className="text-[13px] font-semibold tracking-tight">
                  {t("common.notifications")}
                </div>
                <div className="mt-2 text-[12px] text-ink-500">
                  {t("common.no_notifications")}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6">
          <ScopedRouteBoundary>
            <Outlet />
          </ScopedRouteBoundary>
        </main>
      </div>

      {/* Mobile bottom nav — top 5 only (physical viewport limit). */}
      {mobileTabs.length > 1 && (
        <nav
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex border-t border-black/[0.06] md:hidden"
          style={{ background: "color-mix(in oklch, white 92%, transparent)", backdropFilter: "blur(12px)" }}
        >
          {mobileTabs.map((tb) => navLink(tb, "bottom"))}
        </nav>
      )}
    </div>
  );
}
