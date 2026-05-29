import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useCreatePromo, useUpdatePromo } from '@/lib/mutations';
import type { PromoRow } from '@/lib/queries';

interface Props { open: boolean; onClose: () => void; editing?: PromoRow | null }

export function CreatePromoModal({ open, onClose, editing }: Props) {
  const isEdit = !!editing;
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('10');
  const [desc, setDesc] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [active, setActive] = useState(true);
  const create = useCreatePromo();
  const update = useUpdatePromo();
  const m = isEdit ? update : create;

  useEffect(() => {
    if (editing) {
      setCode(editing.code);
      setKind(editing.kind);
      setValue(String(editing.value));
      setDesc(editing.description ?? '');
      setMaxUses(editing.max_uses != null ? String(editing.max_uses) : '');
      setActive(editing.is_active);
    } else {
      setCode(''); setKind('percent'); setValue('10'); setDesc(''); setMaxUses(''); setActive(true);
    }
  }, [editing, open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEdit && editing) {
      await update.mutateAsync({
        id: editing.id,
        body: {
          kind,
          value: Number(value),
          description: desc || null,
          max_uses: maxUses ? Number(maxUses) : null,
          is_active: active,
        },
      });
    } else {
      await create.mutateAsync({
        code: code.toUpperCase(),
        kind,
        value: Number(value),
        description: desc || undefined,
        max_uses: maxUses ? Number(maxUses) : null,
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose}
      title={isEdit ? 'Promo kodni tahrirlash' : 'Yangi promo kod'}
      subtitle="Chegirma kodi — chiqim foiz yoki UZS miqdori"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Bekor qilish</Button>
          <Button variant="primary" type="submit" form="create-promo-form" disabled={m.isPending || code.length < 2}>
            {m.isPending ? (<><Loader2 size={16} className="animate-spin" /> Saqlanmoqda…</>) : (isEdit ? 'Saqlash' : 'Yaratish')}
          </Button>
        </>
      }
    >
      <form id="create-promo-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Kod" required>
          <input
            required minLength={2} maxLength={32} disabled={isEdit}
            value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            className={`${inputCls} font-mono ${isEdit ? 'opacity-60' : ''}`} placeholder="LAUNCH25"
          />
        </Field>

        <Field label="Turi" required>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setKind('percent')}
              className={`h-11 rounded-xl border text-sm font-medium ${kind === 'percent' ? 'border-ink bg-ink text-white' : 'border-line bg-cream text-ink-soft'}`}>
              Foiz (%)
            </button>
            <button type="button" onClick={() => setKind('fixed')}
              className={`h-11 rounded-xl border text-sm font-medium ${kind === 'fixed' ? 'border-ink bg-ink text-white' : 'border-line bg-cream text-ink-soft'}`}>
              Aniq miqdor (UZS)
            </button>
          </div>
        </Field>

        <Field label={kind === 'percent' ? 'Chegirma %' : 'Chegirma UZS'} required>
          <input required type="number" min="0" step="0.01"
            value={value} onChange={(e) => setValue(e.target.value)} className={inputCls} />
        </Field>

        <Field label="Maksimal ishlatishlar" hint="Bo'sh = cheksiz">
          <input type="number" min="1" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} className={inputCls} placeholder="100" />
        </Field>

        <Field label="Tavsif">
          <input value={desc} onChange={(e) => setDesc(e.target.value)} className={inputCls} placeholder="Birinchi 100 ta uchun chegirma" />
        </Field>

        {isEdit && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)}
              className="h-4 w-4 rounded border-line text-accent focus:ring-accent" />
            <span>Faol (foydalanuvchilarga ko'rinadi)</span>
          </label>
        )}

        {m.isError && (
          <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {(m.error as Error)?.message}
          </div>
        )}
      </form>
    </Modal>
  );
}
