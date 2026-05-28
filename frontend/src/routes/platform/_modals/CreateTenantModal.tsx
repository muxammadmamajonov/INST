import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useCreateTenant } from '@/lib/mutations';

interface Props { open: boolean; onClose: () => void; onCreated?: (id: string) => void }

export function CreateTenantModal({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [plan, setPlan] = useState<'lite' | 'pro' | 'trial' | 'custom'>('lite');
  const [phone, setPhone] = useState('+998 ');
  const [email, setEmail] = useState('');
  const m = useCreateTenant();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await m.mutateAsync({
      name,
      plan_code: plan,
      contact_phone: phone.trim() || undefined,
      billing_email: email.trim() || undefined,
    });
    onCreated?.(r.id);
    setName(''); setPhone('+998 '); setEmail(''); setPlan('lite');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Yangi tenant"
      subtitle="Manual ravishda biznes qo'shish · status demo bo'lib boshlanadi"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} type="button">Bekor qilish</Button>
          <Button
            variant="primary"
            type="submit"
            form="create-tenant-form"
            disabled={m.isPending || name.length < 2}
          >
            {m.isPending ? (<><Loader2 size={16} className="animate-spin" /> Yaratilmoqda…</>) : 'Yaratish'}
          </Button>
        </>
      }
    >
      <form id="create-tenant-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Biznes nomi" required>
          <input
            required minLength={2} maxLength={120}
            value={name} onChange={(e) => setName(e.target.value)}
            className={inputCls} placeholder="Bismillah Electronics"
          />
        </Field>

        <Field label="Tarif" required>
          <div className="grid grid-cols-4 gap-2">
            {(['trial', 'lite', 'pro', 'custom'] as const).map((p) => (
              <button
                key={p} type="button"
                onClick={() => setPlan(p)}
                className={`h-10 rounded-xl border text-sm font-medium transition ${
                  plan === p ? 'border-ink bg-ink text-white' : 'border-line bg-cream text-ink-soft hover:border-ink/30'
                }`}
              >{p.toUpperCase()}</button>
            ))}
          </div>
        </Field>

        <Field label="Telefon" hint="Ixtiyoriy">
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="+998 90 123 45 67" />
        </Field>

        <Field label="Billing e-pochta" hint="Ixtiyoriy">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="billing@example.uz" />
        </Field>

        {m.isError && (
          <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            Yaratib bo'lmadi · {(m.error as Error)?.message}
          </div>
        )}
      </form>
    </Modal>
  );
}
