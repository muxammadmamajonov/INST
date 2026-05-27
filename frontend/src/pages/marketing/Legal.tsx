import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { publicPlans } from "../../lib/api";
import { useT } from "../../lib/i18n";
import SiteShell from "../../components/SiteShell";

const SECTIONS = ["terms", "privacy", "refund", "cookie"] as const;

export default function Legal() {
  const t = useT();
  const loc = useLocation();
  const { data: plans = [] } = useQuery({
    queryKey: ["public-plans"],
    queryFn: publicPlans,
    staleTime: 5 * 60_000,
  });
  const demoPlan = plans.find((p) => p.demo_available) ?? plans.find((p) => p.slug === "demo");
  const demoDays = demoPlan?.demo_days ?? 14;

  // Scroll to the requested section when navigating with /legal#privacy etc.
  useEffect(() => {
    if (loc.hash) {
      const id = loc.hash.slice(1);
      // Defer one frame so the section is rendered before we scroll.
      requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }, [loc.hash]);

  return (
    <SiteShell>
      <section className="px-5 pb-10 pt-14 md:px-14 md:pb-14 md:pt-20">
        <div className="mx-auto max-w-3xl">
          <div
            className="text-[11px] font-bold uppercase tracking-[0.1em]"
            style={{ color: "var(--primary)" }}
          >
            {t("land.foot.col_legal")}
          </div>
          <h1 className="mt-2 text-4xl font-semibold leading-tight tracking-tighter md:text-5xl">
            {t("page.legal.title")}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-ink-700">
            {t("page.legal.subtitle")}
          </p>

          {/* Table of contents */}
          <nav className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SECTIONS.map((s) => (
              <a
                key={s}
                href={`#${s}`}
                className="rounded-xl bg-surface-subtle px-3 py-2 text-center text-[12.5px] font-semibold text-ink-700 hover:bg-white hover:shadow-card"
              >
                {t(`page.legal.${s}.title`)}
              </a>
            ))}
          </nav>
        </div>
      </section>

      <section className="px-5 pb-20 md:px-14 md:pb-28">
        <div className="mx-auto flex max-w-3xl flex-col gap-5">
          {SECTIONS.map((s) => (
            <article
              key={s}
              id={s}
              className="scroll-mt-28 rounded-3xl border border-black/[0.05] bg-white p-8 shadow-card"
            >
              <h2 className="text-[22px] font-semibold tracking-tight">
                {t(`page.legal.${s}.title`)}
              </h2>
              <p className="mt-3 whitespace-pre-line text-[14.5px] leading-relaxed text-ink-700">
                {t(`page.legal.${s}.body`, { days: demoDays })}
              </p>
            </article>
          ))}
        </div>
      </section>
    </SiteShell>
  );
}
