import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useUpdatePlan } from '@/lib/mutations';
import type { PlanRow } from '@/lib/queries';

interface Props { open: boolean; onClose: () => void; plan: PlanRow | null }

export function EditPlanModal({ open, onClose, plan }: Props) {
  const [price, setPrice] = useState('0');
  const [maxInst, setMaxInst] = useState('');
  const [active, setActive] = useState(true);
  const [nameUz, setNameUz] = useState('');
  const [nameRu, setNameRu] = useState('');
  const m = useUpdatePlan();

  useEffect(() => {
    if (!plan) return;
    setPrice(String(plan.price_monthly));
    setMaxInst(plan.max_active_installments?.toString() ?? '');
    setActive(plan.is_active);
    setNameUz(plan.name_uz);
    setNameRu(plan.name_ru);
  }, [plan]);

  if (!plan) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await m.mutateAsync({
      code: plan.code,
      body: {
        price_monthly: Number(price),
        max_active_installments: maxInst ? Number(maxInst) : null,
        is_active: active,
        name_uz: nameUz, name_ru: nameRu,
      },
    });
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose}
      title={`Tarif: ${plan.code.toUpperCase()}`}
      subtitle="Narx, limitlar va status tahriri"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Bekor qilish</Button>
          <Button variant="primary" type="submit" form="edit-plan-form" disabled={m.isPending}>
            {m.isPending ? (<><Loader2 size={16} className="animate-spin" /> Saqlanmoqda…</>) : 'Saqlash'}
          </Button>
        </>
      }
    >
      <form id="edit-plan-form" onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nomi (uz)"><input value={nameUz} onChange={(e) => setNameUz(e.target.value)} className={inputCls} /></Field>
          <Field label="Nomi (ru)"><input value={nameRu} onChange={(e) => setNameRu(e.target.value)} className={inputCls} /></Field>
        </div>

        <Field label="Oylik narx (UZS)">
          <input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} />
        </Field>

        <Field label="Maksimal faol installment" hint="Bo'sh = cheksiz">
          <input type="number" min="0" value={maxInst} onChange={(e) => setMaxInst(e.target.value)} className={inputCls} />
        </Field>

        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 rounded border-line text-accent focus:ring-accent" />
          <span>Faol (foydalanuvchilarga ko'rinadi)</span>
        </label>

        {m.isError && (
          <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {(m.error as Error)?.message}
          </div>
        )}
      </form>
    </Modal>
  );
}
