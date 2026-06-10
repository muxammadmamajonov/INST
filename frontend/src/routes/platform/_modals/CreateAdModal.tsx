import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { useCreateAd, useUpdateAd } from '@/lib/mutations';
import type { AdRow } from '@/lib/queries';

interface Props { open: boolean; onClose: () => void; editing?: AdRow | null }

const CHANNELS = ['telegram', 'instagram', 'facebook', 'youtube', 'google', 'offline'];
const STATUSES = ['draft', 'active', 'paused', 'ended'];

export function CreateAdModal({ open, onClose, editing }: Props) {
  const { t } = useTranslation();
  const isEdit = !!editing;
  const [name, setName] = useState('');
  const [channel, setChannel] = useState('telegram');
  const [stat, setStat] = useState('draft');
  const [budget, setBudget] = useState('0');
  const [spent, setSpent] = useState('0');
  const [notes, setNotes] = useState('');
  const create = useCreateAd();
  const update = useUpdateAd();
  const m = isEdit ? update : create;

  useEffect(() => {
    if (editing) {
      setName(editing.name); setChannel(editing.channel); setStat(editing.status);
      setBudget(String(editing.budget)); setSpent(String(editing.spent)); setNotes(editing.notes ?? '');
    } else {
      setName(''); setChannel('telegram'); setStat('draft'); setBudget('0'); setSpent('0'); setNotes('');
    }
  }, [editing, open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      name, channel, status: stat,
      budget: Number(budget || 0), spent: Number(spent || 0),
      notes: notes || null,
    };
    if (isEdit && editing) await update.mutateAsync({ id: editing.id, body });
    else await create.mutateAsync(body);
    onClose();
  };

  return (
    <Modal
      open={open} onClose={onClose}
      title={isEdit ? t('platform.createAd.editTitle') : t('platform.createAd.newTitle')}
      subtitle={t('platform.createAd.subtitle')}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" type="submit" form="create-ad-form" disabled={m.isPending || name.length < 2}>
            {m.isPending ? (<><Loader2 size={16} className="animate-spin" /> {t('platform.createAd.saving')}</>) : (isEdit ? t('common.save') : t('platform.createAd.create'))}
          </Button>
        </>
      }
    >
      <form id="create-ad-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('platform.createAd.name')} required>
          <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)}
            className={inputCls} placeholder="Bahorgi Telegram kampaniyasi" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('platform.createAd.channel')} required>
            <Select value={channel} onChange={(v) => setChannel(v)}
              options={CHANNELS.map((c) => ({ value: c, label: t(`platformAds.channels.${c}`, c) }))} />
          </Field>
          <Field label={t('platform.createAd.status')}>
            <Select value={stat} onChange={(v) => setStat(v)}
              options={STATUSES.map((s) => ({ value: s, label: t(`platformAds.status.${s}`, s) }))} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('platform.createAd.budget')} hint="UZS">
            <input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} className={inputCls} />
          </Field>
          <Field label={t('platform.createAd.spent')} hint="UZS">
            <input type="number" min="0" value={spent} onChange={(e) => setSpent(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <Field label={t('platform.createAd.notes')}>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
        </Field>

        {m.isError && (
          <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {(m.error as Error)?.message}
          </div>
        )}
      </form>
    </Modal>
  );
}
