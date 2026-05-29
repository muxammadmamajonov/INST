import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useCreateAd, useUpdateAd } from '@/lib/mutations';
import type { AdRow } from '@/lib/queries';

interface Props { open: boolean; onClose: () => void; editing?: AdRow | null }

const CHANNELS = ['telegram', 'instagram', 'facebook', 'youtube', 'google', 'offline'];
const STATUSES = ['draft', 'active', 'paused', 'ended'];

export function CreateAdModal({ open, onClose, editing }: Props) {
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
      title={isEdit ? 'Kampaniyani tahrirlash' : 'Yangi reklama kampaniyasi'}
      subtitle="Marketing chiqimini va kelgan lead/konversiyani kuzatish uchun"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>Bekor qilish</Button>
          <Button variant="primary" type="submit" form="create-ad-form" disabled={m.isPending || name.length < 2}>
            {m.isPending ? (<><Loader2 size={16} className="animate-spin" /> Saqlanmoqda…</>) : (isEdit ? 'Saqlash' : 'Yaratish')}
          </Button>
        </>
      }
    >
      <form id="create-ad-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Nomi" required>
          <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)}
            className={inputCls} placeholder="Bahorgi Telegram kampaniyasi" />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Kanal" required>
            <select value={channel} onChange={(e) => setChannel(e.target.value)} className={inputCls}>
              {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select value={stat} onChange={(e) => setStat(e.target.value)} className={inputCls}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Byudjet" hint="UZS">
            <input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Sarflangan" hint="UZS">
            <input type="number" min="0" value={spent} onChange={(e) => setSpent(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <Field label="Izoh">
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
