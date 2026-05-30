import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { usePlatformSettings } from '@/lib/queries';
import { usePutSetting } from '@/lib/mutations';
import { toast } from '@/lib/feedback';

interface Props { open: boolean; onClose: () => void }

interface DemoCfg {
  trial_days?: number;
  max_active_installments?: number | null;
  max_staff?: number | null;
  max_customers?: number | null;
  on_expiry?: 'suspend' | 'block' | 'keep';
}

/** Dedicated editor for the built-in demo (trial) plan. Stored in the
 *  ``demo_plan`` platform setting — not a normal Plan row. */
export function DemoPlanModal({ open, onClose }: Props) {
  const { t } = useTranslation();
  const q = usePlatformSettings();
  const put = usePutSetting();
  const [days, setDays] = useState('14');
  const [maxInst, setMaxInst] = useState('');
  const [maxStaff, setMaxStaff] = useState('1');
  const [maxCust, setMaxCust] = useState('');
  const [onExpiry, setOnExpiry] = useState<'suspend' | 'block' | 'keep'>('suspend');

  useEffect(() => {
    if (!open) return;
    const v = (q.data?.find((s) => s.key === 'demo_plan')?.value ?? {}) as DemoCfg;
    setDays(String(v.trial_days ?? 14));
    setMaxInst(v.max_active_installments != null ? String(v.max_active_installments) : '');
    setMaxStaff(v.max_staff != null ? String(v.max_staff) : '');
    setMaxCust(v.max_customers != null ? String(v.max_customers) : '');
    setOnExpiry(v.on_expiry ?? 'suspend');
  }, [open, q.data]);

  const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s.replace(/\D/g, '')));

  const save = async () => {
    try {
      await put.mutateAsync({ key: 'demo_plan', value: {
        trial_days: Number(days.replace(/\D/g, '')) || 14,
        max_active_installments: numOrNull(maxInst),
        max_staff: numOrNull(maxStaff),
        max_customers: numOrNull(maxCust),
        on_expiry: onExpiry,
      } });
      toast.success(t('common.saved', 'Saqlandi'));
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? 'failed');
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="md"
           title={t('demoPlan.title', 'Demo (sinov) tarifi')}
           subtitle={t('demoPlan.sub', 'Sinov muddati, cheklovlar va tugaganidan keyingi xatti-harakat')}
           footer={<>
             <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel', 'Bekor qilish')}</Button>
             <Button variant="primary" size="md" onClick={save} disabled={put.isPending}>
               {put.isPending && <Loader2 size={14} className="animate-spin" />} {t('common.save', 'Saqlash')}
             </Button>
           </>}>
      <div className="grid gap-4">
        <Field label={t('demoPlan.trialDays', 'Sinov muddati (kun)')} required>
          <input className={inputCls} inputMode="numeric" value={days}
                 onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} placeholder="14" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('demoPlan.maxInst', 'Maks. faol shartnoma')} hint={t('demoPlan.blankUnlimited', 'Bo‘sh = cheksiz')}>
            <input className={inputCls} inputMode="numeric" value={maxInst}
                   onChange={(e) => setMaxInst(e.target.value.replace(/\D/g, ''))} placeholder="∞" />
          </Field>
          <Field label={t('demoPlan.maxStaff', 'Maks. xodim')}>
            <input className={inputCls} inputMode="numeric" value={maxStaff}
                   onChange={(e) => setMaxStaff(e.target.value.replace(/\D/g, ''))} placeholder="1" />
          </Field>
          <Field label={t('demoPlan.maxCust', 'Maks. mijoz')} hint={t('demoPlan.blankUnlimited', 'Bo‘sh = cheksiz')}>
            <input className={inputCls} inputMode="numeric" value={maxCust}
                   onChange={(e) => setMaxCust(e.target.value.replace(/\D/g, ''))} placeholder="∞" />
          </Field>
        </div>
        <Field label={t('demoPlan.onExpiry', 'Sinov tugaganda')}>
          <Select value={onExpiry} onChange={(v) => setOnExpiry(v as 'suspend' | 'block' | 'keep')}
                  options={[
                    { value: 'suspend', label: t('demoPlan.suspend', 'To‘xtatish (faqat ko‘rish)') },
                    { value: 'block', label: t('demoPlan.block', 'Bloklash (darhol)') },
                    { value: 'keep', label: t('demoPlan.keep', 'Davom ettirish') },
                  ]} />
        </Field>
      </div>
    </Modal>
  );
}
