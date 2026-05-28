import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Clock } from 'lucide-react';
import { useMe } from '@/hooks/useMe';
import type { Locale } from '@/i18n';

function daysLeft(iso: string | null): number | null {
  if (!iso) return null;
  const end = new Date(iso).getTime();
  if (Number.isNaN(end)) return null;
  return Math.ceil((end - Date.now()) / 86_400_000);
}

/**
 * Trial lifecycle banner shown on every tenant page.
 *  - `demo`      → countdown ("X kun qoldi") with an upgrade link.
 *  - `suspended` → read-only notice (trial elapsed, choose a plan).
 * Blocked tenants are gated out before this renders. Returns null for
 * active/paid tenants.
 */
export function TrialBanner() {
  const { t, i18n } = useTranslation();
  const locale = (useParams<{ locale: Locale }>().locale ?? i18n.language) as Locale;
  const { data } = useMe();
  const tenant = data?.tenants?.[0];
  if (!tenant) return null;

  if (tenant.status === 'suspended') {
    return (
      <div className="mb-4 flex flex-col gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-2">
          <AlertTriangle size={16} className="shrink-0" />
          {t('trial.suspended', "Sinov muddati tugadi. Hisob faqat o'qish rejimida — davom etish uchun tarif tanlang.")}
        </span>
        <Link
          to={`/${locale}/tenant/settings`}
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-danger px-3 py-1.5 text-[13px] font-medium text-white hover:brightness-110"
        >
          {t('trial.choosePlan', 'Tarif tanlash')}
        </Link>
      </div>
    );
  }

  if (tenant.status === 'demo') {
    const d = daysLeft(tenant.trialEndsAt);
    if (d === null) return null;
    const urgent = d <= 3;
    return (
      <div
        className={
          'mb-4 flex flex-col gap-2 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ' +
          (urgent
            ? 'border-warn/40 bg-[color:var(--c-warn-soft)] text-warn'
            : 'border-line bg-surface text-ink-soft')
        }
      >
        <span className="inline-flex items-center gap-2">
          <Clock size={16} className="shrink-0" />
          {d > 0
            ? t('trial.daysLeft', { defaultValue: 'Sinov muddati: {{count}} kun qoldi', count: d })
            : t('trial.endsToday', 'Sinov muddati bugun tugaydi')}
        </span>
        <Link
          to={`/${locale}/tenant/settings`}
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-ink px-3 py-1.5 text-[13px] font-medium text-white hover:brightness-110"
        >
          {t('trial.upgrade', 'Tarifni faollashtirish')}
        </Link>
      </div>
    );
  }

  return null;
}

/** Full-screen gate for `blocked` tenants — no dashboard access. */
export function BlockedGate() {
  const { t } = useTranslation();
  return (
    <div className="card p-10 text-center">
      <AlertTriangle size={32} className="mx-auto text-danger" />
      <h2 className="mt-4 text-xl font-semibold">{t('trial.blockedTitle', 'Hisob bloklangan')}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-soft">
        {t('trial.blockedBody', "Sinov muddati va imtiyozli davr tugadi. Hisobni qayta faollashtirish uchun biz bilan bog'laning.")}
      </p>
    </div>
  );
}
