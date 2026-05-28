import { useParams } from 'react-router-dom';
import { Briefcase, Send } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { PublicShell } from '@/components/marketing/PublicLayout';
import { SUPPORT_USERNAME } from '@/lib/telegram';

export default function CareersPage() {
  const { locale } = useParams<{ locale?: string }>();
  const lng = (locale ?? 'uz') as 'uz' | 'ru';
  const t = COPY[lng];
  return (
    <PublicShell>
      <section className="border-b border-line py-16">
        <Container>
          <div className="kicker text-accent">{t.kicker}</div>
          <h1 className="mt-2 text-[40px] sm:text-[56px] font-semibold tracking-tight leading-[1.05]">{t.title}</h1>
          <p className="mt-4 max-w-2xl text-ink-soft text-[17px]">{t.sub}</p>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="card mx-auto max-w-2xl px-6 py-16 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[color:var(--c-accent-soft)] text-accent">
              <Briefcase size={28} />
            </div>
            <h2 className="mt-5 text-2xl font-semibold tracking-tight">{t.emptyTitle}</h2>
            <p className="mt-3 max-w-md mx-auto text-ink-soft">{t.emptyBody}</p>
            <a
              href={`https://t.me/${SUPPORT_USERNAME}`}
              target="_blank" rel="noreferrer"
              className="mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-medium text-white hover:brightness-110"
            >
              <Send size={16} /> @{SUPPORT_USERNAME}'ga yozing
            </a>
            <p className="mt-3 text-[12px] text-muted">{t.cta}</p>
          </div>
        </Container>
      </section>
    </PublicShell>
  );
}

const COPY = {
  uz: {
    kicker: 'VAKANSIYALAR',
    title: 'Muddato jamoasiga qo\'shiling.',
    sub: "O'sayotgan jamoa, qiziqarli muammolar va to'g'ridan-to'g'ri ta'sir. Hozircha ochiq vakansiya yo'q — lekin kelajakka qarayapmiz.",
    emptyTitle: "Hozircha ochiq vakansiya yo'q",
    emptyBody: "Yaqinda joylarni e'lon qilamiz. Agar Muddato uchun foydali bo'lishingiz mumkin deb o'ylasangiz — yozib qoldiring.",
    cta: "Resume yoki LinkedIn havolasini yuboring",
  },
  ru: {
    kicker: 'ВАКАНСИИ',
    title: 'Присоединяйтесь к команде Muddato.',
    sub: 'Растущая команда, интересные задачи и прямое влияние. Сейчас открытых вакансий нет — но мы смотрим в будущее.',
    emptyTitle: 'Открытых вакансий пока нет',
    emptyBody: 'Скоро объявим. Если думаете, что будете полезны Muddato — напишите.',
    cta: 'Пришлите резюме или ссылку на LinkedIn',
  },
} as const;
