import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { Container } from '@/components/ui/Container';
import { PublicShell } from '@/components/marketing/PublicLayout';

interface Props {
  uz: { kicker: string; title: string; intro: string; sections: Array<{ heading: string; body: string }> };
  ru: { kicker: string; title: string; intro: string; sections: Array<{ heading: string; body: string }> };
}

export function LegalPage({ uz, ru }: Props): ReactNode {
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
                <p className="mt-3 text-ink-soft leading-relaxed whitespace-pre-line">{s.body}</p>
              </article>
            ))}
          </div>
          <p className="mt-12 text-[12px] text-muted">
            {lng === 'ru'
              ? 'Это рабочая версия. Окончательная редакция готовится юристами.'
              : "Bu ishchi versiya. Yakuniy matn yuristlar tomonidan tayyorlanmoqda."}
          </p>
        </Container>
      </section>
    </PublicShell>
  );
}
