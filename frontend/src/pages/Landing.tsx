/**
 * muddato.uz — public landing page + Telegram Login Widget.
 *
 * Implements the v3 Muddato Redesign (warm coral on cream + deep ink).
 * Sticky brand header with logo→top, language toggle (UZ/RU), and a
 * Dashboard/Login CTA. Pricing pulls live plans from /public/plans.
 *
 * The Telegram Login Widget mounts in the hero — its global
 * `onTelegramAuth` callback POSTs to `/auth/telegram-web` for HMAC
 * verification. After success the app re-routes to the relevant panel.
 *
 * Security:
 *  - Widget loads from telegram.org (whitelisted by CSP `script-src`).
 *  - Server verifies hash + auth_date freshness (5-min window).
 *  - We never trust client-side fields — server is authoritative.
 */
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authTelegramWeb, ApiError, publicPlans, type PublicPlan } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { Mark } from "../components/Logo";
import SiteShell, { BOT_USERNAME } from "../components/SiteShell";

declare global {
  interface Window {
    onTelegramAuth?: (user: any) => void;
  }
}

// Number formatter — group thousands with a thin space so 240000 → "240 000".
function fmtPrice(n: number | string): string {
  const num = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(num)) return "—";
  return Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export default function Landing() {
  const t = useT();
  const setAuth = useAuth((s) => s.setAuth);
  const widgetMountRef = useRef<HTMLDivElement>(null);
  const [authing, setAuthing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: plans = [] } = useQuery({
    queryKey: ["public-plans"],
    queryFn: publicPlans,
    staleTime: 5 * 60_000,
  });

  // Demo length comes from the actual Demo plan in the DB — not a hardcode.
  // Falls back to 14 only while the API is still loading so the badge isn't blank.
  const demoPlan = plans.find((p) => p.demo_available) ?? plans.find((p) => p.slug === "demo");
  const demoDays = demoPlan?.demo_days ?? 14;

  useEffect(() => {
    window.onTelegramAuth = async (user: any) => {
      setAuthing(true);
      setError(null);
      try {
        const res = await authTelegramWeb({
          id: Number(user.id),
          first_name: user.first_name,
          last_name: user.last_name,
          username: user.username,
          photo_url: user.photo_url,
          auth_date: Number(user.auth_date),
          hash: String(user.hash),
        });
        setAuth(res);
      } catch (e: any) {
        if (e instanceof ApiError && e.status === 403) {
          setError(t("auth.no_account"));
        } else {
          setError(e?.message || "Auth failed");
        }
        setAuthing(false);
      }
    };

    const node = widgetMountRef.current;
    if (!node) return;
    node.innerHTML = "";
    const s = document.createElement("script");
    s.src = "https://telegram.org/js/telegram-widget.js?22";
    s.async = true;
    s.setAttribute("data-telegram-login", BOT_USERNAME);
    s.setAttribute("data-size", "large");
    s.setAttribute("data-radius", "12");
    s.setAttribute("data-onauth", "onTelegramAuth(user)");
    s.setAttribute("data-request-access", "write");
    node.appendChild(s);

    return () => {
      window.onTelegramAuth = undefined;
    };
  }, [setAuth, t]);

  return (
    <SiteShell>
      {/* ============== HERO ============== */}
      <section className="relative overflow-hidden px-5 pb-12 pt-8 md:px-14 md:pb-20 md:pt-16">
        <div className="pointer-events-none absolute -right-40 -top-24 opacity-[0.04]">
          <Mark size={560} color="var(--primary)" track="var(--ink-300)" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-black/5 bg-surface-subtle px-3 py-1.5 text-[11.5px] font-semibold text-ink-700">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--success)" }} />
              {t("land.hero.badge", { days: demoDays })}
            </div>
            <h1 className="h-display text-[40px] md:text-[60px] lg:text-[74px]">
              {t("land.hero.title_a")}{" "}
              <span style={{ color: "var(--primary)" }}>{t("land.hero.title_b")}</span>{" "}
              {t("land.hero.title_c")}
            </h1>
            <p className="mt-5 max-w-[520px] text-base leading-relaxed text-ink-700 md:text-[18px]">
              {t("land.hero.subtitle", { days: demoDays })}
            </p>

            <div className="mt-7 flex flex-col items-start gap-3">
              {authing ? (
                <div className="rounded-xl bg-surface-subtle px-4 py-3 text-sm">
                  {t("auth.signing_in")}
                </div>
              ) : (
                <div ref={widgetMountRef} aria-label={t("land.hero.cta_signin")} />
              )}
              {error && (
                <div className="max-w-md rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700 ring-1 ring-red-200">
                  {error}
                </div>
              )}
              <a
                href={`https://t.me/${BOT_USERNAME}`}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium hover:underline"
                style={{ color: "var(--primary)" }}
              >
                {t("land.hero.cta_signup")} →
              </a>
            </div>

            <div className="mt-7 flex items-center gap-4 text-[11.5px] text-ink-500">
              <div className="flex">
                {["S", "N", "B", "A"].map((c, i) => (
                  <div
                    key={c}
                    className="flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-bold text-white"
                    style={{
                      borderColor: "var(--bg)",
                      marginLeft: i ? -8 : 0,
                      background: [
                        "var(--primary)",
                        "var(--ink-900)",
                        "var(--ink-700)",
                        "var(--success)",
                      ][i],
                    }}
                  >
                    {c}
                  </div>
                ))}
              </div>
              <span>{t("land.hero.social")}</span>
            </div>
          </div>

          {/* Hero product preview */}
          <div className="relative hidden h-[500px] lg:block">
            <div className="absolute -right-6 top-6 w-[440px] rotate-[-3deg] rounded-2xl bg-white shadow-deep ring-1 ring-black/[0.06]">
              <div className="flex h-8 items-center gap-1.5 border-b border-black/5 px-3.5">
                <div className="h-2.5 w-2.5 rounded-full" style={{ background: "#ff5f57" }} />
                <div className="h-2.5 w-2.5 rounded-full" style={{ background: "#febc2e" }} />
                <div className="h-2.5 w-2.5 rounded-full" style={{ background: "#28c840" }} />
                <div className="ml-3 rounded-md border border-black/5 bg-white px-3 py-0.5 font-mono text-[10.5px] text-ink-500">
                  muddato.uz/overview
                </div>
              </div>
              <div className="p-5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                  {t("land.preview.title")}
                </div>
                <div className="mt-3 rounded-xl p-5 text-white" style={{ background: "var(--ink-900)" }}>
                  <div className="text-[11px] uppercase tracking-wider opacity-60">
                    {t("land.preview.outstanding")}
                  </div>
                  <div className="mt-2 font-mono text-3xl font-medium tracking-tight">
                    248 600 000
                    <span className="ml-1.5 text-sm opacity-50">UZS</span>
                  </div>
                  <div
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold"
                    style={{ color: "var(--primary-light)" }}
                  >
                    {t("land.preview.trend")}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { l: t("land.preview.active"), v: "184" },
                    { l: t("land.preview.overdue"), v: "12" },
                    { l: t("land.preview.closed"), v: "67" },
                  ].map((s) => (
                    <div key={s.l} className="rounded-lg bg-surface-subtle p-3">
                      <div className="text-[10px] uppercase tracking-wider text-ink-500">{s.l}</div>
                      <div className="mt-1 font-mono text-lg font-medium">{s.v}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="absolute -bottom-2 left-2 w-[240px] rotate-[4deg] rounded-3xl bg-white shadow-deep ring-1 ring-black/[0.06]">
              <div className="p-4">
                <div className="text-[11px] uppercase tracking-wider text-ink-500">
                  {t("land.preview.next_payment")}
                </div>
                <div className="mt-2 rounded-2xl p-4 text-white" style={{ background: "var(--primary)" }}>
                  <div className="text-[11px] uppercase tracking-wider opacity-80">iPhone 15 · 6/12</div>
                  <div className="mt-1.5 font-mono text-2xl font-medium tracking-tight">
                    1 240 000
                    <span className="ml-1 text-xs opacity-70">UZS</span>
                  </div>
                  <div className="mt-1 text-[11px] opacity-80">15-iyul · 8 {t("land.preview.days_left")}</div>
                </div>
                <button
                  className="mt-3 w-full rounded-xl py-2.5 text-[12.5px] font-semibold"
                  style={{ background: "var(--ink-900)", color: "white" }}
                >
                  {t("land.preview.pay_now")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============== LOGO STRIP ============== */}
      <section className="border-y border-black/[0.05] px-5 py-6 md:px-14">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 md:flex-row">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">
            {t("land.trust")}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 opacity-60">
            {["BISMILLAH", "OLMA", "TEXNO BOZOR", "TOSHKENT MOBILE", "ANDIJON TELECOM"].map((b) => (
              <div key={b} className="text-[14px] font-bold tracking-tight text-ink-700">
                {b}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============== HOW IT WORKS ============== */}
      <section id="product" className="scroll-mt-24 px-5 py-16 md:px-14 md:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <div className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: "var(--primary)" }}>
              {t("land.howto.kicker")}
            </div>
            <h2 className="mt-2 text-3xl font-semibold tracking-tighter md:text-[44px]">
              {t("land.howto.title")}
            </h2>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="rounded-2xl border border-black/5 bg-white p-7 shadow-card">
                <div
                  className="font-mono text-[13px] font-semibold tracking-wider"
                  style={{ color: "var(--primary)" }}
                >
                  0{n}
                </div>
                <div className="mt-4 text-[21px] font-semibold leading-tight tracking-tight">
                  {t(`land.howto.s${n}t`)}
                </div>
                <div className="mt-3 text-[13.5px] leading-relaxed text-ink-500">
                  {t(`land.howto.s${n}d`, { days: demoDays })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============== FEATURES ============== */}
      <section className="px-5 py-16 md:px-14 md:py-24" style={{ background: "var(--bg-soft)" }}>
        <div className="mx-auto grid max-w-6xl items-start gap-12 lg:grid-cols-[1fr_1.4fr]">
          <div className="lg:sticky lg:top-24">
            <div className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: "var(--primary)" }}>
              {t("land.feat.kicker")}
            </div>
            <h2 className="mt-2 text-3xl font-semibold leading-tight tracking-tighter md:text-[42px]">
              {t("land.feat.title")}
            </h2>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-ink-500">
              {t("land.feat.subtitle")}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { e: "📅", k: "f1" },
              { e: "💳", k: "f2" },
              { e: "⏰", k: "f3" },
              { e: "📦", k: "f4" },
              { e: "🏢", k: "f5" },
              { e: "📊", k: "f6" },
            ].map((f) => (
              <div key={f.k} className="rounded-2xl border border-black/[0.04] bg-white p-6">
                <div
                  className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl text-lg"
                  style={{ background: "var(--bg-soft)" }}
                >
                  {f.e}
                </div>
                <div className="text-[15px] font-semibold tracking-tight">{t(`land.feat.${f.k}t`)}</div>
                <div className="mt-1.5 text-[12.5px] leading-relaxed text-ink-500">
                  {t(`land.feat.${f.k}d`)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============== STATS BANNER ============== */}
      <section className="px-5 py-12 md:px-14 md:py-16" style={{ background: "var(--ink-900)", color: "white" }}>
        <div className="mx-auto grid max-w-6xl gap-8 sm:grid-cols-2 md:grid-cols-4">
          {[
            { v: "42", k: "biz" },
            { v: "2 416", k: "clients" },
            { v: "3.2B", k: "turnover" },
            { v: "99.7%", k: "uptime" },
          ].map((s) => (
            <div key={s.k}>
              <div
                className="font-mono text-4xl font-medium tracking-tighter md:text-[56px]"
                style={{ color: "var(--primary)" }}
              >
                {s.v}
              </div>
              <div className="mt-1.5 text-[13.5px] opacity-60">{t(`land.stats.${s.k}`)}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ============== PRICING (real plans) ============== */}
      <section id="pricing" className="scroll-mt-24 px-5 py-16 md:px-14 md:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <div className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: "var(--primary)" }}>
              {t("land.pricing.kicker")}
            </div>
            <h2 className="mt-2 text-3xl font-semibold tracking-tighter md:text-[44px]">
              {t("land.pricing.title")}
            </h2>
            <p className="mt-2 text-[15px] text-ink-500">{t("land.pricing.subtitle", { days: demoDays })}</p>
          </div>
          <div className="mx-auto mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.length === 0 ? (
              // Loading skeleton — 4 placeholders so the section never collapses.
              Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[420px] animate-pulse rounded-3xl border border-black/[0.05] bg-white"
                />
              ))
            ) : (
              plans.map((p, i) => <PlanCard key={p.id} plan={p} idx={i} totalPlans={plans.length} />)
            )}
          </div>
        </div>
      </section>

      {/* ============== TESTIMONIALS ============== */}
      <section
        id="customers"
        className="scroll-mt-24 px-5 py-16 md:px-14 md:py-20"
        style={{ background: "var(--bg-soft)" }}
      >
        <div className="mx-auto max-w-5xl">
          <div className="mb-10 text-center">
            <h2 className="text-3xl font-semibold tracking-tighter md:text-[40px]">
              {t("land.testi.title")}
            </h2>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {[1, 2].map((i) => (
              <div key={i} className="rounded-3xl border border-black/[0.04] bg-white p-8">
                <div
                  className="leading-none"
                  style={{ fontSize: 32, color: "var(--primary)", fontFamily: "Georgia, serif" }}
                >
                  "
                </div>
                <div className="mt-2.5 text-[17px] font-medium leading-snug tracking-tight">
                  {t(`land.testi.q${i}`)}
                </div>
                <div className="mt-5 flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-full text-[13px] font-bold text-white"
                    style={{ background: "var(--ink-900)" }}
                  >
                    {t(`land.testi.who${i}`).charAt(0)}
                  </div>
                  <div>
                    <div className="text-[13px] font-semibold">{t(`land.testi.who${i}`)}</div>
                    <div className="text-[11.5px] text-ink-500">{t(`land.testi.role${i}`)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============== FAQ ============== */}
      <section id="faq" className="scroll-mt-24 px-5 py-16 md:px-14 md:py-24">
        <div className="mx-auto grid max-w-6xl gap-12 md:grid-cols-[1fr_1.6fr]">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: "var(--primary)" }}>
              {t("land.faq.kicker")}
            </div>
            <h2 className="mt-2 text-2xl font-semibold leading-tight tracking-tighter md:text-[36px]">
              {t("land.faq.title")}
            </h2>
            <p className="mt-4 text-[14px] text-ink-500">{t("land.faq.subtitle")}</p>
          </div>
          <div>
            {[1, 2, 3, 4, 5].map((i) => (
              <details
                key={i}
                className="group border-b border-black/[0.06] py-5 last:border-b-0"
              >
                <summary className="flex cursor-pointer items-start justify-between gap-6 list-none">
                  <div className="text-[16px] font-semibold tracking-tight">
                    {t(`land.faq.q${i}`)}
                  </div>
                  <span className="text-[22px] leading-none text-ink-500 transition group-open:rotate-45">+</span>
                </summary>
                <div className="mt-2.5 text-[13.5px] leading-relaxed text-ink-500">
                  {t(`land.faq.a${i}`, { days: demoDays })}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ============== FINAL CTA ============== */}
      <section
        className="relative overflow-hidden px-5 py-16 text-center md:px-14 md:py-20"
        style={{ background: "var(--ink-900)", color: "white" }}
      >
        <div className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 opacity-[0.06]">
          <Mark size={520} color="var(--primary)" track="rgba(255,255,255,0.15)" />
        </div>
        <div className="relative mx-auto max-w-3xl">
          <h2 className="text-3xl font-semibold leading-tight tracking-tighter md:text-[56px]">
            {t("land.cta.title_a")}{" "}
            <span style={{ color: "var(--primary)" }}>{t("land.cta.title_b")}</span>
            {t("land.cta.title_c")}
          </h2>
          <p className="mt-4 text-[15px] opacity-70 md:text-base">{t("land.cta.sub", { days: demoDays })}</p>
          <a
            href={`https://t.me/${BOT_USERNAME}`}
            target="_blank"
            rel="noreferrer"
            className="mt-7 inline-flex items-center gap-2.5 rounded-2xl px-8 py-4 text-[15px] font-semibold text-white"
            style={{ background: "var(--primary)" }}
          >
            {t("land.cta.button")} <span aria-hidden>→</span>
          </a>
        </div>
      </section>
    </SiteShell>
  );
}

/* ---------- Plan card (derives features from DB columns) ---------- */
function PlanCard({ plan, idx, totalPlans }: { plan: PublicPlan; idx: number; totalPlans: number }) {
  const t = useT();
  // Pick a "popular" plan — second-tier when there are 3+, otherwise the last paid one.
  const isPopular =
    (totalPlans >= 3 && idx === 1) || (totalPlans === 2 && idx === 1) || false;
  const dark = isPopular;
  const price = Number(plan.price);
  const isFree = price === 0;

  const featLine = (s: string) => (
    <div
      className="flex items-start gap-2.5 text-[13px]"
      style={{ color: dark ? "rgba(255,255,255,0.85)" : "var(--ink-700)" }}
    >
      <span
        className="mt-[3px] font-bold"
        style={{ color: dark ? "var(--primary-light)" : "var(--success)" }}
      >
        ✓
      </span>
      <span>{s}</span>
    </div>
  );

  const features: string[] = [];
  if (plan.client_limit === null) features.push(t("land.pricing.feature_clients_unl"));
  else features.push(t("land.pricing.feature_clients", { n: plan.client_limit }));

  if (plan.active_installment_limit === null) features.push(t("land.pricing.feature_installments_unl"));
  else features.push(t("land.pricing.feature_installments", { n: plan.active_installment_limit }));

  if (plan.product_limit === null) features.push(t("land.pricing.feature_products_unl"));
  else features.push(t("land.pricing.feature_products", { n: plan.product_limit }));

  if (plan.admin_limit === null) features.push(t("land.pricing.feature_admins_unl"));
  else features.push(t("land.pricing.feature_admins", { n: plan.admin_limit }));

  if (plan.broadcast_enabled) features.push(t("land.pricing.feature_broadcast"));
  features.push(
    plan.analytics_level === "BASIC"
      ? t("land.pricing.feature_analytics_basic")
      : t("land.pricing.feature_analytics_full"),
  );
  features.push(
    plan.platform_ads_enabled
      ? t("land.pricing.feature_ads")
      : t("land.pricing.feature_no_ads"),
  );

  return (
    <div
      className="relative rounded-3xl border border-black/[0.05] p-7"
      style={{
        background: dark ? "var(--ink-900)" : "white",
        color: dark ? "white" : "var(--ink-900)",
      }}
    >
      {isPopular && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="m-chip" style={{ background: "var(--primary)", color: "white" }}>
            {t("land.pricing.popular")}
          </span>
        </div>
      )}
      <div
        className="text-[11px] font-bold uppercase tracking-[0.06em]"
        style={{ color: dark ? "rgba(255,255,255,0.55)" : "var(--ink-500)" }}
      >
        {plan.name}
      </div>
      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="font-mono text-[38px] font-medium tracking-tighter">
          {isFree ? "0" : fmtPrice(plan.price)}
        </span>
        <span
          className="text-[12.5px]"
          style={{ color: dark ? "rgba(255,255,255,0.55)" : "var(--ink-500)" }}
        >
          {plan.billing_period_days >= 360 ? t("land.pricing.year") : t("land.pricing.month")}
        </span>
      </div>
      {plan.description && (
        <div
          className="mt-1.5 text-[13px]"
          style={{ color: dark ? "rgba(255,255,255,0.7)" : "var(--ink-500)" }}
        >
          {plan.description}
        </div>
      )}
      <a
        href={`https://t.me/${BOT_USERNAME}`}
        target="_blank"
        rel="noreferrer"
        className="mt-5 block w-full rounded-xl py-3 text-center text-[13.5px] font-semibold"
        style={{
          background: dark ? "var(--primary)" : "var(--bg-soft)",
          color: dark ? "white" : "var(--ink-900)",
        }}
      >
        {price === 0 ? t("land.pricing.start_demo") : t("land.pricing.start_demo")}
      </a>
      <div
        className="mt-7 flex flex-col gap-2 border-t pt-5"
        style={{
          borderColor: dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.05)",
        }}
      >
        {features.map(featLine)}
      </div>
    </div>
  );
}
