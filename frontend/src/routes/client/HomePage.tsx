import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, FileText, Loader2 } from 'lucide-react';
import { useSession } from '@/store/session';
import {
  useMyInstallments, useMySummary, type MyInstallmentRow,
} from '@/lib/queries';
import { money } from '@/lib/format';

/** Mijoz · Bosh sahifa — real /me/summary + /me/installments dan.
 *
 *  Mobile-first 420px max layout. Telegram WebApp ichida ham, oddiy brauzerda
 *  ham xuddi shu sahifa. Headline kartochka summary'ni ko'rsatadi —
 *  bugun to'lash kerakmi, kechikkanmi, kelajak.
 */
export default function ClientHomePage() {
  const { t, i18n } = useTranslation();
  const me = useSession((s) => s.me);
  const summary = useMySummary();
  const open = useMyInstallments('open');
  const completed = useMyInstallments('completed');
  const locale = (i18n.language?.startsWith('ru') ? 'ru' : 'uz') as 'uz' | 'ru';
  const nav = useNavigate();

  const s = summary.data;
  const hasOpen = !!(open.data?.length);

  return (
    <div className="mx-auto w-full max-w-[420px]">
      <header className="flex items-center justify-between">
        <div>
          <div className="text-xl font-semibold">
            {t('client.greeting', { name: me?.firstName ?? '' })}
          </div>
          <div className="text-[12px] text-muted">Muddato</div>
        </div>
      </header>

      {/* ── Summary headline card ─────────────────────────────────────── */}
      <section className="mt-6 rounded-card bg-accent text-white p-6">
        <div className="kicker text-white/70">{t('client.nextPayment', 'Keyingi to\'lov')}</div>
        {summary.isLoading && (
          <div className="mt-4 flex items-center gap-2 text-white/80 text-sm">
            <Loader2 size={14} className="animate-spin" /> {t('common.loading')}
          </div>
        )}
        {s && (
          <>
            <div className="mt-2 text-[40px] font-semibold tabular-nums leading-none">
              {s.due_today === '0' && Number(s.next_due_amount) === 0
                ? '0'
                : (s.due_today !== '0' ? money(s.due_today) : money(s.next_due_amount))}{' '}
              <span className="text-base align-top">{t('billing.currency')}</span>
            </div>
            <div className="mt-2 text-[13px] text-white/85">
              {s.due_today !== '0'
                ? t('client.dueTodayMsg', 'Bugun to\'lash kerak')
                : s.next_due_date
                  ? t('client.nextDueDateMsg', { date: s.next_due_date })
                  : t('client.noPaymentNow')}
            </div>
            {s.overdue_count > 0 && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-pill bg-white/15 px-3 py-1 text-[12px] font-medium">
                <AlertTriangle size={12} /> {t('client.overdueCount', { n: s.overdue_count })}
              </div>
            )}
            {hasOpen && (
              <button
                onClick={() => {
                  // Default to the first open installment when the headline
                  // CTA is tapped. If we have multiple, the list below lets
                  // the user pick — but the headline action targets the
                  // soonest-due one for one-tap convenience.
                  const first = (open.data ?? [])[0];
                  if (first) nav(`/${locale}/me/installments/${first.id}`);
                }}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-pill bg-white px-4 py-3 text-sm font-semibold text-accent"
              >
                {t('client.openInstallment', 'Ko\'rish va to\'lash')} <ArrowRight size={14} />
              </button>
            )}
          </>
        )}
      </section>

      {/* ── Totals strip ─────────────────────────────────────────────── */}
      {s && (
        <div className="mt-4 grid grid-cols-3 gap-2">
          <StatChip
            label={t('client.totalOutstanding', 'Jami qarz')}
            value={`${money(s.total_outstanding)} ${t('billing.currency')}`}
          />
          <StatChip
            label={t('client.dueThisMonth', 'Shu oy')}
            value={`${money(s.due_this_month)}`}
          />
          <StatChip
            label={t('client.installmentsCount', 'Kreditlar')}
            value={String(s.installments_count)}
          />
        </div>
      )}

      {/* ── Open installments ────────────────────────────────────────── */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="kicker">{t('client.myInstallments', 'Mening kreditlarim')}</h2>
          <span className="text-[11px] text-muted">
            {t('common.countItems', { n: open.data?.length ?? 0 })}
          </span>
        </div>
        {open.isLoading && (
          <div className="rounded-card border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
            <Loader2 className="mx-auto animate-spin" size={16} />
          </div>
        )}
        {open.data && open.data.length === 0 && (
          <div className="rounded-card border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
            {t('client.noInstallmentsYet', 'Hozircha aktiv kreditingiz yo\'q.')}
          </div>
        )}
        <ul className="space-y-2">
          {(open.data ?? []).map((inst) => (
            <InstallmentCard key={inst.id} inst={inst} locale={locale} />
          ))}
        </ul>
      </section>

      {/* ── Completed (collapsed-style) ──────────────────────────────── */}
      {completed.data && completed.data.length > 0 && (
        <section className="mt-6">
          <h2 className="kicker mb-3">{t('client.completed', 'Yopilgan kreditlar')}</h2>
          <ul className="space-y-2">
            {completed.data.slice(0, 5).map((inst) => (
              <InstallmentCard key={inst.id} inst={inst} locale={locale} compact />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3 text-center">
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-1 text-[13px] font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function InstallmentCard({
  inst, locale, compact,
}: { inst: MyInstallmentRow; locale: 'uz' | 'ru'; compact?: boolean }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const headline = inst.headline;

  let tone: 'accent' | 'warn' | 'danger' | 'muted' = 'muted';
  let icon: React.ReactNode = <Clock size={12} />;
  let line = '';
  if (headline?.kind === 'overdue') {
    tone = 'danger';
    icon = <AlertTriangle size={12} />;
    line = t('client.overdueDays', { n: headline.days ?? 0 });
  } else if (headline?.kind === 'due_today') {
    tone = 'warn';
    icon = <Clock size={12} />;
    line = t('client.dueTodayMsg', 'Bugun to\'lash kerak');
  } else if (headline?.kind === 'upcoming') {
    tone = 'accent';
    icon = <Clock size={12} />;
    line = t('client.dueInDays', { n: headline.days ?? 0 });
  } else if (inst.status === 'completed') {
    tone = 'muted';
    icon = <CheckCircle2 size={12} />;
    line = t('client.completedLine', 'To\'liq to\'langan');
  }

  const toneCls =
    tone === 'danger' ? 'bg-[color:var(--c-danger-soft)] text-danger'
    : tone === 'warn' ? 'bg-[color:var(--c-warn-soft,#fff7e6)] text-warn'
    : tone === 'accent' ? 'bg-[color:var(--c-accent-soft)] text-accent'
    : 'bg-cream text-ink-soft';

  return (
    <li>
      <button
        onClick={() => nav(`/${locale}/me/installments/${inst.id}`)}
        className="block w-full rounded-card border border-line bg-surface px-4 py-3 text-left hover:bg-cream/40"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{inst.tenant_name}</div>
            <div className="mt-0.5 truncate text-[12px] text-ink-soft">{inst.item_summary}</div>
            {!compact && line && (
              <div className={`mt-2 inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11px] font-medium ${toneCls}`}>
                {icon} {line}
              </div>
            )}
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-muted">
              {compact ? t('client.paid', 'To\'langan') : t('client.monthly', 'Oylik')}
            </div>
            <div className="mt-0.5 text-[13px] font-semibold tabular-nums">
              {money(compact ? inst.paid_amount : inst.monthly_amount)}
            </div>
            <div className="mt-0.5 text-[10px] tabular-nums text-muted">
              {inst.paid_count}/{inst.months}
            </div>
          </div>
        </div>
      </button>
    </li>
  );
}

// Tiny helper component placeholder — kept so further customer routes
// can re-use the FileText icon import without dropping it.
export const _InstallmentIcon = FileText;
