import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { useSession } from '@/store/session';

/** Mijoz · Bosh — mobile-first card layout from the design. */
export default function ClientHomePage() {
  const { t } = useTranslation();
  const me = useSession((s) => s.me);

  return (
    <div className="mx-auto w-full max-w-[420px]">
      {/* Header — bell removed: all notifications come via the Telegram bot. */}
      <header className="flex items-center justify-between">
        <div>
          <div className="text-xl font-semibold">{t('client.greeting', { name: me?.firstName ?? '' })}</div>
          <div className="text-[12px] text-muted">Muddato</div>
        </div>
      </header>

      {/* Next-payment card */}
      <section className="mt-6 rounded-card bg-accent text-accent-ink p-6">
        <div className="kicker text-white/70">{t('client.nextPayment')}</div>
        <div className="mt-2 text-[40px] font-semibold tabular-nums leading-none">
          0 <span className="text-base align-top">{t('billing.currency')}</span>
        </div>
        <div className="mt-2 text-[13px] text-white/80">{t('client.noPaymentNow')}</div>

        <button className="mt-6 flex w-full items-center justify-center gap-2 rounded-pill bg-white px-4 py-3 text-sm font-semibold text-accent">
          <Check size={16} /> {t('client.sendReceipt')}
        </button>
      </section>

      {/* My installments */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="kicker">{t('client.myInstallments')}</h2>
          <span className="text-[11px] text-muted">{t('common.countItems', { n: 0 })}</span>
        </div>
        <div className="rounded-card border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
          {t('client.noInstallmentsYet')}
        </div>
      </section>
    </div>
  );
}
