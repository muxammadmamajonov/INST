/**
 * Public marketing-site shell — sticky header (logo + nav + lang switcher +
 * Dashboard/Login CTA) and brand footer. Used by Landing and every static
 * marketing page (Product, Company, Legal, Contact).
 *
 * The header pins on scroll; clicking the logo scrolls back to top if we're
 * already on "/", otherwise navigates home.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n, useT, LANGS, type Lang } from "../lib/i18n";
import { Lockup } from "./Logo";

const BOT_USERNAME = "MuddatoBot";

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function HeaderInner() {
  const t = useT();
  const { lang, setLang } = useI18n();
  const { accessToken, principal } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close mobile menu on route change.
  useEffect(() => {
    setOpen(false);
  }, [loc.pathname, loc.hash]);

  const isAuthed = !!(accessToken && principal);

  const navItems = [
    { key: "land.nav.product", to: "/product", anchor: "/#product" },
    { key: "land.nav.pricing", to: "/#pricing", anchor: "/#pricing" },
    { key: "land.nav.customers", to: "/#customers", anchor: "/#customers" },
    { key: "land.nav.faq", to: "/#faq", anchor: "/#faq" },
    { key: "land.nav.contact", to: "/contact", anchor: "/contact" },
  ];

  // If we're already on the landing route, in-page anchors should smooth-scroll
  // instead of forcing a re-mount.
  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, to: string) => {
    if (to.startsWith("/#") && loc.pathname === "/") {
      e.preventDefault();
      const id = to.slice(2);
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        history.replaceState(null, "", to);
      }
    }
  };

  const handleLogoClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (loc.pathname === "/") {
      e.preventDefault();
      scrollToTop();
    }
  };

  return (
    <header
      className="sticky top-0 z-40 transition-all"
      style={{
        background: scrolled
          ? "color-mix(in oklch, var(--bg) 88%, transparent)"
          : "transparent",
        borderBottom: scrolled ? "1px solid rgba(0,0,0,0.05)" : "1px solid transparent",
        backdropFilter: scrolled ? "blur(14px)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(14px)" : "none",
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 md:px-8 md:py-4">
        <Link to="/" onClick={handleLogoClick} aria-label="muddato — home">
          <Lockup size={20} />
        </Link>

        <nav className="hidden items-center gap-7 lg:flex">
          {navItems.map((n) => (
            <NavLink
              key={n.key}
              to={n.to}
              onClick={(e) => handleNavClick(e, n.to)}
              className="text-[13.5px] font-medium text-ink-700 transition hover:text-ink-900"
            >
              {t(n.key)}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as Lang)}
            className="rounded-lg bg-surface-subtle px-2 py-1.5 text-xs font-semibold ring-1 ring-black/[0.06]"
            aria-label="language"
          >
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          {isAuthed ? (
            <button
              onClick={() => navigate("/app")}
              className="inline-flex items-center gap-2 rounded-xl bg-ink-900 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-ink-700"
            >
              {t("land.nav.open_dash")}
            </button>
          ) : (
            <button
              onClick={() => navigate("/login")}
              className="inline-flex items-center gap-2 rounded-xl bg-ink-900 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-ink-700"
            >
              {t("land.nav.signin")} <span aria-hidden>→</span>
            </button>
          )}

          {/* Mobile burger */}
          <button
            className="ml-1 flex h-10 w-10 items-center justify-center rounded-lg ring-1 ring-black/[0.06] lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="menu"
            aria-expanded={open}
          >
            <span className="text-lg">{open ? "✕" : "☰"}</span>
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <div className="border-t border-black/5 bg-white lg:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col px-5 py-2">
            {navItems.map((n) => (
              <NavLink
                key={n.key}
                to={n.to}
                onClick={(e) => handleNavClick(e, n.to)}
                className="border-b border-black/[0.04] py-3 text-[14px] font-medium text-ink-700 last:border-b-0"
              >
                {t(n.key)}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}

function SiteFooter() {
  const t = useT();
  return (
    <footer
      className="px-5 py-12 md:px-14 md:py-14"
      style={{ background: "var(--ink-900)", color: "rgba(255,255,255,0.7)" }}
    >
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Link to="/" onClick={(e) => { if (window.location.pathname === "/") { e.preventDefault(); scrollToTop(); } }}>
            <Lockup
              size={20}
              color="#fff"
              markColor="var(--primary)"
              track="rgba(255,255,255,0.16)"
            />
          </Link>
          <div className="mt-4 max-w-xs text-[13px] leading-relaxed text-white/55">
            {t("land.foot.tagline")}
          </div>
          <div className="mt-4 font-mono text-[11px] text-white/40">
            @MuddatoBot · muddato.uz
          </div>
        </div>
        <FooterCol
          title={t("land.foot.col_product")}
          links={[
            { label: t("land.foot.p_features"), to: "/product" },
            { label: t("land.foot.p_pricing"), to: "/#pricing" },
            { label: t("land.foot.p_news"), to: "/company" },
            { label: t("land.foot.p_roadmap"), to: "/product" },
          ]}
        />
        <FooterCol
          title={t("land.foot.col_company")}
          links={[
            { label: t("land.foot.c_about"), to: "/company" },
            { label: t("land.foot.c_contact"), to: "/contact" },
            { label: t("land.foot.c_partners"), to: "/company" },
            { label: t("land.foot.c_careers"), to: "/company" },
          ]}
        />
        <FooterCol
          title={t("land.foot.col_legal")}
          links={[
            { label: t("land.foot.l_terms"), to: "/legal#terms" },
            { label: t("land.foot.l_privacy"), to: "/legal#privacy" },
            { label: t("land.foot.l_refund"), to: "/legal#refund" },
            { label: t("land.foot.l_cookie"), to: "/legal#cookie" },
          ]}
        />
      </div>
      <div className="mx-auto mt-10 flex max-w-6xl flex-col items-start justify-between gap-2 border-t border-white/[0.08] pt-6 font-mono text-[11px] text-white/40 md:flex-row">
        <span>© 2026 Muddato MChJ</span>
        <span>muddato.uz · v0.4.2</span>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { label: string; to: string }[] }) {
  return (
    <div>
      <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-white/40">
        {title}
      </div>
      <div className="flex flex-col gap-2">
        {links.map((l) => (
          <Link
            key={l.label + l.to}
            to={l.to}
            className="text-[13px] text-white hover:text-[var(--primary-light)]"
          >
            {l.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function SiteShell({
  children,
  hideHeader = false,
}: {
  children: ReactNode;
  hideHeader?: boolean;
}) {
  return (
    <div style={{ background: "var(--bg)", color: "var(--ink-900)" }} className="min-h-screen">
      {!hideHeader && <HeaderInner />}
      <main>{children}</main>
      <SiteFooter />
    </div>
  );
}

export { BOT_USERNAME };
