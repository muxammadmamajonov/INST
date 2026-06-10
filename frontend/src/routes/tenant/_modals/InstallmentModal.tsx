import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Layers, Loader2, Plus, ScanLine, Trash2, UserPlus } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { DatePicker } from '@/components/ui/DatePicker';
import { Button } from '@/components/ui/Button';
import {
  useTenantCustomers, useTenantGuarantors, useTenantSettings,
  checkImei, useRiskScore, type ImeiCheckResult, type InstallmentDetail,
} from '@/lib/queries';
import { computeSchedule, type CalcFormula } from '@/lib/calc';
import { Select } from '@/components/ui/Select';
import { RiskBadgeView } from '@/components/RiskBadge';
import {
  useCreateInstallment, useCreateGuarantor, useCreateCustomer, useReplaceInstallment,
  type InstallmentItemWrite, type GuarantorWrite,
} from '@/lib/mutations';
import { PhoneInput, MoneyInput } from '@/components/ui/FormFields';
import { phoneOrEmpty } from '@/lib/phone';
import { money } from '@/lib/format';
import { confirmDialog, toast } from '@/lib/feedback';
import { cn } from '@/lib/cn';
import { canScanQr, scanQr } from '@/lib/telegram';
import { ProductPickerModal, type PickedProduct } from './ProductPickerModal';

interface Props { open: boolean; onClose: () => void; editing?: InstallmentDetail | null }

interface DraftItem {
  key:                 string;          // local row id for React
  product_id?:         string | null;
  catalog_model_id?:   string | null;
  product_name:        string;
  variant_label?:      string;
  serial_number?:      string;
  qty:                 number;
  unit_price:          number;
}

const newRow = (): DraftItem => ({
  key: crypto.randomUUID(),
  product_name: '',
  qty: 1,
  unit_price: 0,
});

/**
 * Create-installment wizard.
 *
 * Anatomy:
 *   1. Customer picker        — typeahead over existing tenant customers
 *   2. Items list             — repeatable rows; each row picks from
 *      tenant products OR from the global catalog OR free-text
 *   3. Terms                  — months + down payment + (optional) interest
 *   4. Live calc footer       — total, principal, monthly
 *
 * On submit we POST the InstallmentWrite shape the backend expects; the
 * server generates the MDD-YYYY-NNNNNN contract number and the per-month
 * monthly_amount.
 */
export function InstallmentModal({ open, onClose, editing }: Props) {
  const { t } = useTranslation();
  const isEdit = !!editing;
  const [customerDebouncedQ, setCustomerDebouncedQ] = useState('');
  const customers  = useTenantCustomers(customerDebouncedQ ? { q: customerDebouncedQ } : undefined);
  const guarantors = useTenantGuarantors();
  const create     = useCreateInstallment();
  const replace    = useReplaceInstallment();
  const createGuarantor = useCreateGuarantor();
  const createCustomer  = useCreateCustomer();

  const [step,        setStep]        = useState(0);
  const [customerId,  setCustomerId]  = useState('');
  const [newC,        setNewC]        = useState<{ full_name: string; phone: string } | null>(null);
  const [months,      setMonths]      = useState(6);
  const [down,        setDown]        = useState(0);
  const [interest,    setInterest]    = useState<string>('');     // empty → unset
  // Financing model — initialised from the tenant's defaults once settings load.
  const [calcFormula, setCalcFormula] = useState<CalcFormula>('none');
  const [markup,      setMarkup]      = useState<string>('');     // percent, empty → use default
  const [calcTouched, setCalcTouched] = useState(false);
  const [startDate,   setStartDate]   = useState<string>('');     // empty → today
  const [items,       setItems]       = useState<DraftItem[]>([newRow()]);
  const [notes,       setNotes]       = useState('');
  const [pickerFor,   setPickerFor]   = useState<string | null>(null); // key of row
  const [err,         setErr]         = useState<string | null>(null);
  const [customerQ,   setCustomerQ]   = useState('');

  // Tenant calc defaults (formula, markup %, max months, min down %).
  const settings = useTenantSettings();
  const calcCfg = settings.data?.calc;

  // Seed formula/markup from tenant defaults once, until the user edits them.
  // Skipped entirely when editing — an existing contract carries its own
  // financing model (rehydrated below); re-seeding would silently re-amortize it.
  useEffect(() => {
    if (!open || calcTouched || !calcCfg || editing) return;
    setCalcFormula(calcCfg.default_calc_formula);
    if (calcCfg.default_markup_pct) setMarkup(String(calcCfg.default_markup_pct));
  }, [open, calcCfg, calcTouched, editing]);

  // Non-blocking risk warning for the selected customer.
  const risk = useRiskScore(customerId || undefined);

  // Guarantors (kafil)
  const [guarantorIds, setGuarantorIds] = useState<string[]>([]);
  const [guarantorQ,    setGuarantorQ]   = useState('');
  const [newG,          setNewG]         = useState<GuarantorWrite | null>(null);

  // IMEI/serial duplicate warnings, keyed by row key.
  const [imeiWarn,    setImeiWarn]    = useState<Record<string, ImeiCheckResult>>({});
  const [imeiModal,   setImeiModal]   = useState<ImeiCheckResult | null>(null);

  useEffect(() => {
    if (open) return;
    // reset on close
    setStep(0);
    setCustomerId(''); setMonths(6); setDown(0); setInterest(''); setStartDate('');
    setCalcFormula('none'); setMarkup(''); setCalcTouched(false);
    setItems([newRow()]); setNotes(''); setErr(null); setPickerFor(null); setCustomerQ('');
    setCustomerDebouncedQ(''); setNewC(null);
    setGuarantorIds([]); setGuarantorQ(''); setNewG(null);
    setImeiWarn({}); setImeiModal(null);
  }, [open]);

  // Prefill when editing an existing (not-yet-paid) installment.
  useEffect(() => {
    if (!open || !editing) return;
    setStep(0);
    setCustomerId(editing.customer_id);
    setMonths(editing.months);
    setDown(editing.down_payment);
    // Rehydrate the contract's real financing model (interest_rate is stored as
    // a fraction; the UI field is a monthly %, so ×100). calcTouched=true keeps
    // the tenant-default seeding effect from clobbering these.
    setCalcFormula(editing.calc_formula ?? 'none');
    setMarkup(editing.markup_pct != null ? String(editing.markup_pct) : '');
    setInterest(editing.interest_rate != null ? String(Number((editing.interest_rate * 100).toFixed(4))) : '');
    setCalcTouched(true);
    setStartDate(editing.start_date ?? '');
    setItems(editing.items.length
      ? editing.items.map((it) => ({
          key: crypto.randomUUID(),
          product_id: it.product_id ?? null,
          catalog_model_id: it.catalog_model_id ?? null,
          product_name: it.product_name_snapshot,
          variant_label: it.variant_label ?? undefined,
          serial_number: it.serial_number ?? undefined,
          qty: it.qty, unit_price: it.unit_price,
        }))
      : [newRow()]);
    setGuarantorIds(editing.guarantors.map((g) => g.id));
    setNotes('');
  }, [open, editing]);

  const visibleGuarantors = useMemo(() => {
    const all = guarantors.data?.items ?? [];
    if (!guarantorQ) return all.slice(0, 50);
    const q = guarantorQ.toLowerCase();
    return all.filter((g) =>
      g.full_name.toLowerCase().includes(q) || g.phone.includes(q),
    ).slice(0, 50);
  }, [guarantors.data, guarantorQ]);

  const toggleGuarantor = (id: string) =>
    setGuarantorIds((arr) => arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  const runImeiCheck = async (key: string, serial: string) => {
    const s = serial.trim();
    if (!s) { setImeiWarn((m) => { const n = { ...m }; delete n[key]; return n; }); return; }
    try {
      const res = await checkImei(s);
      if (res.in_tenant || res.cross_tenant_count > 0) {
        setImeiWarn((m) => ({ ...m, [key]: res }));
        setImeiModal(res);
      } else {
        setImeiWarn((m) => { const n = { ...m }; delete n[key]; return n; });
      }
    } catch { /* network — fail open, no warning */ }
  };

  const scanSerial = async (key: string) => {
    const code = await scanQr(t('installments.scanImeiPrompt', 'IMEI / shtrix-kodni skanerlang') ?? '');
    if (code) {
      patchItem(key, { serial_number: code });
      void runImeiCheck(key, code);
    }
  };

  const addNewGuarantor = async () => {
    if (!newG || !newG.full_name.trim() || !newG.phone.trim()) return;
    try {
      const created = await createGuarantor.mutateAsync(newG);
      setGuarantorIds((arr) => arr.includes(created.id) ? arr : [...arr, created.id]);
      setNewG(null);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      setErr(e.response?.data?.detail ?? e.message ?? 'failed');
    }
  };

  const addNewCustomer = async () => {
    if (!newC || !newC.full_name.trim() || !newC.phone.trim()) return;
    try {
      const created = await createCustomer.mutateAsync({
        full_name: newC.full_name.trim(),
        phone: phoneOrEmpty(newC.phone),
      });
      const id = (created as { id: string }).id;
      setCustomerId(id);
      setNewC(null);
      setCustomerQ('');
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      setErr(e.response?.data?.detail ?? e.message ?? 'failed');
    }
  };

  // Debounce the typeahead into a server-side search (`q`) so the picker works
  // past the old 50-row client cap.
  useEffect(() => {
    const id = setTimeout(() => setCustomerDebouncedQ(customerQ.trim()), 250);
    return () => clearTimeout(id);
  }, [customerQ]);
  const visibleCustomers = customers.data?.items ?? [];

  const goodsTotal = items.reduce((s, it) => s + it.qty * it.unit_price, 0);
  const interestRate = interest === '' ? 0 : Number(interest) / 100;
  const markupPct = markup === '' ? 0 : Number(markup);
  // Live preview that matches what the backend will charge (markup/interest applied).
  const calc = computeSchedule({
    goodsTotal, downPayment: down, months,
    formula: calcFormula, markupPct, interestRate,
  });
  const total     = calc.total;
  const principal = calc.principal;
  const monthly   = calc.monthly;
  const maxMonths = calcCfg?.default_max_months ?? 60;
  const minDownPct = calcCfg?.default_min_down_pct ?? 0;
  const minDown = Math.round((goodsTotal * minDownPct) / 100);
  const downTooLow = minDownPct > 0 && down < minDown;

  // ── Unsaved-changes guard ──────────────────────────────────────────────────
  // Signature of the editable draft, compared against a baseline captured just
  // AFTER open (i.e. after the reset/prefill effects apply), so closing a dirty
  // wizard via Esc / backdrop / Cancel prompts before discarding entered work.
  const draftSig = JSON.stringify({
    customerId, months, down, interest, calcFormula, markup, startDate, notes, guarantorIds,
    items: items.map((i) => [i.product_name, i.qty, i.unit_price, i.serial_number ?? '', i.catalog_model_id ?? '', i.variant_label ?? '']),
  });
  const baselineSig = useRef('');
  const [armBaseline, setArmBaseline] = useState(0);
  useEffect(() => { if (open) setArmBaseline((n) => n + 1); }, [open]);
  // Captures the baseline on the render AFTER reset/prefill have applied.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && armBaseline) baselineSig.current = draftSig; }, [armBaseline]);
  const requestClose = async () => {
    if (open && baselineSig.current && draftSig !== baselineSig.current) {
      const ok = await confirmDialog({
        title: t('installments.discardTitle', { defaultValue: "Saqlanmagan o'zgarishlar" }),
        message: t('installments.discardMsg', { defaultValue: "Kiritilgan ma'lumotlar saqlanmaydi. Yopilsinmi?" }),
        confirmLabel: t('common.discardClose', { defaultValue: 'Yopish' }),
        cancelLabel: t('common.keepEditing', { defaultValue: 'Davom ettirish' }),
        danger: true,
      });
      if (!ok) return;
    }
    onClose();
  };

  const patchItem = (key: string, patch: Partial<DraftItem>) =>
    setItems((arr) => arr.map((it) => it.key === key ? { ...it, ...patch } : it));

  const addRow    = () => setItems((arr) => [...arr, newRow()]);
  const removeRow = (key: string) => setItems((arr) => arr.length > 1 ? arr.filter((it) => it.key !== key) : arr);

  const onPickFromCatalog = (p: PickedProduct) => {
    if (!pickerFor) return;
    patchItem(pickerFor, {
      catalog_model_id: p.catalog_model_id,
      product_id: null,
      product_name: `${p.brand_name} ${p.model_name}`.trim(),
      variant_label: p.variant_label,
      unit_price: 0,
    });
  };

  const onSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr(null);
    if (!customerId) { setStep(0); setErr(t('installments.errCustomerRequired')); return; }
    const validItems = items.filter((it) => it.product_name.trim() && it.unit_price > 0 && it.qty > 0);
    if (validItems.length === 0) { setErr(t('installments.errItemRequired')); return; }
    // Down payment must leave something to finance (mirrors backend
    // calc.py:down_payment_too_high) — caught inline before the generic check
    // so the owner gets a specific message on the Terms step, not a raw 400.
    if (down >= goodsTotal) {
      setStep(3);
      setErr(t('installments.errDownTooHigh', { defaultValue: "Boshlang'ich to'lov tovar narxidan kam bo'lishi kerak" }));
      return;
    }
    // Interest-bearing formulas need a rate, else they silently degrade to 0%.
    if ((calcFormula === 'annuity' || calcFormula === 'differentiated') && (interest === '' || Number(interest) <= 0)) {
      setStep(3);
      setErr(t('installments.errInterestRequired', { defaultValue: 'Bu hisoblash usuli uchun oylik foizni kiriting' }));
      return;
    }
    if (principal <= 0) { setErr(t('installments.errPrincipalTooLow')); return; }
    if (downTooLow) {
      setStep(3);
      setErr(t('installments.errDownTooLow', {
        amount: money(minDown), pct: minDownPct,
        defaultValue: `Boshlang'ich to'lov kamida ${money(minDown)} so'm (${minDownPct}%) bo'lishi kerak`,
      }));
      return;
    }

    const payload = {
      customer_id:  customerId,
      months,
      down_payment: down,
      interest_rate: interest === '' ? null : Number(interest) / 100,
      calc_formula:  calcFormula,
      markup_pct:    calcFormula === 'markup' ? (markup === '' ? null : Number(markup)) : null,
      start_date:   startDate || null,
      notes:        notes || null,
      guarantor_ids: guarantorIds,
      items: validItems.map<InstallmentItemWrite>((it) => ({
        product_id:            it.product_id ?? null,
        catalog_model_id:      it.catalog_model_id ?? null,
        product_name_snapshot: it.product_name.trim(),
        variant_label:         it.variant_label ?? null,
        serial_number:         it.serial_number ?? null,
        qty:                   it.qty,
        unit_price:            it.unit_price,
      })),
    };

    try {
      if (isEdit && editing) {
        await replace.mutateAsync({ id: editing.id, body: payload });
        toast.success(t('installments.toastUpdated', { defaultValue: 'Shartnoma yangilandi' }));
      } else {
        // A soft overage returns the contract with an `overage` note; surface it.
        const created = await create.mutateAsync(payload) as { overage?: { extra_message?: string }; contract_number?: string | null };
        if (created?.overage?.extra_message) toast.info(created.overage.extra_message);
        // (#516) Explicit success confirmation surfacing the generated contract no
        // (the normal path was previously silent before this irreversible write).
        toast.success(created?.contract_number
          ? t('installments.toastCreated', { no: created.contract_number, defaultValue: 'Shartnoma yaratildi · {{no}}' })
          : t('installments.toastCreatedPlain', { defaultValue: 'Shartnoma yaratildi' }));
      }
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string | { message?: string } } }; message?: string };
      const detail = e.response?.data?.detail;
      // Backend gates new contracts on the customer having joined via Telegram.
      if (detail === 'customer_not_joined') {
        setStep(0);
        setErr(t('installments.customerNotJoined', { defaultValue: "Telegram orqali ulanmagan — bo'lib to'lash ochib bo'lmaydi" }));
        return;
      }
      // A hard plan limit returns a structured detail with a clear uz message.
      setErr(typeof detail === 'object' ? (detail?.message ?? 'failed') : (detail ?? e.message ?? 'failed'));
    }
  };

  const STEP_COUNT = 4;
  const STEP_LABELS = [
    t('installments.customer'), t('installments.items'),
    t('installments.guarantors', 'Kafillar'), t('installments.terms'),
  ];
  const stepValid = step === 0 ? !!customerId
    : step === 1 ? items.some((it) => it.product_name.trim() && it.unit_price > 0 && it.qty > 0)
    : true;
  const busy = create.isPending || replace.isPending;
  const goNext = () => { if (step < STEP_COUNT - 1) setStep((s) => s + 1); else void onSubmit(); };
  const goBack = () => { if (step === 0) void requestClose(); else setStep((s) => s - 1); };

  return (
    <>
      <Modal
        open={open}
        onClose={requestClose}
        title={isEdit ? t('installments.edit', 'Shartnomani tahrirlash') : t('installments.create')}
        subtitle={`${step + 1}/${STEP_COUNT} · ${STEP_LABELS[step]}`}
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            <div className="text-left">
              <div className="text-[10px] uppercase tracking-wider text-muted">{t('installments.monthly')}</div>
              <div className="font-mono text-sm font-semibold tabular-nums">{money(monthly)} {t('billing.currency')}</div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="md" onClick={goBack} disabled={busy}>
                {step === 0 ? t('common.cancel') : t('common.back', 'Orqaga')}
              </Button>
              <Button variant="primary" size="md" onClick={goNext} disabled={!stepValid || busy}>
                {busy && <Loader2 size={14} className="animate-spin" />}
                {step < STEP_COUNT - 1 ? t('common.next', 'Keyingisi') : t('common.save')}
              </Button>
            </div>
          </div>
        }
      >
        {/* progress dots */}
        <div className="mb-5 flex gap-1.5">
          {Array.from({ length: STEP_COUNT }).map((_, i) => (
            <span key={i} className={cn('h-1.5 flex-1 rounded-full transition', i <= step ? 'bg-ink' : 'bg-line')} />
          ))}
        </div>
        {/* (#518) Implicit submit (Enter in a field) only ADVANCES steps — it must
            never fire the irreversible contract create on the final step. The
            commit is reachable solely via the explicit footer Save button (which
            lives outside this <form>, so it isn't an implicit-submit target). */}
        <form onSubmit={(e) => { e.preventDefault(); if (step < STEP_COUNT - 1) goNext(); }} className="space-y-6">
          {/* CUSTOMER */}
          {step === 0 && (
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-[11px] uppercase tracking-wider text-muted">
                {t('installments.customer')}
              </div>
              <button type="button"
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                      onClick={() => setNewC(newC ? null : { full_name: '', phone: '' })}>
                <UserPlus size={14} /> {t('installments.addCustomer', 'Yangi mijoz')}
              </button>
            </div>

            {/* Inline new-customer (walk-in) — name + phone is enough to sell. */}
            {newC && (
              <div className="mb-3 grid gap-2 rounded-xl border border-line bg-cream p-3 sm:grid-cols-2">
                <input className={inputCls} placeholder={t('join.fullName', 'F.I.Sh')}
                       value={newC.full_name}
                       onChange={(e) => setNewC({ ...newC, full_name: e.target.value })} />
                <PhoneInput value={newC.phone} onChange={(v) => setNewC({ ...newC, phone: v })} />
                <div className="flex gap-2 sm:col-span-2">
                  <Button variant="primary" size="sm" type="button"
                          onClick={() => void addNewCustomer()}
                          disabled={createCustomer.isPending || !newC.full_name.trim() || !newC.phone.trim()}>
                    {createCustomer.isPending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    {t('installments.createAndSelect', 'Qo‘shish va tanlash')}
                  </Button>
                  <Button variant="outline" size="sm" type="button" onClick={() => setNewC(null)}>
                    {t('common.cancel')}
                  </Button>
                </div>
              </div>
            )}

            <input
              value={customerQ}
              onChange={(e) => setCustomerQ(e.target.value)}
              placeholder={t('installments.customerSearchPh')}
              className={inputCls + ' mb-2'}
            />
            <div className="max-h-[180px] overflow-y-auto rounded-xl border border-line">
              {customers.isLoading && (
                <div className="px-3 py-6 text-center text-sm text-muted">{t('common.loading')}</div>
              )}
              {!customers.isLoading && visibleCustomers.length === 0 && (
                <div className="px-3 py-6 text-center text-sm text-muted">{t('installments.noCustomers')}</div>
              )}
              <ul className="divide-y divide-line">
                {visibleCustomers.map((c) => {
                  // New contracts are gated on the customer having joined via Telegram
                  // (mirrors the backend 409 `customer_not_joined`). Editing is exempt.
                  const notJoined = !isEdit && c.telegram_id == null;
                  return (
                  <li key={c.id}>
                    <label className={cn(
                      'flex items-center gap-3 px-3 py-2 text-sm',
                      notJoined ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-cream',
                    )}>
                      <input
                        type="radio"
                        name="customer"
                        disabled={notJoined}
                        checked={customerId === c.id}
                        onChange={() => setCustomerId(c.id)}
                      />
                      <span className="flex-1 truncate">
                        <span className="font-medium">{c.full_name}</span>
                        <span className="ml-2 text-[12px] text-ink-soft">{c.phone}</span>
                        {notJoined && (
                          <span className="mt-0.5 block text-[11px] text-muted">
                            {t('installments.customerNotJoined', { defaultValue: "Telegram orqali ulanmagan — bo'lib to'lash ochib bo'lmaydi" })}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                  );
                })}
              </ul>
            </div>

            {customerId && risk.data && risk.data.tier !== 'low' && (
              <div className="mt-3 flex items-start gap-3 rounded-xl border border-warn/30 bg-[color:var(--c-warn-soft)] px-4 py-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
                <div className="space-y-2">
                  <div className="text-sm font-medium text-ink">
                    {t('risk.installmentWarnTitle', 'Diqqat: bu mijozda xavf belgisi bor')}
                  </div>
                  <RiskBadgeView score={risk.data} />
                  <div className="text-[12px] text-ink-soft">
                    {t('risk.installmentWarnHint', 'Bu faqat ogohlantirish — qaror sizniki. Davom etishingiz mumkin.')}
                  </div>
                </div>
              </div>
            )}
          </section>
          )}

          {/* ITEMS */}
          {step === 1 && (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] uppercase tracking-wider text-muted">
                {t('installments.items')}
              </div>
              <Button variant="outline" size="sm" onClick={addRow} type="button">
                <Plus size={14} /> {t('installments.addItem')}
              </Button>
            </div>
            <div className="space-y-3">
              {items.map((it, idx) => (
                <div key={it.key} className="rounded-xl border border-line bg-cream p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[12px] text-muted">#{idx + 1}</span>
                    {items.length > 1 && (
                      <button type="button" onClick={() => removeRow(it.key)}
                              className="grid h-9 w-9 place-items-center rounded-lg text-danger hover:bg-[color:var(--c-danger-soft)]">
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>

                  <div className="grid gap-2 md:grid-cols-[1fr_120px]">
                    <div>
                      <div className="mb-1 flex flex-wrap gap-1.5">
                        <button type="button"
                                onClick={() => setPickerFor(it.key)}
                                className="inline-flex items-center gap-1 rounded-pill border border-line bg-white px-3 py-1 text-[12px] hover:border-ink/30">
                          <Layers size={12} /> {t('installments.pickFromCatalog')}
                        </button>
                      </div>
                      <input
                        className={inputCls}
                        placeholder={t('installments.itemNamePh')}
                        value={it.product_name}
                        // Hand-editing the name after a catalog pick detaches the
                        // catalog linkage so the snapshot can't contradict the
                        // model/variant it claims to be.
                        onChange={(e) => patchItem(it.key, it.catalog_model_id
                          ? { product_name: e.target.value, catalog_model_id: null, variant_label: undefined }
                          : { product_name: e.target.value })}
                      />
                      {it.variant_label && (
                        <div className="mt-1 text-[11px] text-muted">{it.variant_label}</div>
                      )}
                    </div>
                    <Field label={t('installments.qty')}>
                      <input type="text" inputMode="numeric" className={inputCls}
                             value={it.qty}
                             onChange={(e) => patchItem(it.key, { qty: Math.max(1, Number(e.target.value.replace(/\D/g, '') || 0)) })} />
                    </Field>
                  </div>

                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <Field label={t('installments.unitPrice')} hint={t('billing.currency')}>
                      <MoneyInput value={it.unit_price}
                                  onChange={(n) => patchItem(it.key, { unit_price: n })} />
                    </Field>
                    <Field label={t('installments.serial')} hint="IMEI / contract #">
                      <div className="flex gap-1.5">
                        <input className={inputCls}
                               value={it.serial_number ?? ''}
                               onChange={(e) => patchItem(it.key, { serial_number: e.target.value })}
                               onBlur={(e) => void runImeiCheck(it.key, e.target.value)} />
                        {canScanQr() && (
                          <button type="button" onClick={() => void scanSerial(it.key)}
                                  title={t('installments.scan', 'Skanerlash') ?? ''}
                                  className="grid w-10 shrink-0 place-items-center rounded-xl border border-line bg-white hover:border-ink/30">
                            <ScanLine size={16} />
                          </button>
                        )}
                      </div>
                      {imeiWarn[it.key] && (
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-danger">
                          <AlertTriangle size={12} />
                          {imeiWarn[it.key].in_tenant
                            ? t('installments.imeiDupHere', 'Bu IMEI sizda allaqachon sotilgan')
                            : t('installments.imeiDupCross', { count: imeiWarn[it.key].cross_tenant_count,
                                defaultValue: 'Bu IMEI boshqa do\'kon(lar)da sotilgan' })}
                        </div>
                      )}
                    </Field>
                  </div>

                  {/* (#524) Per-row subtotal so each line can be sanity-checked. */}
                  {it.unit_price > 0 && (
                    <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-[12px]">
                      <span className="tabular-nums text-muted">{it.qty} × {money(it.unit_price)}</span>
                      <span className="font-semibold tabular-nums">{money(it.qty * it.unit_price)} {t('billing.currency')}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* (#524) Goods total on the Items step — previously visible only in
                the step-3 calc panel, so the sale amount couldn't be checked here. */}
            {goodsTotal > 0 && (
              <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-cream px-3 py-2.5 text-sm">
                <span className="text-muted">{t('installments.itemsTotal', 'Mahsulotlar jami')}</span>
                <span className="font-semibold tabular-nums">{money(goodsTotal)} {t('billing.currency')}</span>
              </div>
            )}
          </section>
          )}

          {/* GUARANTORS (KAFIL) */}
          {step === 2 && (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] uppercase tracking-wider text-muted">
                {t('installments.guarantors', 'Kafillar')}
                {guarantorIds.length > 0 && (
                  <span className="ml-2 rounded-pill bg-ink px-2 py-0.5 text-[10px] text-white">
                    {guarantorIds.length}
                  </span>
                )}
              </div>
              <Button variant="outline" size="sm" type="button"
                      onClick={() => setNewG({ full_name: '', phone: '', relationship: '' })}>
                <UserPlus size={14} /> {t('installments.addGuarantor', 'Yangi kafil')}
              </Button>
            </div>

            {newG && (
              <div className="mb-2 grid gap-2 rounded-xl border border-line bg-cream p-3 md:grid-cols-3">
                <input className={inputCls} placeholder={t('customers.fullName') ?? 'F.I.O'}
                       value={newG.full_name}
                       onChange={(e) => setNewG({ ...newG, full_name: e.target.value })} />
                <PhoneInput value={newG.phone} onChange={(v) => setNewG({ ...newG, phone: v })} />
                <input className={inputCls}
                       placeholder={t('installments.relationship', 'Kim bo\'ladi (aka, ota...)') ?? ''}
                       value={newG.relationship ?? ''}
                       onChange={(e) => setNewG({ ...newG, relationship: e.target.value })} />
                <div className="flex gap-2 md:col-span-3">
                  <Button variant="primary" size="sm" type="button"
                          onClick={() => void addNewGuarantor()} disabled={createGuarantor.isPending}>
                    {createGuarantor.isPending && <Loader2 size={14} className="animate-spin" />}
                    {t('common.save')}
                  </Button>
                  <Button variant="outline" size="sm" type="button" onClick={() => setNewG(null)}>
                    {t('common.cancel')}
                  </Button>
                </div>
              </div>
            )}

            <input
              value={guarantorQ}
              onChange={(e) => setGuarantorQ(e.target.value)}
              placeholder={t('installments.guarantorSearchPh', 'Kafil qidirish...') ?? ''}
              className={inputCls + ' mb-2'}
            />
            <div className="max-h-[160px] overflow-y-auto rounded-xl border border-line">
              {!guarantors.isLoading && visibleGuarantors.length === 0 && (
                <div className="px-3 py-5 text-center text-sm text-muted">
                  {t('installments.noGuarantors', 'Kafillar yo\'q — yangi qo\'shing yoki tashlab keting')}
                </div>
              )}
              <ul className="divide-y divide-line">
                {visibleGuarantors.map((g) => (
                  <li key={g.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-cream">
                      <input type="checkbox"
                             checked={guarantorIds.includes(g.id)}
                             onChange={() => toggleGuarantor(g.id)} />
                      <span className="flex-1 truncate">
                        <span className="font-medium">{g.full_name}</span>
                        <span className="ml-2 text-[12px] text-ink-soft">{g.phone}</span>
                        {g.relationship && <span className="ml-2 text-[11px] text-muted">· {g.relationship}</span>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          </section>
          )}

          {/* TERMS */}
          {step === 3 && (<>
          <section>
            <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">
              {t('installments.terms')}
            </div>
            <div className="grid gap-3 md:grid-cols-4">
              <Field label={t('installments.months')} required
                     hint={t('installments.maxMonthsHint', { max: maxMonths, defaultValue: `Maks. ${maxMonths} oy` })}>
                <input type="text" inputMode="numeric" className={inputCls}
                       value={months}
                       onChange={(e) => setMonths(Math.max(1, Math.min(maxMonths, Number(e.target.value.replace(/\D/g, '') || 6))))} />
              </Field>
              {/* (#520) With a tenant min-down rule the field is functionally
                  mandatory: mark it required and surface the threshold in the
                  hint up-front instead of only erroring after a violation. */}
              <Field label={t('installments.downPayment')} required={minDownPct > 0}
                     hint={minDownPct > 0
                       ? t('installments.minDownHint', { amount: money(minDown), pct: minDownPct, defaultValue: `Kamida ${money(minDown)} (${minDownPct}%)` })
                       : t('billing.currency')}
                     error={downTooLow ? t('installments.errDownTooLow', { amount: money(minDown), pct: minDownPct, defaultValue: `Kamida ${money(minDown)} (${minDownPct}%)` }) : undefined}>
                <MoneyInput value={down} onChange={setDown} />
              </Field>
              <Field label={t('installments.financingModel', 'Hisoblash usuli')}>
                <Select
                  value={calcFormula}
                  onChange={(v) => { setCalcTouched(true); setCalcFormula(v as CalcFormula); }}
                  options={[
                    { value: 'none',           label: t('installments.formula_none', "Ustamasiz (0%)") },
                    { value: 'markup',         label: t('installments.formula_markup', 'Ustama (%)') },
                    { value: 'annuity',        label: t('installments.formula_annuity', 'Annuitet (oylik %)') },
                    { value: 'differentiated', label: t('installments.formula_differentiated', 'Differensial (oylik %)') },
                  ]}
                />
              </Field>
              {calcFormula === 'markup' ? (
                <Field label={t('installments.markupPct', 'Ustama')} hint="%">
                  <input type="text" inputMode="decimal" className={inputCls}
                         value={markup}
                         onChange={(e) => {
                           setCalcTouched(true);
                           // (#526) text+decimal keypad: keep valid partials like "0."
                           // while typing; reject extra dots; clamp only the ceiling.
                           const raw = e.target.value.replace(/[^\d.]/g, '');
                           if (raw === '') { setMarkup(''); return; }
                           if (!/^\d*\.?\d*$/.test(raw)) return;
                           const n = Number(raw);
                           if (!isNaN(n)) setMarkup(n > 200 ? '200' : raw);
                         }} />
                </Field>
              ) : calcFormula === 'none' ? (
                <Field label={t('installments.startDate')}>
                  <DatePicker value={startDate} onChange={(iso) => setStartDate(iso)} />
                </Field>
              ) : (
                <Field label={t('installments.interestPct')} required hint={t('installments.monthlyPctHint', 'oylik %')}>
                  <input type="text" inputMode="decimal" className={inputCls}
                         value={interest}
                         onChange={(e) => {
                           setCalcTouched(true);
                           const raw = e.target.value.replace(/[^\d.]/g, '');
                           if (raw === '') { setInterest(''); return; }
                           if (!/^\d*\.?\d*$/.test(raw)) return;
                           const n = Number(raw);
                           if (!isNaN(n)) setInterest(n > 1000 ? '1000' : raw);
                         }} />
                </Field>
              )}
            </div>
            {calcFormula !== 'none' && (
              <div className="mt-3">
                <Field label={t('installments.startDate')}>
                  <DatePicker value={startDate} onChange={(iso) => setStartDate(iso)} />
                </Field>
              </div>
            )}
          </section>

          {/* NOTES */}
          <Field label={t('installments.notes')}>
            <textarea className={inputCls + ' min-h-[70px] resize-y py-2'}
                      value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          {/* LIVE CALC */}
          <section className="grid grid-cols-3 gap-3 rounded-xl bg-ink p-4 text-white">
            <Stat label={t('installments.total')}     value={total} />
            <Stat label={t('installments.principal')} value={principal} />
            <Stat label={t('installments.monthly')}   value={monthly} highlight />
          </section>
          </>)}

          {err && (
            <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
              {err}
            </div>
          )}
        </form>
      </Modal>

      <ProductPickerModal
        open={!!pickerFor}
        onClose={() => setPickerFor(null)}
        onPick={onPickFromCatalog}
      />

      <Modal
        open={!!imeiModal}
        onClose={() => setImeiModal(null)}
        title={t('installments.imeiWarnTitle', 'IMEI ogohlantirishi')}
        size="sm"
        footer={
          <Button variant="primary" size="md" onClick={() => setImeiModal(null)}>
            {t('common.understood', 'Tushundim')}
          </Button>
        }
      >
        {imeiModal && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-danger">
              <AlertTriangle size={18} />
              <span className="font-mono">{imeiModal.serial}</span>
            </div>
            {imeiModal.in_tenant && (
              <p>{t('installments.imeiDupHereLong',
                'Bu IMEI sizning do\'koningizda allaqachon sotilgan. Takror sotishdan oldin tekshiring.')}</p>
            )}
            {imeiModal.cross_tenant_count > 0 && (
              <p>{t('installments.imeiDupCrossLong', {
                count: imeiModal.cross_tenant_count,
                defaultValue: 'Bu IMEI boshqa do\'kon(lar)da sotilgan. Qurilma qayta sotilayotgan bo\'lishi mumkin.',
              })}</p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-white/55">{label}</div>
      <div className={`mt-1 tabular-nums ${highlight ? 'text-[22px] font-semibold text-accent' : 'text-[16px] font-medium'}`}>
        {money(value)} <span className="text-[11px] font-normal opacity-70">{t('billing.currency')}</span>
      </div>
    </div>
  );
}
