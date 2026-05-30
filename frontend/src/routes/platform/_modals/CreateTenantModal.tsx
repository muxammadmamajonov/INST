import { useState } from 'react';
import { CheckCircle2, Copy, Loader2, Share2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { PhoneInput, EmailInput } from '@/components/ui/FormFields';
import { phoneOrEmpty } from '@/lib/phone';
import { useCreateTenant } from '@/lib/mutations';
import { usePlatformPlans } from '@/lib/queries';

interface Props { open: boolean; onClose: () => void; onCreated?: (id: string) => void }

export function CreateTenantModal({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [plan, setPlan] = useState<string>('lite');
  const plans = usePlatformPlans();
  // Built-in trial + owner-defined plans (R36, free-form).
  const planOptions = [
    { value: 'trial', label: 'TRIAL' },
    ...(plans.data ?? []).map((p) => ({ value: p.code, label: p.code.toUpperCase() })),
  ];
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [created, setCreated] = useState<{ name: string; link: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const m = useCreateTenant();

  const reset = () => { setName(''); setPhone(''); setEmail(''); setPlan('lite'); setCreated(null); setCopied(false); };
  const close = () => { reset(); onClose(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await m.mutateAsync({
      name,
      plan_code: plan,
      contact_phone: phoneOrEmpty(phone) || undefined,
      billing_email: email.trim() || undefined,
    }) as { id: string; share_url: string };
    onCreated?.(r.id);
    // Stay open and surface the owner-claim link immediately — a created tenant
    // is useless until the owner gets the link, so don't make it a second step.
    setCreated({ name, link: r.share_url });
  };

  const copy = async () => {
    if (!created) return;
    await navigator.clipboard.writeText(created.link);
    setCopied(true); setTimeout(() => setCopied(false), 1600);
  };
  const share = async () => {
    if (!created) return;
    const n = navigator as Navigator & { share?: (d: { url: string }) => Promise<void> };
    if (n.share) { try { await n.share({ url: created.link }); return; } catch { /* cancelled */ } }
    await copy();
  };

  // ── Success: show the owner invite link ───────────────────────────────────
  if (created) {
    return (
      <Modal open={open} onClose={close} title="Tenant yaratildi"
             subtitle={`${created.name} · egasiga havolani yuboring`}
             footer={<Button variant="primary" onClick={close}>Tayyor</Button>}>
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-[color:var(--c-success-soft,#e6f4ec)] px-4 py-3 text-sm text-success">
            <CheckCircle2 size={16} /> Biznes yaratildi (status: demo).
          </div>
          <Field label="Egasi uchun havola" hint="Birinchi ochgan odam egasi bo'ladi · bir martalik">
            <div className="flex gap-2">
              <input value={created.link} readOnly className={inputCls + ' font-mono text-[12px]'} />
              <button type="button" onClick={copy}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-cream hover:border-ink/30">
                {copied ? <CheckCircle2 size={16} className="text-success" /> : <Copy size={16} />}
              </button>
              <Button variant="primary" size="md" onClick={share}><Share2 size={14} /> Ulashish</Button>
            </div>
          </Field>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Yangi tenant"
      subtitle="Manual ravishda biznes qo'shish · status demo bo'lib boshlanadi"
      footer={
        <>
          <Button variant="ghost" onClick={close} type="button">Bekor qilish</Button>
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
          <Select value={plan} onChange={setPlan} options={planOptions} />
        </Field>

        <Field label="Telefon" hint="Ixtiyoriy">
          <PhoneInput value={phone} onChange={setPhone} />
        </Field>

        <Field label="Billing e-pochta" hint="Ixtiyoriy">
          <EmailInput value={email} onChange={setEmail} placeholder="billing@gmail.com" />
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
