import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Copy, Loader2, Share2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { PhoneInput, EmailInput } from '@/components/ui/FormFields';
import { phoneOrEmpty } from '@/lib/phone';
import { shareViaTelegram } from '@/lib/telegram';
import { useCreateTenant } from '@/lib/mutations';
import { usePlatformPlans } from '@/lib/queries';

interface Props { open: boolean; onClose: () => void; onCreated?: (id: string) => void }

export function CreateTenantModal({ open, onClose, onCreated }: Props) {
  const { t } = useTranslation();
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
  const share = () => {
    if (!created) return;
    if (!shareViaTelegram(created.link)) void copy();
  };

  // ── Success: show the owner invite link ───────────────────────────────────
  if (created) {
    return (
      <Modal open={open} onClose={close} title={t('platform.createTenant.createdTitle')}
             subtitle={t('platform.createTenant.createdSubtitle', { name: created.name })}
             footer={<Button variant="primary" onClick={close}>{t('platform.createTenant.done')}</Button>}>
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-[color:var(--c-success-soft,#e6f4ec)] px-4 py-3 text-sm text-success">
            <CheckCircle2 size={16} /> {t('platform.createTenant.businessCreated')}
          </div>
          <Field label={t('platform.createTenant.ownerLink')} hint={t('platform.createTenant.ownerLinkHint')}>
            <div className="flex gap-2">
              <input value={created.link} readOnly className={inputCls + ' font-mono text-[12px]'} />
              <button type="button" onClick={copy} aria-label={t('common.copy', 'Nusxalash')}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-cream hover:border-ink/30">
                {copied ? <CheckCircle2 size={16} className="text-success" /> : <Copy size={16} />}
              </button>
              <Button variant="primary" size="md" onClick={share}><Share2 size={14} /> {t('platform.createTenant.share')}</Button>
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
      title={t('platform.createTenant.newTitle')}
      subtitle={t('platform.createTenant.newSubtitle')}
      footer={
        <>
          <Button variant="ghost" onClick={close} type="button">{t('common.cancel')}</Button>
          <Button
            variant="primary"
            type="submit"
            form="create-tenant-form"
            disabled={m.isPending || name.length < 2}
          >
            {m.isPending ? (<><Loader2 size={16} className="animate-spin" /> {t('platform.createTenant.creating')}</>) : t('platform.createTenant.create')}
          </Button>
        </>
      }
    >
      <form id="create-tenant-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('platform.createTenant.name')} required>
          <input
            required minLength={2} maxLength={120}
            value={name} onChange={(e) => setName(e.target.value)}
            className={inputCls} placeholder="Bismillah Electronics"
          />
        </Field>

        <Field label={t('platform.createTenant.plan')} required>
          <Select value={plan} onChange={setPlan} options={planOptions} />
        </Field>

        <Field label={t('platform.createTenant.phone')} hint={t('platform.createTenant.optional')}>
          <PhoneInput value={phone} onChange={setPhone} />
        </Field>

        <Field label={t('platform.createTenant.billingEmail')} hint={t('platform.createTenant.optional')}>
          <EmailInput value={email} onChange={setEmail} placeholder="billing@gmail.com" />
        </Field>

        {m.isError && (
          <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {t('platform.createTenant.createFailed')} · {(m.error as Error)?.message}
          </div>
        )}
      </form>
    </Modal>
  );
}
