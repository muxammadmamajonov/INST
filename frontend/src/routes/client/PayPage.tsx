import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, ArrowRight, Banknote, CheckCircle2, CreditCard,
  Loader2, RefreshCw, ShoppingBag,
} from 'lucide-react';
import { useMyInstallment } from '@/lib/queries';
import { Skeleton } from '@/components/ui/Skeleton';
import { CardInstructions } from '@/components/ui/CardInstructions';
import { api } from '@/lib/api';
import { apiErrorMessage } from '@/lib/errors';
import { money } from '@/lib/format';
import { confirmDialog, toast } from '@/lib/feedback';
import { openExternalLink } from '@/lib/telegram';
import { formatMoney, MONEY_MAX } from '@/components/ui/FormFields';
import { useSubmitGuard } from '@/hooks/useSubmitGuard';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';

/** /me/installments/:id/pay
 *
 *  Two phases:
 *   - "select" — show available methods (Click/Payme/Cash) and let the
 *     user pick + edit amount; default = installment.monthly_amount.
 *   - "wait"   — after method=click|payme: we've POSTed initiate, redirected
 *     the user to the provider; we poll /me/payments/{id}/status until
 *     approved or until the user comes back. Refresh button re-queries.
 *
 *  Cash path forwards to the receipt-upload page (Round 21.3, ?method=cash).
 */
interface MethodRow {
  method: 'click' | 'payme' | 'cash';
  label: string;
  online: boolean;
}

export default function ClientPayPage() {
  const { id } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language?.startsWith('ru') ? 'ru' : 'uz') as 'uz' | 'ru';
  const nav = useNavigate();

  const inst = useMyInstallment(id);
  const qc = useQueryClient();
  const [methods, setMethods] = useState<MethodRow[] | null>(null);
  const [methodsErr, setMethodsErr] = useState<string | null>(null);
  // (#369) Tenant card/transfer details — previously fetched and dropped.
  const [cardInstructions, setCardInstructions] = useState<string | null>(null);
  const [chosen, setChosen] = useState<MethodRow['method'] | null>(null);
  const [amount, setAmount] = useState<string>('');
  const { pending: initiating, run: runInitiate } = useSubmitGuard();
  const keyboardOpen = useKeyboardOpen();
  const [paymentId, setPaymentId] = useState<string | null>(params.get('payment_id'));
  const [status, setStatus] = useState<string | null>(null);
  const [pollExhausted, setPollExhausted] = useState(false);
  const [pollNonce, setPollNonce] = useState(0);

  // Default amount = monthly_amount once installment loads.
  useEffect(() => {
    if (inst.data && !amount) setAmount(inst.data.monthly_amount);
  }, [inst.data, amount]);

  // Load available methods for THIS tenant/installment.
  useEffect(() => {
    if (!id) return;
    api.get<{ methods: MethodRow[]; card_instructions: string | null }>(
      `/me/installments/${id}/payment-methods`,
    )
      .then((r) => { setMethods(r.data.methods); setCardInstructions(r.data.card_instructions); })
      .catch((err) => setMethodsErr(apiErrorMessage(err)));
  }, [id]);

  // Poll payment status while waiting — bounded so it never spins forever.
  const MAX_POLLS = 24;   // ~3min of backoff before we hand control back to the user
  useEffect(() => {
    if (!paymentId) return;
    let cancelled = false;
    let attempt = 0;
    setPollExhausted(false);
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (cancelled) return;
      try {
        const r = await api.get<{ status: string }>(`/me/payments/${paymentId}/status`);
        if (cancelled) return;
        setStatus(r.data.status);
        if (r.data.status === 'approved' || r.data.status === 'rejected' || r.data.status === 'refunded') {
          return;  // stop polling
        }
      } catch {
        // transient network bumps just retry; terminal failure surfaces via timeout below
      }
      attempt += 1;
      if (attempt >= MAX_POLLS) { if (!cancelled) setPollExhausted(true); return; }
      // backoff: 3s, 5s, 8s, 8s, …
      const delay = attempt <= 1 ? 3000 : attempt <= 2 ? 5000 : 8000;
      timer = setTimeout(tick, delay);
    };
    tick();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [paymentId, pollNonce]);

  // Manual "check again" — restarts the bounded poll after a timeout.
  const recheck = () => { setPollExhausted(false); setPollNonce((n) => n + 1); };

  // On the 'approved' transition, drop stale balances so the detail/home
  // screens refetch. The ['me'] prefix covers ['me','installment',id],
  // ['me','summary'] and ['me','installments'].
  useEffect(() => {
    if (status === 'approved') qc.invalidateQueries({ queryKey: ['me'] });
  }, [status, qc]);

  // ── handlers ────────────────────────────────────────────────────────
  const onInitiate = async () => {
    if (!id || !chosen) return;
    if (chosen === 'cash') {
      nav(`/${locale}/me/installments/${id}/receipt?amount=${encodeURIComponent(amount || '0')}`);
      return;
    }
    // (#363) Confirm before money moves online — mirror the friction the erasure
    // flow already applies. Cash/receipt stays frictionless (no money yet).
    const chosenMethod = methods?.find((x) => x.method === chosen);
    const shopName = inst.data?.tenant?.name ?? '';
    const confirmed = await confirmDialog({
      title: t('client.confirmPayTitle', { defaultValue: "To'lovni tasdiqlang" }),
      message: `${money(Number(amount) || 0)} ${t('billing.currency')} · ${chosenMethod?.label ?? chosen}${shopName ? ` · ${shopName}` : ''} — ${t('client.confirmPayAsk', { defaultValue: "To'lovni boshlaymizmi?" })}`,
      confirmLabel: t('client.payNow', "Hozir to'lash"),
    });
    if (!confirmed) return;
    // Synchronous one-shot guard — a fast double-tap can't fire two /initiate
    // calls (two payments) before React disables the button.
    void runInitiate(async () => {
      try {
        const { data } = await api.post<{ payment_id: string; method: string; pay_url: string | null }>(
          '/me/payments/initiate',
          { installment_id: id, amount, method: chosen },
        );
        setPaymentId(data.payment_id);
        setParams({ payment_id: data.payment_id, method: data.method }, { replace: true });
        if (data.pay_url) {
          // Open the provider checkout. Inside Telegram this uses WebApp.openLink
          // (in-app browser) so our polling tab survives; on web it opens a tab.
          openExternalLink(data.pay_url);
        }
      } catch (err) {
        toast.error(apiErrorMessage(err));
      }
    });
  };

  const refresh = async () => {
    if (!paymentId) return;
    try {
      const r = await api.get<{ status: string }>(`/me/payments/${paymentId}/status`);
      setStatus(r.data.status);
    } catch {/* */}
  };

  // ── render ──────────────────────────────────────────────────────────
  if (inst.isLoading) {
    // (#365) Page-shaped skeleton: back chip, amount card, three method rows.
    return (
      <div className="mx-auto w-full max-w-[420px]" role="status" aria-busy="true">
        <Skeleton className="h-9 w-24 rounded-lg" />
        <Skeleton className="mt-3 h-40 w-full rounded-card" />
        <div className="mt-5 space-y-2">
          <Skeleton className="h-14 w-full rounded-card" />
          <Skeleton className="h-14 w-full rounded-card" />
          <Skeleton className="h-14 w-full rounded-card" />
        </div>
      </div>
    );
  }
  if (!inst.data) {
    return <div className="text-center text-sm text-muted">{t('client.notFound', 'Topilmadi')}</div>;
  }

  const i = inst.data;
  const remaining = Math.max(0, Number(i.remaining) || 0);
  const amountNum = Number(amount) || 0;
  const overRemaining = amountNum > remaining;

  // Phase: provider didn't confirm within the poll window
  if (paymentId && pollExhausted && status !== 'approved' && status !== 'rejected' && status !== 'refunded') {
    return (
      <div className="mx-auto w-full max-w-[420px]">
        <button onClick={() => nav(-1)} className="mb-2 -ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-2.5 text-[12px] text-muted hover:bg-ink/5 min-h-6">
          <ArrowLeft size={14} /> {t('client.back', 'Orqaga')}
        </button>
        <div role="status" aria-live="polite" className="rounded-card border border-warn/30 bg-[color:var(--c-warn-soft)] p-6 text-center">
          <div className="text-base font-semibold">{t('client.payPendingTitle', "To'lov hali tasdiqlanmadi")}</div>
          <p className="mt-1 text-[12px] text-ink-soft">
            {t('client.payPendingBody', "Agar pulni to'lagan bo'lsangiz, u tez orada tasdiqlanadi. Keyinroq tekshiring yoki do'kon bilan bog'laning.")}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <button onClick={recheck} className="inline-flex items-center gap-1 rounded-pill bg-ink px-4 py-2 text-[13px] font-medium text-white">
              <RefreshCw size={12} /> {t('client.checkAgain', 'Tekshirish')}
            </button>
            <button onClick={() => nav(`/${locale}/me/installments/${id}`)}
                    className="inline-flex items-center gap-1 rounded-pill border border-line px-4 py-2 text-[13px] font-medium">
              {t('client.back', 'Orqaga')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Phase: waiting for provider
  if (paymentId && (status === null || status === 'pending')) {
    return (
      <div className="mx-auto w-full max-w-[420px]">
        <button onClick={() => nav(-1)} className="mb-2 -ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-2.5 text-[12px] text-muted hover:bg-ink/5 min-h-6">
          <ArrowLeft size={14} /> {t('client.back', 'Orqaga')}
        </button>
        <div role="status" aria-live="polite" className="rounded-card border border-line bg-surface p-6 text-center">
          <Loader2 className="mx-auto animate-spin text-accent" size={32} />
          <div className="mt-4 text-base font-semibold">{t('client.payingTitle', 'To\'lov amalga oshmoqda…')}</div>
          <p className="mt-1 text-[12px] text-muted">
            {t('client.payingBody', 'Wallet ilovasida to\'lovni tasdiqlang. So\'ng shu sahifa avtomatik yangilanadi.')}
          </p>
          <button
            onClick={refresh}
            className="mt-4 inline-flex items-center gap-1 rounded-pill border border-line bg-surface px-3 py-1.5 text-[12px] font-medium hover:bg-cream"
          >
            <RefreshCw size={12} /> {t('client.refresh', 'Yangilash')}
          </button>
        </div>
      </div>
    );
  }

  // Phase: terminal
  if (paymentId && status === 'approved') {
    return (
      <div className="mx-auto w-full max-w-[420px]">
        <div role="status" aria-live="polite" className="rounded-card border border-success/30 bg-success/10 p-6 text-center">
          <CheckCircle2 className="mx-auto text-success" size={40} />
          <div className="mt-3 text-base font-semibold">{t('client.paidTitle', 'To\'lov qabul qilindi')}</div>
          <p className="mt-1 text-[12px] text-ink-soft">
            {t('client.paidBody', 'Qarz qoldiq yangilandi. Chek yuklab olish uchun installment sahifasiga qayting.')}
          </p>
          <button
            onClick={() => nav(`/${locale}/me/installments/${id}`)}
            className="mt-4 inline-flex items-center gap-1 rounded-pill bg-ink px-4 py-2 text-[13px] font-medium text-white"
          >
            {t('client.back', 'Orqaga')} <ArrowRight size={12} />
          </button>
        </div>
      </div>
    );
  }
  if (paymentId && (status === 'rejected' || status === 'refunded')) {
    return (
      <div className="mx-auto w-full max-w-[420px]">
        <div role="alert" aria-live="assertive" className="rounded-card border border-danger/30 bg-danger/10 p-6 text-center">
          <div className="text-base font-semibold text-danger">{t('client.paymentFailed', 'To\'lov amalga oshmadi')}</div>
          {/* (#581) Map the raw provider status enum to friendly localized copy
              with a recovery hint — never show the raw enum to the customer. */}
          <p className="mt-1 text-[12px] text-ink-soft">
            {status === 'rejected' ? t('client.paymentRejected', "To'lov rad etildi — boshqa usul bilan urinib ko'ring yoki @MuddatoSupport bilan bog'laning")
              : status === 'refunded' ? t('client.paymentRefunded', "To'lov qaytarildi — boshqa usul bilan urinib ko'ring yoki @MuddatoSupport bilan bog'laning")
              : status}
          </p>
          <button
            onClick={() => { setPaymentId(null); setStatus(null); setParams({}, { replace: true }); }}
            className="mt-4 inline-flex items-center gap-1 rounded-pill border border-line px-4 py-2 text-[13px] font-medium"
          >
            {t('client.tryAgain', 'Qaytadan urinish')}
          </button>
        </div>
      </div>
    );
  }

  // Phase: method selector
  return (
    <div className="mx-auto w-full max-w-[420px]">
      <button onClick={() => nav(-1)} className="mb-2 -ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-2.5 text-[12px] text-muted hover:bg-ink/5 min-h-6">
        <ArrowLeft size={14} /> {t('client.back', 'Orqaga')}
      </button>

      {/* Summary row */}
      <header className="flex items-start gap-3">
        {i.tenant.logo
          ? <img src={i.tenant.logo} alt="" className="h-10 w-10 rounded-xl object-cover" />
          : <div className="grid h-10 w-10 place-items-center rounded-xl bg-cream"><ShoppingBag size={16} className="text-ink-soft" /></div>}
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{i.tenant.name}</div>
          <div className="font-mono text-[11px] text-muted">{i.contract_number ?? i.id.slice(0, 8)}</div>
        </div>
      </header>

      {/* Amount input */}
      <div className="mt-5 rounded-card bg-accent text-white p-5">
        <label htmlFor="pay-amount" className="kicker block text-white/70">{t('client.amount', 'Summa')}</label>
        <div className="mt-1 flex items-baseline gap-2">
          <input
            id="pay-amount"
            aria-label={t('client.amount', 'Summa')}
            inputMode="numeric"
            value={amount ? formatMoney(Number(amount)) : ''}
            onChange={(e) => {
              const d = e.target.value.replace(/\D/g, '').slice(0, 12);
              const n = d ? Number(d) : 0;
              // Clamp to the remaining balance (and the global cap) — never overpay.
              const capped = Math.min(n, remaining || MONEY_MAX, MONEY_MAX);
              setAmount(d ? String(capped) : '');
            }}
            className="w-full bg-transparent text-[36px] font-semibold tabular-nums leading-none outline-none"
          />
          <span className="text-base">{t('billing.currency')}</span>
        </div>
        <div className="mt-2 text-[12px] text-white/85">
          {t('client.monthlyAmountHint', 'Oylik to\'lov:')} <b>{money(i.monthly_amount)}</b>
          {' · '}
          {t('client.remaining', 'Qarz qoldiq')}: <b>{money(i.remaining)}</b>
        </div>
        {/* Quick-pick: monthly / full payoff — avoids hand-typing the amount. */}
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => setAmount(String(i.monthly_amount))}
                  className={`inline-flex items-center justify-center min-h-6 rounded-pill px-3 py-1.5 text-[12px] font-medium transition ${amount === String(i.monthly_amount) ? 'bg-white text-ink' : 'bg-white/15 text-white hover:bg-white/25'}`}>
            {t('client.amountMonthly', 'Oylik')}
          </button>
          <button type="button" onClick={() => setAmount(String(i.remaining))}
                  className={`inline-flex items-center justify-center min-h-6 rounded-pill px-3 py-1.5 text-[12px] font-medium transition ${amount === String(i.remaining) ? 'bg-white text-ink' : 'bg-white/15 text-white hover:bg-white/25'}`}>
            {t('client.amountFull', 'To‘liq')}
          </button>
        </div>
      </div>

      {/* Methods */}
      <div className="mt-5 space-y-2">
        <div className="kicker mb-2">{t('client.method', 'To\'lov turini tanlang')}</div>
        {methodsErr && <div role="alert" aria-live="assertive" className="text-[12px] text-danger">{methodsErr}</div>}
        {!methods && !methodsErr && <Loader2 className="animate-spin text-accent" size={16} />}
        {methods?.map((m) => (
          <button
            key={m.method}
            onClick={() => setChosen(m.method)}
            className={`flex w-full items-center justify-between rounded-card border px-4 py-3 text-left transition ${
              chosen === m.method
                ? 'border-accent bg-[color:var(--c-accent-soft)]'
                : 'border-line bg-surface hover:bg-cream/40'
            }`}
          >
            <div className="flex items-center gap-3">
              {m.method === 'click' && <CreditCard size={20} className="text-accent" />}
              {m.method === 'payme' && <CreditCard size={20} className="text-accent" />}
              {m.method === 'cash' && <Banknote size={20} className="text-ink-soft" />}
              <div>
                <div className="font-semibold">{m.label}</div>
                <div className="text-[11px] text-muted">
                  {m.online
                    ? t('client.methodOnlineHint', 'Wallet ilovasida avtomatik')
                    : t('client.methodCashHint', 'Chek foto yuborish kerak')}
                </div>
              </div>
            </div>
            {chosen === m.method && <CheckCircle2 size={18} className="text-accent" />}
          </button>
        ))}
        {/* (#369) Show where/how to pay as soon as the cash path is chosen. */}
        {chosen === 'cash' && cardInstructions && (
          <div className="mt-3">
            <CardInstructions text={cardInstructions} />
          </div>
        )}
      </div>

      {overRemaining && (
        <p className="mt-3 text-[12px] text-danger">
          {t('client.overRemaining', { amount: money(remaining), defaultValue: `Maksimal: ${money(remaining)} ${t('billing.currency')}` })}
        </p>
      )}

      {/* Sticky pay CTA. (#361) /pay is a subpage where MobileBottomNav renders
          null, so the old 64px nav offset left a phantom empty band — sit flush
          above the safe-area instead. When the soft keyboard is open the visual
          viewport shrinks; drop to bottom:0 so the CTA lifts above the keypad and
          stays tappable while the amount field is focused. */}
      <div
        className="sticky z-10 mt-6 -mx-4 border-t border-line bg-cream/95 px-4 py-3 backdrop-blur"
        style={{ bottom: keyboardOpen ? 0 : 'env(safe-area-inset-bottom)' }}
      >
        <button
          disabled={!chosen || initiating || amountNum <= 0 || overRemaining}
          onClick={onInitiate}
          className="flex w-full items-center justify-center gap-2 rounded-pill bg-ink px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {initiating && <Loader2 size={14} className="animate-spin" />}
          {t('client.payNow', 'Hozir to\'lash')}
        </button>
      </div>
    </div>
  );
}
