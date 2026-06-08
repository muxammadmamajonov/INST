import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useInviteAdmin } from '@/lib/mutations';

interface Props { open: boolean; onClose: () => void }

export function InviteAdminModal({ open, onClose }: Props) {
  const { t } = useTranslation();
  const [tgId, setTgId] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'super_admin' | 'support'>('support');
  const m = useInviteAdmin();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = parseInt(tgId, 10);
    if (!id) return;
    await m.mutateAsync({ telegram_id: id, role, first_name: name || undefined });
    setTgId(''); setName(''); setRole('support');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('platform.inviteAdmin.title')}
      subtitle={t('platform.inviteAdmin.subtitle')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} type="button">{t('common.cancel')}</Button>
          <Button
            variant="primary" type="submit" form="invite-admin-form"
            disabled={m.isPending || !tgId}
          >
            {m.isPending ? (<><Loader2 size={16} className="animate-spin" /> {t('platform.inviteAdmin.adding')}</>) : t('platform.inviteAdmin.add')}
          </Button>
        </>
      }
    >
      <form id="invite-admin-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('platform.inviteAdmin.telegramId')} required hint={t('platform.inviteAdmin.telegramIdHint')}>
          <input
            required type="number" inputMode="numeric"
            value={tgId} onChange={(e) => setTgId(e.target.value)}
            className={inputCls} placeholder="6780402470"
          />
        </Field>

        <Field label={t('platform.inviteAdmin.name')} hint={t('platform.inviteAdmin.nameHint')}>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Sardor" />
        </Field>

        <Field label={t('platform.inviteAdmin.role')} required>
          <div className="grid grid-cols-2 gap-2">
            {(['support', 'super_admin'] as const).map((r) => (
              <button
                key={r} type="button"
                onClick={() => setRole(r)}
                className={`h-11 rounded-xl border text-sm font-medium transition ${
                  role === r ? 'border-ink bg-ink text-white' : 'border-line bg-cream text-ink-soft hover:border-ink/30'
                }`}
              >{r === 'super_admin' ? t('platform.inviteAdmin.roleSuperAdmin') : t('platform.inviteAdmin.roleSupport')}</button>
            ))}
          </div>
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
