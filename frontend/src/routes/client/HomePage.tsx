import { useTranslation } from 'react-i18next';
import { Bell, Check } from 'lucide-react';
import { useSession } from '@/store/session';

/** Mijoz · Bosh — mobile-first card layout from the design. */
export default function ClientHomePage() {
  const { t } = useTranslation();
  const me = useSession((s) => s.me);

  return (
    <div className="mx-auto w-full max-w-[420px]">
      {/* Header */}
      <header className="flex items-center justify-between">
        <div>
          <div className="text-xl font-semibold">Salom, {me?.firstName ?? ''}</div>
          <div className="text-[12px] text-muted">Muddato</div>
        </div>
        <button className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface">
          <Bell size={16} />
        </button>
      </header>

      {/* Next-payment card */}
      <section className="mt-6 rounded-card bg-accent text-accent-ink p-6">
        <div className="kicker text-white/70">KEYINGI TO'LOV</div>
        <div className="mt-2 text-[40px] font-semibold tabular-nums leading-none">
          0 <span className="text-base align-top">UZS</span>
        </div>
        <div className="mt-2 text-[13px] text-white/80">Hozir to'lov yo'q</div>

        <button className="mt-6 flex w-full items-center justify-center gap-2 rounded-pill bg-white px-4 py-3 text-sm font-semibold text-accent">
          <Check size={16} /> Chek yuborish
        </button>
      </section>

      {/* My installments */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="kicker">MENING BO'LIB TO'LASHLARIM</h2>
          <span className="text-[11px] text-muted">0 ta</span>
        </div>
        <div className="rounded-card border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
          Hozircha bo'lib to'lash yo'q.
          <br />
          {t('common.lockedToOwner')} bilan bog'laning.
        </div>
      </section>
    </div>
  );
}
