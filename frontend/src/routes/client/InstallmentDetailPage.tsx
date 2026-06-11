import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Check, ChevronRight, Clock, CreditCard, FileText,
  MapPin, Phone, Receipt, Send, ShoppingBag, TrendingDown,
} from 'lucide-react';
import { useMyInstallment } from '@/lib/queries';
import { Skeleton, SkeletonList } from '@/components/ui/Skeleton';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { cn } from '@/lib/cn';
import { ProgressRing } from '@/components/mobile/primitives';
import { toast } from '@/lib/feedback';
import { openExternalLink } from '@/lib/telegram';

/** Mijoz · bitta kredit batafsil sahifa.
 *
 *  Dark summary hero (qoldiq + term ring + to'langan/oylik/tugaydi) over a
 *  status-dotted payment schedule — mirrors the design mockup.
 */
export default function ClientInstallmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language?.startsWith('ru') ? 'ru' : 'uz') as 'uz' | 'ru';
  const q = useMyInstallment(id);
  const nav = useNavigate();

  if (q.isLoading) {
    // (#365) Structural skeleton mirroring the page (back chip, dark hero,
    // schedule rows) — stable layout, no content jump when data lands.
    return (
      <div className="mx-auto w-full max-w-[440px]" role="status" aria-busy="true">
        <Skeleton className="h-9 w-24 rounded-lg" />
        <Skeleton className="mt-3 h-44 w-full rounded-card" />
        <SkeletonList rows={4} className="mt-5" />
      </div>
    );
  }
  if (q.error || !q.data) {
    return (
      <div className="mx-auto w-full max-w-[440px] py-12 text-center">
        <AlertTriangle className="mx-auto text-danger" size={28} />
        <div className="mt-2 text-sm">{t('client.notFound', 'Kredit topilmadi')}</div>
        <button
          onClick={() => nav(`/${locale}/me`)}
          className="mt-4 inline-flex items-center gap-1 text-[13px] text-accent hover:underline"
        >
          <ArrowLeft size={14} /> {t('client.back', 'Orqaga')}
        </button>
      </div>
    );
  }

  const inst = q.data;
  const endsOn = inst.schedule[inst.schedule.length - 1]?.due_date;

  return (
    <div className="mx-auto w-full max-w-[440px]">
      {/* header */}
      <header className="flex items-center gap-3">
        <button
          onClick={() => nav(-1)}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-soft hover:bg-ink/5"
          aria-label={t('client.back', 'Orqaga')}
        >
          <ArrowLeft size={18} />
        </button>
        {inst.tenant.logo
          ? <img src={inst.tenant.logo} alt="" className="h-10 w-10 rounded-xl object-cover" />
          : <div className="grid h-10 w-10 place-items-center rounded-xl bg-cream"><ShoppingBag size={18} className="text-ink-soft" /></div>}
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-muted">{inst.tenant.name}</div>
          <div className="truncate text-base font-semibold tracking-tight">{inst.items[0]?.name ?? inst.reference ?? t('client.installment', 'Bo\'lib to\'lash')}</div>
        </div>
        <StatusPill status={inst.status} />
      </header>

      {/* ── Dark summary hero ─────────────────────────────────────────── */}
      <section className="mt-4 rounded-card bg-ink p-6 text-white">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-kicker text-white/55">
              {t('client.remaining', 'Qarz qoldiq')}
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5 font-mono leading-none">
              <span className="text-[30px] font-semibold tabular-nums tracking-tight">{money(inst.remaining)}</span>
              <span className="text-[13px] text-white/55">{t('billing.currency')}</span>
            </div>
          </div>
          <ProgressRing paid={inst.paid_count} total={inst.months} size={64} stroke={5} light />
        </div>

        <div className="mt-5 h-px bg-white/10" />

        <div className="mt-4 grid grid-cols-3 gap-3">
          <HeroStat label={t('client.paid', 'To\'langan')} value={money(inst.paid_amount)} />
          <HeroStat label={t('client.monthly', 'Oylik')} value={money(inst.monthly_amount)} />
          <HeroStat label={t('client.endsOn', 'Tugaydi')} value={endsOn ?? '—'} mono={!!endsOn} />
        </div>
      </section>

      {/* ── Items ────────────────────────────────────────────────────── */}
      <section className="mt-5">
        <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-kicker text-muted">{t('client.items', 'Mahsulotlar')}</h2>
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {inst.items.map((it, idx) => (
            <li key={idx} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{it.name}</div>
                  <div className="text-[11px] text-muted">
                    {[it.variant, it.serial].filter(Boolean).join(' · ') || '—'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-muted">{it.qty}× {money(it.unit_price)}</div>
                  <div className="font-semibold tabular-nums">{money(it.line_total)}</div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Shop contact (where to pay cash) ─────────────────────────── */}
      {(inst.tenant.address || inst.tenant.phone || inst.tenant.telegram || inst.tenant.hours) && (
        <section className="mt-5 rounded-card border border-line bg-surface p-4">
          <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-kicker text-muted">{t('client.shopContact', 'Do\'kon ma\'lumotlari')}</h2>
          <div className="space-y-2 text-sm">
            {inst.tenant.address && (
              <div className="flex items-start gap-2"><MapPin size={15} className="mt-0.5 shrink-0 text-muted" /><span>{inst.tenant.address}</span></div>
            )}
            {(inst.tenant.hours?.start || inst.tenant.hours?.end) && (
              <div className="flex items-center gap-2"><Clock size={15} className="shrink-0 text-muted" /><span className="tabular-nums">{inst.tenant.hours?.start ?? '—'} – {inst.tenant.hours?.end ?? '—'}</span></div>
            )}
            {inst.tenant.phone && (
              <a href={`tel:${inst.tenant.phone}`} className="flex min-w-0 items-center gap-2 text-accent"><Phone size={15} className="shrink-0" /><span className="truncate tabular-nums">{inst.tenant.phone}</span></a>
            )}
            {inst.tenant.telegram && (
              <a href={`https://t.me/${inst.tenant.telegram}`} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-2 text-accent"><Send size={15} className="shrink-0" /><span className="truncate">@{inst.tenant.telegram}</span></a>
            )}
          </div>
        </section>
      )}

      {/* ── Schedule ─────────────────────────────────────────────────── */}
      <section className="mt-5">
        <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-kicker text-muted">{t('client.schedule', 'To\'lov jadvali')}</h2>
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {inst.schedule.map((row) => {
            const isPaid = row.status === 'paid';
            const isNext = row.status === 'next';
            // (#383) Overdue gets danger treatment distinct from the accent
            // "next", and the actionable row taps straight through to /pay
            // instead of forcing a scroll to the bottom buttons.
            const isOverdue = isNext && inst.headline?.kind === 'overdue';
            const inner = (
              <>
                <span className={cn(
                  'grid h-8 w-8 shrink-0 place-items-center rounded-full font-mono text-[12px] font-bold',
                  isPaid ? 'bg-success text-white' : isOverdue ? 'bg-danger text-white' : isNext ? 'bg-accent text-white' : 'bg-cream text-muted',
                )}>
                  {isPaid ? <Check size={15} /> : row.n}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold">{row.due_date ?? '—'}</div>
                  {isNext && inst.headline && (
                    <div className={cn('mt-0.5 text-[12px] font-semibold', isOverdue ? 'text-danger' : 'text-accent')}>{headlineLine(inst.headline, t)}</div>
                  )}
                </div>
                <span className={cn('font-mono text-[12.5px] tabular-nums', isPaid ? 'text-muted' : isOverdue ? 'text-danger' : 'text-ink')}>
                  {money(row.amount)}<span className="ml-1 text-[11px] text-muted">{t('billing.currency')}</span>
                </span>
                {isNext && <ChevronRight size={16} className="shrink-0 text-muted" />}
              </>
            );
            return (
              <li key={row.n}>
                {isNext ? (
                  <button type="button"
                          onClick={() => nav(`/${locale}/me/installments/${inst.id}/pay`)}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-ink/5">
                    {inner}
                  </button>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── Payment history ──────────────────────────────────────────── */}
      {inst.payments.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-kicker text-muted">{t('client.paymentsHistory', 'To\'lov tarixi')}</h2>
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {inst.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="text-[12px]">
                  <div>{p.paid_at ?? '—'}</div>
                  <div className="text-[11px] text-muted">{p.method.toUpperCase()}</div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <div className="font-semibold tabular-nums">{money(p.amount)}</div>
                    <PaymentStatusPill status={p.status} />
                  </div>
                  {p.status === 'approved' && (
                    <button onClick={() => openPaymentReceiptPdf(p.id)}
                            title={t('client.receiptPdf', 'Chek (PDF)')}
                            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line text-ink-soft hover:bg-cream">
                      <Receipt size={16} />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Actions ──────────────────────────────────────────────────── */}
      <div className="mt-6 grid gap-2">
        {inst.status !== 'completed' && (
          <>
            <button
              onClick={() => nav(`/${locale}/me/installments/${inst.id}/pay`)}
              className="inline-flex items-center justify-center gap-2 rounded-pill bg-accent px-4 py-3.5 text-sm font-semibold text-white"
            >
              <CreditCard size={16} /> {t('client.sendReceiptAmount', { amount: `${money(inst.monthly_amount)} ${t('billing.currency')}`, defaultValue: 'To\'lov chekni yuborish · {{amount}}' })}
            </button>
            <button
              onClick={() => nav(`/${locale}/me/installments/${inst.id}/payoff`)}
              className="inline-flex items-center justify-center gap-2 rounded-pill border border-success/40 bg-success/10 px-4 py-3 text-sm font-semibold text-success"
            >
              <TrendingDown size={16} /> {t('client.payoffShort', 'Hammasini yopish')}
            </button>
          </>
        )}
        <button
          onClick={() => openCustomerContractPdf(inst.id)}
          className="inline-flex items-center justify-center gap-2 rounded-pill border border-line bg-surface px-4 py-3 text-sm font-medium hover:bg-cream/40"
        >
          <FileText size={14} /> {t('client.openContract', 'Shartnomani ko\'rish (PDF)')}
        </button>
      </div>
    </div>
  );
}

function headlineLine(
  headline: NonNullable<import('@/lib/queries').MyInstallmentHeadline>,
  t: (k: string, o?: Record<string, unknown>) => string,
): string {
  if (headline.kind === 'overdue') return t('client.overdueDays', { n: headline.days ?? 0 });
  if (headline.kind === 'due_today') return t('client.dueTodayMsg', { defaultValue: 'Bugun to\'lash kerak' });
  if (headline.kind === 'upcoming') return t('client.dueInDays', { n: headline.days ?? 0 });
  return '';
}

function HeroStat({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-wider text-white/50">{label}</div>
      <div className={cn('mt-1 truncate text-[13.5px] font-semibold', mono && 'font-mono tabular-nums')}>{value}</div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const { t } = useTranslation();
  const bg: Record<string, string> = {
    active:    'bg-success/15 text-success',
    overdue:   'bg-danger/15 text-danger',
    completed: 'bg-ink/10 text-muted',
    cancelled: 'bg-ink/10 text-muted',
    draft:     'bg-ink/10 text-ink-soft',
  };
  return (
    <span className={`shrink-0 rounded-pill px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${bg[status] ?? bg.draft}`}>
      {t(`status.${status}`, status)}
    </span>
  );
}

function PaymentStatusPill({ status }: { status: string }) {
  const { t } = useTranslation();
  const cls: Record<string, string> = {
    approved: 'text-success',
    pending: 'text-warn',
    rejected: 'text-danger',
    refunded: 'text-muted',
  };
  return <div className={`text-[10px] uppercase tracking-wider ${cls[status] ?? 'text-muted'}`}>{t(`status.${status}`, status)}</div>;
}

async function openCustomerContractPdf(installmentId: string): Promise<void> {
  await openBlobPdf(`/tenant/installments/${installmentId}/contract.pdf`);
}

async function openPaymentReceiptPdf(paymentId: string): Promise<void> {
  await openBlobPdf(`/tenant/payments/${paymentId}/receipt.pdf`);
}

async function openBlobPdf(path: string): Promise<void> {
  try {
    const r = await api.get(path, { responseType: 'blob' });
    const url = URL.createObjectURL(r.data as Blob);
    openExternalLink(url);
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (err) {
    const e = err as { response?: { data?: { detail?: string } }; message?: string };
    toast.error(e.response?.data?.detail ?? e.message ?? 'PDF failed');
  }
}
