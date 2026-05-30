import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { useUpdatePlan } from '@/lib/mutations';
import type { PlanRow, OverageRule } from '@/lib/queries';
import { FEATURES, LIMIT_KEYS, LIMIT_LABEL, type LimitKey } from '@/lib/planFeatures';

interface Props { open: boolean; onClose: () => void; plan: PlanRow | null }

// limit_key → PlanRow column for reading current included quota.
const LIMIT_FIELD: Record<LimitKey, keyof PlanRow> = {
  contract: 'max_active_installments',
  staff: 'max_staff',
  branch: 'max_branches',
  custom_field: 'max_custom_fields',
  broadcast: 'broadcasts_per_month',
};

const emptyOverage = (): OverageRule => ({ price: 0, enabled: false, mode: 'hard' });

/** Full subscription-plan editor (R39): price, included limits, per-limit
 *  overage (price + enabled + hard/soft), feature toggles, and landing flags. */
export function EditPlanModal({ open, onClose, plan }: Props) {
  const { t } = useTranslation();
  const m = useUpdatePlan();

  const [nameUz, setNameUz] = useState('');
  const [nameRu, setNameRu] = useState('');
  const [price, setPrice] = useState('0');
  const [limits, setLimits] = useState<Record<LimitKey, string>>({ contract: '', staff: '', branch: '', custom_field: '', broadcast: '' });
  const [overage, setOverage] = useState<Record<LimitKey, OverageRule>>({
    contract: emptyOverage(), staff: emptyOverage(), branch: emptyOverage(), custom_field: emptyOverage(), broadcast: emptyOverage(),
  });
  const [features, setFeatures] = useState<Record<string, boolean>>({});
  const [isPopular, setIsPopular] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [isContact, setIsContact] = useState(false);
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!plan) return;
    setNameUz(plan.name_uz); setNameRu(plan.name_ru);
    setPrice(String(plan.price_monthly ?? 0));
    const lim = {} as Record<LimitKey, string>;
    for (const k of LIMIT_KEYS) {
      const v = plan[LIMIT_FIELD[k]] as number | null;
      lim[k] = v == null ? '' : String(v);   // '' = unlimited
    }
    setLimits(lim);
    const ov = {} as Record<LimitKey, OverageRule>;
    for (const k of LIMIT_KEYS) ov[k] = { ...emptyOverage(), ...(plan.overage?.[k] ?? {}) };
    setOverage(ov);
    setFeatures({ ...(plan.features ?? {}) });
    setIsPopular(plan.is_popular); setIsPublic(plan.is_public);
    setIsContact(plan.is_contact_sales); setActive(plan.is_active);
  }, [plan]);

  if (!plan) return null;

  const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s.replace(/\D/g, '')));
  const setLimit = (k: LimitKey, v: string) => setLimits((p) => ({ ...p, [k]: v.replace(/\D/g, '') }));
  const setOv = (k: LimitKey, patch: Partial<OverageRule>) =>
    setOverage((p) => ({ ...p, [k]: { ...p[k], ...patch } }));
  const toggleFeat = (key: string) => setFeatures((p) => ({ ...p, [key]: !p[key] }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Enforcement columns are derived from the feature toggles (single source).
    await m.mutateAsync({
      code: plan.code,
      body: {
        name_uz: nameUz, name_ru: nameRu,
        price_monthly: Number(price || 0),
        max_active_installments: numOrNull(limits.contract),
        max_staff: numOrNull(limits.staff),
        max_branches: numOrNull(limits.branch),
        max_custom_fields: numOrNull(limits.custom_field),
        broadcasts_per_month: numOrNull(limits.broadcast),
        overage,
        features,
        is_popular: isPopular, is_public: isPublic, is_contact_sales: isContact,
        is_active: active,
        multi_branch: !!features.multi_branch,
        reports_advanced: !!(features.advanced_reports || features.better_reports),
        commission_management: !!features.commission,
        risk_network_access: !!features.risk_monitoring,
        allow_pdf_template_upload: !!features.pdf_template_upload,
        allow_api_keys: !!features.api_keys,
        allow_outbound_webhooks: !!features.webhooks,
        allow_custom_domain: !!features.custom_domain,
      },
    });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} size="lg"
           title={`${t('platformPlans.editTitle', 'Tarif')}: ${plan.code.toUpperCase()}`}
           subtitle={t('platformPlans.editSub', 'Narx, limitlar, overage va imkoniyatlar')}
           footer={<>
             <Button variant="outline" size="md" type="button" onClick={onClose}>{t('common.cancel', 'Bekor qilish')}</Button>
             <Button variant="primary" size="md" type="submit" form="edit-plan-form" disabled={m.isPending}>
               {m.isPending && <Loader2 size={14} className="animate-spin" />} {t('common.save', 'Saqlash')}
             </Button>
           </>}>
      <form id="edit-plan-form" onSubmit={submit} className="grid gap-5">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t('platformPlans.nameUz', 'Nomi (uz)')}><input className={inputCls} value={nameUz} onChange={(e) => setNameUz(e.target.value)} /></Field>
          <Field label={t('platformPlans.nameRu', 'Nomi (ru)')}><input className={inputCls} value={nameRu} onChange={(e) => setNameRu(e.target.value)} /></Field>
          <Field label={t('platformPlans.priceMonthly', 'Oylik narx')} hint="UZS · 0 = Kelishiladi">
            <input type="number" min="0" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
        </div>

        {/* Limits + overage table */}
        <div className="rounded-card border border-line p-3">
          <div className="mb-2 text-sm font-semibold">{t('platformPlans.limitsOverage', 'Limitlar va overage')}</div>
          <p className="mb-3 text-[12px] text-muted">{t('platformPlans.limitHint', "Bo'sh limit = cheksiz. Soft = limitdan oshsa overage hisoblanadi; Hard = bloklanadi.")}</p>
          <div className="space-y-2">
            {LIMIT_KEYS.map((k) => (
              <div key={k} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1.3fr_1fr_1fr_1.1fr]">
                <span className="text-[13px] font-medium">{LIMIT_LABEL[k].uz}</span>
                <input className={inputCls + ' h-9'} inputMode="numeric" value={limits[k]}
                       onChange={(e) => setLimit(k, e.target.value)} placeholder="∞" />
                <input className={inputCls + ' h-9'} inputMode="numeric" value={overage[k].price || ''}
                       onChange={(e) => setOv(k, { price: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                       placeholder={t('platformPlans.overagePrice', 'overage so‘m') ?? ''} />
                <div className="flex items-center gap-1.5">
                  <Select className="flex-1" value={overage[k].mode} onChange={(v) => setOv(k, { mode: v as 'soft' | 'hard' })}
                          options={[{ value: 'soft', label: 'Soft' }, { value: 'hard', label: 'Hard' }]} />
                  <label className="inline-flex items-center" title={t('platformPlans.overageEnabled', 'Overage yoqilgan') ?? ''}>
                    <input type="checkbox" checked={overage[k].enabled} onChange={(e) => setOv(k, { enabled: e.target.checked })}
                           className="h-4 w-4 rounded border-line text-accent focus:ring-accent" />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Features */}
        <div className="rounded-card border border-line p-3">
          <div className="mb-2 text-sm font-semibold">{t('platformPlans.features', 'Imkoniyatlar')}</div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <label key={f.key} className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={!!features[f.key]} onChange={() => toggleFeat(f.key)}
                       className="h-4 w-4 rounded border-line text-accent focus:ring-accent" />
                <span>{f.uz}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Flags */}
        <div className="grid gap-2 sm:grid-cols-2">
          {([
            ['is_popular', t('platformPlans.popular', 'Eng ommabop'), isPopular, setIsPopular],
            ['is_public', t('platformPlans.public', 'Landingda ko‘rsatish'), isPublic, setIsPublic],
            ['is_contact_sales', t('platformPlans.contactSales', 'Kelishiladi (narx yashirin)'), isContact, setIsContact],
            ['is_active', t('common.active', 'Faol'), active, setActive],
          ] as const).map(([key, label, val, set]) => (
            <label key={key} className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={val} onChange={(e) => (set as (b: boolean) => void)(e.target.checked)}
                     className="h-4 w-4 rounded border-line text-accent focus:ring-accent" />
              <span>{label}</span>
            </label>
          ))}
        </div>

        {m.isError && (
          <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {(m.error as Error)?.message}
          </div>
        )}
      </form>
    </Modal>
  );
}
