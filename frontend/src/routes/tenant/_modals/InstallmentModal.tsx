import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Layers, Loader2, Plus, ScanLine, Trash2, UserPlus } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { DatePicker } from '@/components/ui/DatePicker';
import { Button } from '@/components/ui/Button';
import {
  useTenantCustomers, useTenantProducts, useTenantGuarantors,
  checkImei, useRiskScore, type ImeiCheckResult,
} from '@/lib/queries';
import { RiskBadgeView } from '@/components/RiskBadge';
import {
  useCreateInstallment, useCreateGuarantor, useCreateCustomer,
  type InstallmentItemWrite, type GuarantorWrite,
} from '@/lib/mutations';
import { PhoneInput, MoneyInput } from '@/components/ui/FormFields';
import { phoneOrEmpty } from '@/lib/phone';
import { money } from '@/lib/format';
import { canScanQr, scanQr } from '@/lib/telegram';
import { ProductPickerModal, type PickedProduct } from './ProductPickerModal';

interface Props { open: boolean; onClose: () => void }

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
export function InstallmentModal({ open, onClose }: Props) {
  const { t } = useTranslation();
  const [customerDebouncedQ, setCustomerDebouncedQ] = useState('');
  const customers  = useTenantCustomers(customerDebouncedQ ? { q: customerDebouncedQ } : undefined);
  const products   = useTenantProducts();
  const guarantors = useTenantGuarantors();
  const create     = useCreateInstallment();
  const createGuarantor = useCreateGuarantor();
  const createCustomer  = useCreateCustomer();

  const [customerId,  setCustomerId]  = useState('');
  const [newC,        setNewC]        = useState<{ full_name: string; phone: string } | null>(null);
  const [months,      setMonths]      = useState(6);
  const [down,        setDown]        = useState(0);
  const [interest,    setInterest]    = useState<string>('');     // empty → unset
  const [startDate,   setStartDate]   = useState<string>('');     // empty → today
  const [items,       setItems]       = useState<DraftItem[]>([newRow()]);
  const [notes,       setNotes]       = useState('');
  const [pickerFor,   setPickerFor]   = useState<string | null>(null); // key of row
  const [err,         setErr]         = useState<string | null>(null);
  const [customerQ,   setCustomerQ]   = useState('');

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
    setCustomerId(''); setMonths(6); setDown(0); setInterest(''); setStartDate('');
    setItems([newRow()]); setNotes(''); setErr(null); setPickerFor(null); setCustomerQ('');
    setCustomerDebouncedQ(''); setNewC(null);
    setGuarantorIds([]); setGuarantorQ(''); setNewG(null);
    setImeiWarn({}); setImeiModal(null);
  }, [open]);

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
      setGuarantorIds((arr) => [...arr, created.id]);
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

  const total     = items.reduce((s, it) => s + it.qty * it.unit_price, 0);
  const principal = Math.max(0, total - down);
  const monthly   = months > 0 ? Math.round(principal / months) : 0;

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
      unit_price: p.suggested_price || 0,
    });
  };

  const onPickFromMyProducts = (key: string, productId: string) => {
    const p = products.data?.items.find((x) => x.id === productId);
    if (!p) return;
    patchItem(key, {
      product_id: p.id,
      catalog_model_id: p.catalog_model_id,
      product_name: p.name_uz,
      unit_price: p.base_price,
    });
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!customerId) { setErr(t('installments.errCustomerRequired')); return; }
    const validItems = items.filter((it) => it.product_name.trim() && it.unit_price > 0 && it.qty > 0);
    if (validItems.length === 0) { setErr(t('installments.errItemRequired')); return; }
    if (principal <= 0) { setErr(t('installments.errPrincipalTooLow')); return; }

    const payload = {
      customer_id:  customerId,
      months,
      down_payment: down,
      interest_rate: interest === '' ? null : Number(interest) / 100,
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
      await create.mutateAsync(payload);
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      setErr(e.response?.data?.detail ?? e.message ?? 'failed');
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={t('installments.create')}
        subtitle={t('installments.modalSub')}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="md" onClick={onClose} disabled={create.isPending}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" size="md" onClick={onSubmit} disabled={create.isPending}>
              {create.isPending && <Loader2 size={14} className="animate-spin" />}
              {t('common.save')}
            </Button>
          </>
        }
      >
        <form onSubmit={onSubmit} className="space-y-6">
          {/* CUSTOMER */}
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-[11px] uppercase tracking-wider text-muted">
                1. {t('installments.customer')}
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
                {visibleCustomers.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-cream">
                      <input
                        type="radio"
                        name="customer"
                        checked={customerId === c.id}
                        onChange={() => setCustomerId(c.id)}
                      />
                      <span className="flex-1 truncate">
                        <span className="font-medium">{c.full_name}</span>
                        <span className="ml-2 text-[12px] text-ink-soft">{c.phone}</span>
                      </span>
                    </label>
                  </li>
                ))}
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

          {/* ITEMS */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] uppercase tracking-wider text-muted">
                2. {t('installments.items')}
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
                              className="grid h-7 w-7 place-items-center rounded-lg text-danger hover:bg-[color:var(--c-danger-soft)]">
                        <Trash2 size={12} />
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
                        {(products.data?.items.length ?? 0) > 0 && (
                          <Select
                            className="rounded-pill border border-line bg-white px-3 py-1 text-[12px]"
                            value={it.product_id ?? ''}
                            onChange={(v) => v && onPickFromMyProducts(it.key, v)}
                            placeholder={t('installments.pickFromMyProducts')}
                            options={(products.data?.items ?? []).map((p) => ({ value: p.id, label: p.name_uz }))}
                          />
                        )}
                      </div>
                      <input
                        className={inputCls}
                        placeholder={t('installments.itemNamePh')}
                        value={it.product_name}
                        onChange={(e) => patchItem(it.key, { product_name: e.target.value })}
                      />
                      {it.variant_label && (
                        <div className="mt-1 text-[11px] text-muted">{it.variant_label}</div>
                      )}
                    </div>
                    <Field label={t('installments.qty')}>
                      <input type="number" min={1} className={inputCls}
                             value={it.qty}
                             onChange={(e) => patchItem(it.key, { qty: Math.max(1, Number(e.target.value || 0)) })} />
                    </Field>
                  </div>

                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <Field label={t('installments.unitPrice')} hint="UZS">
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
                </div>
              ))}
            </div>
          </section>

          {/* GUARANTORS (KAFIL) */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] uppercase tracking-wider text-muted">
                3. {t('installments.guarantors', 'Kafillar')}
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
                <input className={inputCls} placeholder="+998901234567"
                       value={newG.phone}
                       onChange={(e) => setNewG({ ...newG, phone: e.target.value })} />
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

          {/* TERMS */}
          <section>
            <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">
              4. {t('installments.terms')}
            </div>
            <div className="grid gap-3 md:grid-cols-4">
              <Field label={t('installments.months')} required>
                <input type="number" min={1} max={60} className={inputCls}
                       value={months}
                       onChange={(e) => setMonths(Math.max(1, Math.min(60, Number(e.target.value || 6))))} />
              </Field>
              <Field label={t('installments.downPayment')} hint="UZS">
                <MoneyInput value={down} onChange={setDown} />
              </Field>
              <Field label={t('installments.interestPct')} hint="%">
                <input type="number" min={0} max={1000} step={0.1} className={inputCls}
                       value={interest}
                       onChange={(e) => {
                         const n = Number(e.target.value);
                         if (e.target.value === '') setInterest('');
                         else if (!isNaN(n)) setInterest(String(Math.max(0, Math.min(1000, n))));
                       }} />
              </Field>
              <Field label={t('installments.startDate')}>
                <DatePicker value={startDate} onChange={(iso) => setStartDate(iso)} />
              </Field>
            </div>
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
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-white/55">{label}</div>
      <div className={`mt-1 tabular-nums ${highlight ? 'text-[22px] font-semibold text-accent' : 'text-[16px] font-medium'}`}>
        {money(value)} <span className="text-[11px] font-normal opacity-70">UZS</span>
      </div>
    </div>
  );
}
