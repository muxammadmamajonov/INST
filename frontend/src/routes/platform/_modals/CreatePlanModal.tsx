import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useCreatePlan } from '@/lib/mutations';
import { toast } from '@/lib/feedback';

interface Props { open: boolean; onClose: () => void }

/** Create an owner-defined plan with a free-form code (R36). The backend caps
 *  the total at 5 and reserves "trial". */
export function CreatePlanModal({ open, onClose }: Props) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [nameUz, setNameUz] = useState('');
  const [nameRu, setNameRu] = useState('');
  const [price, setPrice] = useState('0');
  const m = useCreatePlan();

  useEffect(() => {
    if (open) { setCode(''); setNameUz(''); setNameRu(''); setPrice('0'); }
  }, [open]);

  // Keep the code a safe slug: lowercase letters/digits/hyphen only.
  const onCode = (v: string) => setCode(v.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !nameUz || !nameRu) return;
    try {
      await m.mutateAsync({
        code, name_uz: nameUz, name_ru: nameRu, price_monthly: Number(price || 0),
      });
      onClose();
    } catch (ex) {
      const err = ex as { response?: { data?: { detail?: string } } };
      const d = err.response?.data?.detail;
      toast.error(
        d === 'plan_limit_reached' ? t('platformPlans.limitReached', "Eng ko'pi 5 ta tarif yaratish mumkin.")
        : d === 'plan_exists' ? t('platformPlans.exists', 'Bunday kod bilan tarif allaqachon mavjud.')
        : d === 'reserved_code' ? t('platformPlans.reserved', '"trial" — tizim kodi, uni yaratib bo‘lmaydi.')
        : (d ?? t('common.errorLoading')),
      );
    }
  };

  return (
    <Modal
      open={open} onClose={onClose}
      title={t('platformPlans.newTitle', 'Yangi tarif')}
      subtitle={t('platformPlans.newSub', 'Kod, nom va oylik narx')}
      size="md"
      footer={
        <>
          <Button variant="outline" size="md" type="button" onClick={onClose}>{t('common.cancel', 'Bekor qilish')}</Button>
          <Button variant="primary" size="md" type="submit" form="create-plan-form"
                  disabled={m.isPending || !code || !nameUz || !nameRu}>
            {m.isPending && <Loader2 size={14} className="animate-spin" />}
            {t('common.create', 'Yaratish')}
          </Button>
        </>
      }
    >
      <form id="create-plan-form" onSubmit={submit} className="grid gap-4">
        <Field label={t('platformPlans.code', 'Kod')} hint={t('platformPlans.codeHint', 'masalan: lite, pro, biznes — kichik harf/raqam/chiziqcha')}>
          <input value={code} onChange={(e) => onCode(e.target.value)} className={inputCls}
                 placeholder="lite" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('platformPlans.nameUz', 'Nomi (uz)')}>
            <input value={nameUz} onChange={(e) => setNameUz(e.target.value)} className={inputCls} />
          </Field>
          <Field label={t('platformPlans.nameRu', 'Nomi (ru)')}>
            <input value={nameRu} onChange={(e) => setNameRu(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <Field label={t('platformPlans.priceMonthly', 'Oylik narx')} hint="UZS">
          <input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} />
        </Field>
        <p className="text-[12px] text-muted">
          {t('platformPlans.editLater', 'Limitlar, imkoniyatlar va marketing belgisini yaratilgandan keyin tahrirlashingiz mumkin.')}
        </p>
      </form>
    </Modal>
  );
}
