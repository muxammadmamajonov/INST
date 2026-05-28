import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, Briefcase, MessageCircle, ShoppingBag, Users,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useSession } from '@/store/session';
import { useMySummary } from '@/lib/queries';
import { SUPPORT_USERNAME, getTelegramWebApp } from '@/lib/telegram';

/**
 * Shown to authenticated users who have no platform_role and no tenant
 * memberships — i.e. they came in via Telegram but they're not yet
 * connected to any shop.
 *
 * 3 cards / 3 personas:
 *   1. I want to buy on credit          → look for the shop's invite
 *   2. I run a business                 → start a 7-day demo
 *   3. I want to work as a staff member → contact support
 */
export default function ClientWelcomePage() {
  const { t } = useTranslation();
  const me   = useSession((s) => s.me);
  const nav  = useNavigate();

  // If we were opened with a start_param (Telegram Mini-App deep-link),
  // forward to the invitation join page.
  const [forwarded, setForwarded] = useState(false);
  useEffect(() => {
    if (forwarded) return;
    const tg = getTelegramWebApp() as { initDataUnsafe?: { start_param?: string } } | undefined;
    const sp = tg?.initDataUnsafe?.start_param;
    if (sp && sp.startsWith('inv_')) {
      setForwarded(true);
      nav(`/i/${sp.slice(4)}`, { replace: true });
    }
  }, [nav, forwarded]);

  // If the user already has installments at some shop, skip the 3-personas
  // hub and take them straight to the home screen. The summary query is
  // cheap and the redirect happens before render so they never see a flash
  // of the placeholder cards.
  const summary = useMySummary();
  useEffect(() => {
    if (forwarded) return;
    const count = summary.data?.installments_count ?? 0;
    if (count > 0) {
      const locale = window.location.pathname.split('/')[1] === 'ru' ? 'ru' : 'uz';
      setForwarded(true);
      nav(`/${locale}/me/my`, { replace: true });
    }
  }, [summary.data, nav, forwarded]);

  return (
    <div className="mx-auto w-full max-w-[640px]">
      <header className="mb-8 text-center sm:text-left">
        <div className="text-[28px] font-semibold tracking-tight">
          {t('welcome.greeting', { name: me?.firstName ?? '' })}
        </div>
        <p className="mt-2 text-[15px] text-ink-soft">
          {t('welcome.tagline')}
        </p>
        <div className="mt-3 text-[13px] text-muted">{t('welcome.choose')}</div>
      </header>

      <div className="grid gap-4">
        {/* Card 1 — Customer */}
        <article className="card flex flex-col p-6 sm:flex-row sm:items-center sm:gap-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[color:var(--c-accent-soft)] text-accent">
            <ShoppingBag size={22} />
          </span>
          <div className="mt-3 min-w-0 flex-1 sm:mt-0">
            <h3 className="text-[17px] font-semibold tracking-tight">{t('welcome.customer.title')}</h3>
            <p className="mt-1 text-sm text-ink-soft">{t('welcome.customer.body')}</p>
          </div>
          <a
            href={`https://t.me/${SUPPORT_USERNAME}`}
            target="_blank" rel="noreferrer"
            className="mt-4 inline-flex h-10 items-center justify-center gap-1 rounded-pill border border-line bg-surface px-4 text-[13px] font-medium text-ink-soft hover:bg-ink/5 sm:mt-0 sm:shrink-0"
          >
            {t('welcome.customer.cta')} <ArrowRight size={14} />
          </a>
        </article>

        {/* Card 2 — Business owner (primary CTA) */}
        <article className="rounded-card bg-ink text-white p-6 flex flex-col sm:flex-row sm:items-center sm:gap-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-accent">
            <Briefcase size={22} />
          </span>
          <div className="mt-3 min-w-0 flex-1 sm:mt-0">
            <h3 className="text-[17px] font-semibold tracking-tight">{t('welcome.business.title')}</h3>
            <p className="mt-1 text-sm text-white/70">{t('welcome.business.body')}</p>
          </div>
          <Button
            variant="primary"
            size="md"
            className="mt-4 sm:mt-0 sm:shrink-0"
            onClick={() => nav('/uz/demo')}
          >
            {t('welcome.business.cta')} <ArrowRight size={14} />
          </Button>
        </article>

        {/* Card 3 — Staff */}
        <article className="card flex flex-col p-6 sm:flex-row sm:items-center sm:gap-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-cream text-ink">
            <Users size={22} />
          </span>
          <div className="mt-3 min-w-0 flex-1 sm:mt-0">
            <h3 className="text-[17px] font-semibold tracking-tight">{t('welcome.staff.title')}</h3>
            <p className="mt-1 text-sm text-ink-soft">{t('welcome.staff.body')}</p>
          </div>
          <a
            href={`https://t.me/${SUPPORT_USERNAME}`}
            target="_blank" rel="noreferrer"
            className="mt-4 inline-flex h-10 items-center justify-center gap-1 rounded-pill border border-line bg-surface px-4 text-[13px] font-medium text-ink-soft hover:bg-ink/5 sm:mt-0 sm:shrink-0"
          >
            <MessageCircle size={14} /> {t('welcome.staff.cta')}
          </a>
        </article>
      </div>

      <p className="mt-8 text-center text-[12px] text-muted">
        {t('welcome.footer')}{' '}
        <a href={`https://t.me/${SUPPORT_USERNAME}`} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          @{SUPPORT_USERNAME}
        </a>
      </p>
    </div>
  );
}
