import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { useUpdatePlan } from '@/lib/mutations';
import type { PlanRow } from '@/lib/queries';

interface Props { open: boolean; onClose: () => void; plan: PlanRow | null }

export function EditPlanModal({ open, onClose, plan }: Props) {
  const [price, setPrice]       = useState('0');
  const [maxInst, setMaxInst]   = useState('');
  const [active, setActive]     = useState(true);
  const [nameUz, setNameUz]     = useState('');
  const [nameRu, setNameRu]     = useState('');
  const [botMode, setBotMode]   = useState<'shared' | 'tenant'>('shared');
  const [allowDomain, setAllowDomain] = useState(false);
  const [maxFields, setMaxFields]     = useState('0');
  const [maxStaff,  setMaxStaff]      = useState('1');
  const [broadcasts, setBroadcasts]   = useState('0');
  const [badge, setBadge]             = useState('');
  const [pricePerInst, setPricePerInst] = useState('');
  const [smsIncluded, setSmsIncluded] = useState('0');
  const [allowPdf, setAllowPdf]       = useState(false);
  const [allowApiKeys, setAllowApiKeys] = useState(false);
  const [allowWebhooks, setAllowWebhooks] = useState(false);
  const [commission, setCommission]   = useState(false);
  const [multiBranch, setMultiBranch] = useState(false);
  const [riskNetwork, setRiskNetwork] = useState(false);
  const [reportsAdv, setReportsAdv]   = useState(false);
  const m = useUpdatePlan();

  useEffect(() => {
    if (!plan) return;
    setPrice(String(plan.price_monthly));
    setMaxInst(plan.max_active_installments?.toString() ?? '');
    setActive(plan.is_active);
    setNameUz(plan.name_uz);
    setNameRu(plan.name_ru);
    setBotMode(plan.bot_mode ?? 'shared');
    setAllowDomain(plan.allow_custom_domain ?? false);
    setMaxFields(String(plan.max_custom_fields ?? 0));
    setMaxStaff(String(plan.max_staff ?? 1));
    setBroadcasts(String(plan.broadcasts_per_month ?? 0));
    setBadge(plan.badge ?? '');
    setPricePerInst(plan.price_per_installment != null ? String(plan.price_per_installment) : '');
    setSmsIncluded(String(plan.sms_included_per_month ?? 0));
    setAllowPdf(plan.allow_pdf_template_upload ?? false);
    setAllowApiKeys(plan.allow_api_keys ?? false);
    setAllowWebhooks(plan.allow_outbound_webhooks ?? false);
    setCommission(plan.commission_management ?? false);
    setMultiBranch(plan.multi_branch ?? false);
    setRiskNetwork(plan.risk_network_access ?? false);
    setReportsAdv(plan.reports_advanced ?? false);
  }, [plan]);

  if (!plan) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await m.mutateAsync({
      code: plan.code,
      body: {
        price_monthly:           Number(price),
        max_active_installments: maxInst ? Number(maxInst) : null,
        is_active:               active,
        name_uz: nameUz, name_ru: nameRu,
        bot_mode:                botMode,
        allow_custom_domain:     allowDomain,
        max_custom_fields:       Number(maxFields || 0),
        max_staff:               Number(maxStaff || 1),
        broadcasts_per_month:    Number(broadcasts || 0),
        badge:                   badge || null,
        price_per_installment:   pricePerInst ? Number(pricePerInst) : null,
        sms_included_per_month:  Number(smsIncluded || 0),
        allow_pdf_template_upload: allowPdf,
        allow_api_keys:          allowApiKeys,
        allow_outbound_webhooks: allowWebhooks,
        commission_management:   commission,
        multi_branch:            multiBranch,
        risk_network_access:     riskNetwork,
        reports_advanced:        reportsAdv,
      },
    });
    onClose();
  };

  const capToggles: Array<[string, boolean, (v: boolean) => void]> = [
    ['PDF shablon yuklash', allowPdf, setAllowPdf],
    ['API kalitlar', allowApiKeys, setAllowApiKeys],
    ['Outbound webhook', allowWebhooks, setAllowWebhooks],
    ['Komissiya boshqaruvi', commission, setCommission],
    ["Ko'p filial", multiBranch, setMultiBranch],
    ['Risk-tarmoq kirish', riskNetwork, setRiskNetwork],
    ['Kengaytirilgan hisobotlar', reportsAdv, setReportsAdv],
  ];

  return (
    <Modal
      open={open} onClose={onClose}
      title={`Tarif: ${plan.code.toUpperCase()}`}
      subtitle="Narx, limitlar, bot rejimi va imkoniyatlar"
      size="lg"
      footer={
        <>
          <Button variant="outline" size="md" type="button" onClick={onClose}>Bekor qilish</Button>
          <Button variant="primary" size="md" type="submit" form="edit-plan-form" disabled={m.isPending}>
            {m.isPending && <Loader2 size={14} className="animate-spin" />}
            Saqlash
          </Button>
        </>
      }
    >
      <form id="edit-plan-form" onSubmit={submit} className="grid gap-4 md:grid-cols-2">
        <Field label="Nomi (uz)">
          <input value={nameUz} onChange={(e) => setNameUz(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Nomi (ru)">
          <input value={nameRu} onChange={(e) => setNameRu(e.target.value)} className={inputCls} />
        </Field>

        <Field label="Oylik narx" hint="UZS">
          <input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Maksimal faol installment" hint="Bo'sh = cheksiz">
          <input type="number" min="0" value={maxInst} onChange={(e) => setMaxInst(e.target.value)} className={inputCls} />
        </Field>

        <div className="md:col-span-2 border-t border-line pt-4">
          <div className="text-[11px] uppercase tracking-wider text-muted mb-3">Tarif imkoniyatlari</div>
        </div>

        <Field label="Bot rejimi" hint="Shared = @MuddatoBot, Tenant = o'z boti">
          <Select value={botMode} onChange={(v) => setBotMode(v as 'shared' | 'tenant')}
            options={[
              { value: 'shared', label: 'Shared (@MuddatoBot)' },
              { value: 'tenant', label: "Tenant (o'z boti)" },
            ]} />
        </Field>
        <Field label="Maksimal xodim soni">
          <input type="number" min="1" value={maxStaff} onChange={(e) => setMaxStaff(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Custom mijoz maydonlari" hint="0 = ruxsat berilmagan">
          <input type="number" min="0" value={maxFields} onChange={(e) => setMaxFields(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Oylik broadcast soni">
          <input type="number" min="0" value={broadcasts} onChange={(e) => setBroadcasts(e.target.value)} className={inputCls} />
        </Field>

        <Field label="SMS / oy (paketda)" hint="0 = SMS paketsiz">
          <input type="number" min="0" value={smsIncluded} onChange={(e) => setSmsIncluded(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Installment narxi" hint="Custom tarif uchun, 1 ta installment = UZS">
          <input type="number" min="0" value={pricePerInst} onChange={(e) => setPricePerInst(e.target.value)} className={inputCls} />
        </Field>

        <Field label="Marketing belgisi" hint="Landing kartochkasidagi rozetka">
          <Select value={badge} onChange={(v) => setBadge(v)}
            options={[
              { value: '', label: "— Yo'q —" },
              { value: 'limited', label: 'Limited' },
              { value: 'most_popular', label: 'Most popular' },
              { value: 'full', label: 'Full' },
              { value: 'custom', label: 'Custom' },
            ]} />
        </Field>

        <div className="md:col-span-2 grid gap-2 sm:grid-cols-2">
          {capToggles.map(([label, val, set]) => (
            <label key={label} className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={val} onChange={(e) => set(e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent focus:ring-accent" />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <label className="md:col-span-2 flex items-center gap-3 text-sm">
          <input type="checkbox" checked={allowDomain} onChange={(e) => setAllowDomain(e.target.checked)}
            className="h-4 w-4 rounded border-line text-accent focus:ring-accent" />
          <span>Custom domen ulashga ruxsat (masalan kreditshop.uz)</span>
        </label>

        <label className="md:col-span-2 flex items-center gap-3 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 rounded border-line text-accent focus:ring-accent" />
          <span>Faol (foydalanuvchilarga ko'rinadi)</span>
        </label>

        {m.isError && (
          <div className="md:col-span-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {(m.error as Error)?.message}
          </div>
        )}
      </form>
    </Modal>
  );
}
