import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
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
      },
    });
    onClose();
  };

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
          <select value={botMode} onChange={(e) => setBotMode(e.target.value as 'shared' | 'tenant')} className={inputCls}>
            <option value="shared">Shared (@MuddatoBot)</option>
            <option value="tenant">Tenant (o'z boti)</option>
          </select>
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
