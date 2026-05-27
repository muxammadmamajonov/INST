import { useT } from "../../lib/i18n";
import { Mark } from "../../components/Logo";
import SiteShell, { BOT_USERNAME } from "../../components/SiteShell";

export default function Contact() {
  const t = useT();
  return (
    <SiteShell>
      <section className="relative overflow-hidden px-5 pb-12 pt-16 md:px-14 md:pb-20 md:pt-24">
        <div className="pointer-events-none absolute -right-24 -top-24 opacity-[0.05]">
          <Mark size={420} color="var(--primary)" track="var(--ink-300)" />
        </div>
        <div className="relative mx-auto max-w-5xl">
          <div
            className="text-[11px] font-bold uppercase tracking-[0.1em]"
            style={{ color: "var(--primary)" }}
          >
            {t("land.nav.contact")}
          </div>
          <h1 className="mt-2 text-4xl font-semibold leading-tight tracking-tighter md:text-6xl">
            {t("page.contact.title")}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-700 md:text-lg">
            {t("page.contact.subtitle")}
          </p>
        </div>
      </section>

      <section className="px-5 pb-20 md:px-14 md:pb-28">
        <div className="mx-auto grid max-w-5xl gap-5 sm:grid-cols-2">
          <ContactCard
            emoji="💬"
            title={t("page.contact.support.title")}
            body={t("page.contact.support.body")}
            cta={t("page.contact.support.cta")}
            href="https://t.me/MuddatoSupport"
          />
          <ContactCard
            emoji="🤝"
            title={t("page.contact.sales.title")}
            body={t("page.contact.sales.body")}
            cta={t("page.contact.sales.cta")}
            href={`https://t.me/${BOT_USERNAME}`}
          />
          <InfoCard
            emoji="📍"
            title={t("page.contact.office.title")}
            body={t("page.contact.office.body")}
          />
          <InfoCard
            emoji="🕘"
            title={t("page.contact.hours.title")}
            body={t("page.contact.hours.body")}
          />
        </div>
      </section>
    </SiteShell>
  );
}

function ContactCard({
  emoji,
  title,
  body,
  cta,
  href,
}: {
  emoji: string;
  title: string;
  body: string;
  cta: string;
  href: string;
}) {
  return (
    <article className="rounded-3xl border border-black/[0.05] bg-white p-7 shadow-card">
      <div
        className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-2xl"
        style={{ background: "var(--bg-soft)" }}
      >
        {emoji}
      </div>
      <h2 className="text-[19px] font-semibold tracking-tight">{title}</h2>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-500">{body}</p>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13.5px] font-semibold text-white"
        style={{ background: "var(--ink-900)" }}
      >
        {cta} →
      </a>
    </article>
  );
}

function InfoCard({ emoji, title, body }: { emoji: string; title: string; body: string }) {
  return (
    <article
      className="rounded-3xl border border-black/[0.04] p-7"
      style={{ background: "var(--bg-soft)" }}
    >
      <div className="mb-3 text-2xl">{emoji}</div>
      <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
      <p className="mt-1.5 text-[14px] text-ink-700">{body}</p>
    </article>
  );
}
