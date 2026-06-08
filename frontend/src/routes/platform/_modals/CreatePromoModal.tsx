import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls, inputErrCls } from '@/components/ui/Modal';
import { Switch } from '@/components/ui/Switch';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { useCreatePromo, useUpdatePromo } from '@/lib/mutations';
import type { PromoRow } from '@/lib/queries';

interface Props { open: boolean; onClose: () => void; editing?: PromoRow | null }

export function CreatePromoModal({ open, onClose, editing }: Props) {
  const { t } = useTranslation();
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

  // Percentage promos are bounded 0–100; a fixed-amount promo is only bounded
  // below. Clamp here so a hand-typed "500%" can never be submitted (mirrors the
  // backend CHECK on percentage discounts).
  const valueNum = Number(value);
  const percentOutOfRange = kind === 'percent' && (!Number.isFinite(valueNum) || valueNum < 0 || valueNum > 100);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (percentOutOfRange) return;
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
      title={isEdit ? t('platform.createPromo.editTitle') : t('platform.createPromo.newTitle')}
      subtitle={t('platform.createPromo.subtitle')}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" type="submit" form="create-promo-form" disabled={m.isPending || code.length < 2 || percentOutOfRange}>
            {m.isPending ? (<><Loader2 size={16} className="animate-spin" /> {t('platform.createPromo.saving')}</>) : (isEdit ? t('common.save') : t('platform.createPromo.create'))}
          </Button>
        </>
      }
    >
      <form id="create-promo-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('platform.createPromo.code')} required>
          <input
            required minLength={2} maxLength={32} disabled={isEdit}
            value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            className={`${inputCls} font-mono ${isEdit ? 'opacity-60' : ''}`} placeholder="LAUNCH25"
          />
        </Field>

        <Field label={t('platform.createPromo.kind')} required>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setKind('percent')}
              className={`h-11 rounded-xl border text-sm font-medium ${kind === 'percent' ? 'border-ink bg-ink text-white' : 'border-line bg-cream text-ink-soft'}`}>
              {t('platform.createPromo.percent')}
            </button>
            <button type="button" onClick={() => setKind('fixed')}
              className={`h-11 rounded-xl border text-sm font-medium ${kind === 'fixed' ? 'border-ink bg-ink text-white' : 'border-line bg-cream text-ink-soft'}`}>
              {t('platform.createPromo.fixed')}
            </button>
          </div>
        </Field>

        <Field label={kind === 'percent' ? t('platform.createPromo.discountPercent') : t('platform.createPromo.discountFixed')} required
               error={percentOutOfRange ? t('platform.createPromo.rangeError') : null}>
          <input required type="number" min="0" step="0.01"
            max={kind === 'percent' ? 100 : undefined}
            value={value}
            onChange={(e) => {
              const raw = e.target.value;
              // Hard-clamp percentage input to 0–100 as the user types.
              if (kind === 'percent' && raw !== '') {
                const n = Number(raw);
                if (Number.isFinite(n) && n > 100) { setValue('100'); return; }
              }
              setValue(raw);
            }}
            className={cn(inputCls, percentOutOfRange && inputErrCls)} />
        </Field>

        <Field label={t('platform.createPromo.maxUses')} hint={t('platform.createPromo.maxUsesHint')}>
          <input type="number" min="1" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} className={inputCls} placeholder="100" />
        </Field>

        <Field label={t('platform.createPromo.description')}>
          <input value={desc} onChange={(e) => setDesc(e.target.value)} className={inputCls} placeholder="Birinchi 100 ta uchun chegirma" />
        </Field>

        {isEdit && (
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={active} onChange={setActive} />
            <span>{t('platform.createPromo.activeLabel')}</span>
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
