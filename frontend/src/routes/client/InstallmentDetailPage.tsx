import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, CheckCircle2, Clock, CreditCard, FileText,
  Loader2, ShoppingBag, TrendingDown,
} from 'lucide-react';
import { useMyInstallment } from '@/lib/queries';
import { api } from '@/lib/api';
import { money } from '@/lib/format';

/** Mijoz · bitta kredit batafsil sahifa.
 *
 *  Round 21.1 — read-only ko'rinish: items, schedule, payment history.
 *  Round 21.2 "Hozir to'lash" tugmasini qo'shadi.
 */
export default function ClientInstallmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language?.startsWith('ru') ? 'ru' : 'uz') as 'uz' | 'ru';
  const q = useMyInstallment(id);
  const nav = useNavigate();

  if (q.isLoading) {
    return (
      <div className="grid min-h-[40vh] place-items-center">
        <Loader2 className="animate-spin text-accent" size={24} />
      </div>
    );
  }
  if (q.error || !q.data) {
    return (
      <div className="mx-auto w-full max-w-[420px] py-12 text-center">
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

  return (
    <div className="mx-auto w-full max-w-[480px]">
      <button
        onClick={() => nav(-1)}
        className="mb-3 inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink"
      >
        <ArrowLeft size={14} /> {t('client.back', 'Orqaga')}
      </button>

      {/* Tenant header */}
      <header className="flex items-start gap-3">
        {inst.tenant.logo
          ? <img src={inst.tenant.logo} alt="" className="h-12 w-12 rounded-xl object-cover" />
          : <div className="grid h-12 w-12 place-items-center rounded-xl bg-cream"><ShoppingBag size={20} className="text-ink-soft" /></div>}
        <div className="min-w-0">
          <div className="truncate text-base font-semibold">{inst.tenant.name}</div>
          <div className="font-mono text-[11px] text-muted">{inst.contract_number ?? inst.reference ?? inst.id.slice(0, 8)}</div>
        </div>
        <StatusPill status={inst.status} />
      </header>

      {/* Headline */}
      {inst.headline && (
        <HeadlineCard headline={inst.headline} monthly={inst.monthly_amount} />
      )}

      {/* Balance */}
      <section className="mt-4 grid grid-cols-2 gap-2">
        <KV label={t('client.principal', 'Asosiy summa')} value={`${money(inst.principal)} ${t('billing.currency')}`} />
        <KV label={t('client.paid', 'To\'langan')} value={`${money(inst.paid_amount)} ${t('billing.currency')}`} />
        <KV label={t('client.remaining', 'Qarz qoldiq')} value={`${money(inst.remaining)} ${t('billing.currency')}`} tone="accent" />
        <KV label={t('client.monthly', 'Oylik')} value={`${money(inst.monthly_amount)} ${t('billing.currency')}`} />
      </section>

      {/* Items */}
      <section className="mt-5">
        <h2 className="kicker mb-2">{t('client.items', 'Mahsulotlar')}</h2>
        <ul className="rounded-card border border-line bg-surface divide-y divide-line">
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

      {/* Schedule */}
      <section className="mt-5">
        <h2 className="kicker mb-2">{t('client.schedule', 'To\'lov jadvali')}</h2>
        <ul className="rounded-card border border-line bg-surface divide-y divide-line">
          {inst.schedule.map((row) => (
            <li key={row.n} className="flex items-center justify-between px-4 py-2.5">
              <div className="flex items-center gap-2">
                {row.status === 'paid' && <CheckCircle2 size={14} className="text-success" />}
                {row.status === 'next' && <Clock size={14} className="text-accent" />}
                {row.status === 'future' && <Clock size={14} className="text-muted/60" />}
                <span className="font-mono text-[12px] text-muted">№{row.n}</span>
                <span className="text-[12px]">{row.due_date}</span>
              </div>
              <span className={`tabular-nums text-sm ${row.status === 'paid' ? 'line-through text-muted' : 'font-medium'}`}>
                {money(row.amount)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Payment history */}
      {inst.payments.length > 0 && (
        <section className="mt-5">
          <h2 className="kicker mb-2">{t('client.paymentsHistory', 'To\'lov tarixi')}</h2>
          <ul className="rounded-card border border-line bg-surface divide-y divide-line">
            {inst.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between px-4 py-2.5">
                <div className="text-[12px]">
                  <div>{p.paid_at ?? '—'}</div>
                  <div className="text-[11px] text-muted">{p.method}{p.external_ref ? ` · ${p.external_ref.slice(0, 12)}` : ''}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold tabular-nums">{money(p.amount)}</div>
                  <PaymentStatusPill status={p.status} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Actions */}
      <div className="mt-6 grid gap-2">
        {inst.status !== 'completed' && (
          <>
            <button
              onClick={() => nav(`/${locale}/me/installments/${inst.id}/pay`)}
              className="inline-flex items-center justify-center gap-2 rounded-pill bg-accent px-4 py-3 text-sm font-semibold text-white"
            >
              <CreditCard size={16} /> {t('client.payNow', 'Hozir to\'lash')}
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

function HeadlineCard({ headline, monthly }: { headline: NonNullable<import('@/lib/queries').MyInstallmentHeadline>; monthly: string }) {
  const { t } = useTranslation();
  if (headline.kind === 'overdue') {
    return (
      <div className="mt-4 rounded-card bg-[color:var(--c-danger-soft)] border border-danger/30 p-4">
        <div className="flex items-center gap-2 text-danger font-semibold">
          <AlertTriangle size={16} /> {t('client.overdueTitle', 'Kechikkan to\'lov')}
        </div>
        <div className="mt-1 text-[12px] text-ink-soft">
          {t('client.overdueDays', { n: headline.days ?? 0 })} · <b>{money(monthly)} {t('billing.currency')}</b>
        </div>
      </div>
    );
  }
  if (headline.kind === 'due_today') {
    return (
      <div className="mt-4 rounded-card bg-[color:var(--c-warn-soft,#fff7e6)] border border-warn/30 p-4">
        <div className="flex items-center gap-2 text-warn font-semibold">
          <Clock size={16} /> {t('client.dueTodayMsg', 'Bugun to\'lash kerak')}
        </div>
        <div className="mt-1 text-[12px] text-ink-soft"><b>{money(monthly)} {t('billing.currency')}</b></div>
      </div>
    );
  }
  return (
    <div className="mt-4 rounded-card bg-[color:var(--c-accent-soft)] border border-accent/30 p-4">
      <div className="flex items-center gap-2 text-accent font-semibold">
        <Clock size={16} /> {t('client.dueInDays', { n: headline.days ?? 0 })}
      </div>
      <div className="mt-1 text-[12px] text-ink-soft">{headline.due_date} · <b>{money(monthly)} {t('billing.currency')}</b></div>
    </div>
  );
}

function KV({ label, value, tone }: { label: string; value: string; tone?: 'accent' }) {
  return (
    <div className={`rounded-xl border border-line p-3 ${tone === 'accent' ? 'bg-[color:var(--c-accent-soft)]' : 'bg-surface'}`}>
      <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-0.5 text-[13px] font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { bg: string; label: string }> = {
    active:    { bg: 'bg-success/15 text-success',     label: 'aktiv' },
    overdue:   { bg: 'bg-danger/15 text-danger',       label: 'kechikkan' },
    completed: { bg: 'bg-muted/15 text-muted',         label: 'yopilgan' },
    cancelled: { bg: 'bg-muted/15 text-muted',         label: 'bekor' },
    draft:     { bg: 'bg-ink-soft/15 text-ink-soft',   label: 'qoralama' },
  };
  const c = map[status] ?? map.draft;
  return (
    <span className={`ml-auto rounded-pill px-2 py-0.5 text-[10px] uppercase tracking-wider ${c.bg}`}>
      {c.label}
    </span>
  );
}

function PaymentStatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    approved: 'text-success',
    pending: 'text-warn',
    rejected: 'text-danger',
    refunded: 'text-muted',
  };
  return <div className={`text-[10px] uppercase tracking-wider ${map[status] ?? 'text-muted'}`}>{status}</div>;
}

async function openCustomerContractPdf(installmentId: string): Promise<void> {
  try {
    const r = await api.get(`/tenant/installments/${installmentId}/contract.pdf`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(r.data as Blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (err) {
    const e = err as { response?: { data?: { detail?: string } }; message?: string };
    alert(e.response?.data?.detail ?? e.message ?? 'PDF failed');
  }
}
