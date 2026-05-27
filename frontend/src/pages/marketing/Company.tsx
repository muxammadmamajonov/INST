import { useT } from "../../lib/i18n";
import { Mark } from "../../components/Logo";
import SiteShell, { BOT_USERNAME } from "../../components/SiteShell";

export default function Company() {
  const t = useT();
  return (
    <SiteShell>
      <section className="relative overflow-hidden px-5 pb-14 pt-16 md:px-14 md:pb-20 md:pt-24">
        <div className="pointer-events-none absolute -left-24 -top-24 opacity-[0.05]">
          <Mark size={420} color="var(--primary)" track="var(--ink-300)" />
        </div>
        <div className="relative mx-auto max-w-5xl">
          <div
            className="text-[11px] font-bold uppercase tracking-[0.1em]"
            style={{ color: "var(--primary)" }}
          >
            {t("land.foot.col_company")}
          </div>
          <h1 className="mt-2 text-4xl font-semibold leading-tight tracking-tighter md:text-6xl">
            {t("page.company.title")}
          </h1>
        </div>
      </section>

      <section className="px-5 pb-12 md:px-14">
        <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-2">
          {[
            { t: t("page.company.about.title"), b: t("page.company.about.body") },
            { t: t("page.company.mission.title"), b: t("page.company.mission.body") },
          ].map((c, i) => (
            <article
              key={i}
              className="rounded-3xl border border-black/[0.05] bg-white p-8 shadow-card"
            >
              <h2 className="text-[22px] font-semibold tracking-tight">{c.t}</h2>
              <p className="mt-3 text-[14.5px] leading-relaxed text-ink-700">{c.b}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="px-5 pb-20 md:px-14 md:pb-28">
        <div
          className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl p-10 text-center text-white md:p-14"
          style={{ background: "var(--ink-900)" }}
        >
          <div className="pointer-events-none absolute -bottom-24 -right-24 opacity-[0.08]">
            <Mark size={360} color="var(--primary)" track="rgba(255,255,255,0.16)" />
          </div>
          <div className="relative">
            <h2 className="text-2xl font-semibold tracking-tighter md:text-3xl">
              {t("page.company.contact_cta.title")}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-[14.5px] opacity-75">
              {t("page.company.contact_cta.body")}
            </p>
            <a
              href={`https://t.me/${BOT_USERNAME}`}
              target="_blank"
              rel="noreferrer"
              className="mt-6 inline-flex items-center gap-2 rounded-xl px-6 py-3 text-[14px] font-semibold text-white"
              style={{ background: "var(--primary)" }}
            >
              {t("page.contact.support.cta")} →
            </a>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
