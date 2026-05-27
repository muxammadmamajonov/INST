import { useT } from "../../lib/i18n";
import { Mark } from "../../components/Logo";
import SiteShell from "../../components/SiteShell";

export default function Product() {
  const t = useT();
  const sections = [1, 2, 3, 4, 5, 6].map((i) => ({
    title: t(`page.product.s${i}.title`),
    body: t(`page.product.s${i}.body`),
  }));

  return (
    <SiteShell>
      <section className="relative overflow-hidden px-5 pb-14 pt-16 md:px-14 md:pb-20 md:pt-24">
        <div className="pointer-events-none absolute -right-32 -top-24 opacity-[0.05]">
          <Mark size={420} color="var(--primary)" track="var(--ink-300)" />
        </div>
        <div className="relative mx-auto max-w-5xl">
          <div
            className="text-[11px] font-bold uppercase tracking-[0.1em]"
            style={{ color: "var(--primary)" }}
          >
            {t("land.nav.product")}
          </div>
          <h1 className="mt-2 text-4xl font-semibold leading-tight tracking-tighter md:text-6xl">
            {t("page.product.title")}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-700 md:text-lg">
            {t("page.product.subtitle")}
          </p>
        </div>
      </section>

      <section className="px-5 pb-20 md:px-14 md:pb-28">
        <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-2">
          {sections.map((s, i) => (
            <article
              key={i}
              className="rounded-3xl border border-black/[0.05] bg-white p-7 shadow-card"
            >
              <div
                className="font-mono text-[12px] font-semibold tracking-wider"
                style={{ color: "var(--primary)" }}
              >
                0{i + 1}
              </div>
              <h2 className="mt-3 text-[21px] font-semibold leading-tight tracking-tight">
                {s.title}
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-500">{s.body}</p>
            </article>
          ))}
        </div>
      </section>
    </SiteShell>
  );
}
