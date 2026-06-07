import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Container } from '@/components/ui/Container';
import { PublicShell } from '@/components/marketing/PublicLayout';
import { linkifySupport } from '@/lib/linkify';

interface Props {
  uz: { kicker: string; title: string; intro: string; sections: Array<{ heading: string; body: string }> };
  ru: { kicker: string; title: string; intro: string; sections: Array<{ heading: string; body: string }> };
  /** Effective / last-updated date (ISO yyyy-mm-dd). Shown at the foot of the page. */
  updated?: string;
}

// Default effective date for the legal documents. Bump this when the text of
// any policy materially changes.
const DEFAULT_UPDATED = '2026-05-30';

function formatUpdated(iso: string, lng: 'uz' | 'ru'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const months = lng === 'ru'
    ? ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
    : ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
  const day = d.getDate();
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return lng === 'ru' ? `${day} ${month} ${year} г.` : `${year}-yil ${day}-${month}`;
}

export function LegalPage({ uz, ru, updated = DEFAULT_UPDATED }: Props): ReactNode {
  const { locale } = useParams<{ locale?: string }>();
  const lng = (locale ?? 'uz') as 'uz' | 'ru';
  const data = lng === 'ru' ? ru : uz;
  return (
    <PublicShell>
      <section className="border-b border-line py-16">
        <Container>
          <div className="kicker text-accent">{data.kicker}</div>
          <h1 className="mt-2 text-[40px] sm:text-[52px] font-semibold tracking-tight leading-[1.05]">{data.title}</h1>
          <p className="mt-4 max-w-2xl text-ink-soft">{data.intro}</p>
        </Container>
      </section>

      <section className="py-12">
        <Container className="max-w-3xl">
          <div className="prose-muddato space-y-8">
            {data.sections.map((s) => (
              <article key={s.heading}>
                <h2 className="text-2xl font-semibold tracking-tight">{s.heading}</h2>
                <p className="mt-3 text-ink-soft leading-relaxed whitespace-pre-line">{linkifySupport(s.body)}</p>
              </article>
            ))}
          </div>
          <p className="mt-12 text-[12px] text-muted">
            {lng === 'ru'
              ? `Действует с ${formatUpdated(updated, 'ru')}.`
              : `${formatUpdated(updated, 'uz')}dan kuchga kiradi.`}
          </p>
        </Container>
      </section>
    </PublicShell>
  );
}
