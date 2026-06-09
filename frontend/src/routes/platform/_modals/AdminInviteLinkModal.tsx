import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { CheckCircle2, Copy, Link2, Loader2, MessageCircle, ShieldAlert } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useCreateAdminInvitation } from '@/lib/mutations';

interface Props { open: boolean; onClose: () => void }

/**
 * "Havola orqali admin qo'shish" — mints a single-use, role-scoped link.
 * The opener logs in via Telegram and is promoted to the chosen platform
 * role on claim. The role is baked into the token, so the claimer cannot
 * escalate it.
 */
export function AdminInviteLinkModal({ open, onClose }: Props) {
  const { t } = useTranslation();
  const create = useCreateAdminInvitation();
  const [role, setRole] = useState<'super_admin' | 'support'>('support');
  const [tgLink, setTgLink] = useState('');
  const [webLink, setWebLink] = useState('');
  const [expires, setExpires] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<'tg' | 'web' | null>(null);

  // Reset when reopened so a stale link from a previous role doesn't linger.
  useEffect(() => {
    if (!open) return;
    setTgLink(''); setWebLink(''); setExpires(null); setErr(null); setCopied(null); setRole('support');
  }, [open]);

  const generate = async () => {
    setErr(null); setCopied(null);
    try {
      const data = await create.mutateAsync({ role });
      setTgLink(data.telegram_url);
      setWebLink(data.web_url);
      setExpires(new Date(data.expires_at).toLocaleString());
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      setErr(e.response?.data?.detail ?? e.message ?? 'failed');
    }
  };

  const copy = async (which: 'tg' | 'web', text: string) => {
    try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
    setCopied(which);
    setTimeout(() => setCopied(null), 1800);
  };

  const roleLabel = role === 'super_admin'
    ? t('platform.adminInviteLink.roleSuperAdmin')
    : t('platform.adminInviteLink.roleSupport');

  return (
    <Modal
      open={open} onClose={onClose}
      title={t('platform.adminInviteLink.title')}
      subtitle={t('platform.adminInviteLink.subtitle')}
      footer={
        tgLink
          ? <Button variant="primary" size="md" onClick={onClose}>{t('platform.adminInviteLink.done')}</Button>
          : (
            <>
              <Button variant="ghost" size="md" type="button" onClick={onClose}>{t('common.cancel')}</Button>
              <Button variant="primary" size="md" onClick={generate} disabled={create.isPending}>
                {create.isPending ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />}
                {t('platform.adminInviteLink.generate')}
              </Button>
            </>
          )
      }
    >
      {!tgLink && (
        <div className="space-y-4">
          <Field label={t('platform.adminInviteLink.role')} required>
            <div className="grid grid-cols-2 gap-2">
              {(['support', 'super_admin'] as const).map((r) => (
                <button
                  key={r} type="button" onClick={() => setRole(r)}
                  className={`h-11 rounded-xl border text-sm font-medium transition ${
                    role === r ? 'border-ink bg-ink text-white' : 'border-line bg-cream text-ink-soft hover:border-ink/30'
                  }`}
                >{r === 'super_admin' ? t('platform.adminInviteLink.roleSuperAdmin') : t('platform.adminInviteLink.roleSupport')}</button>
              ))}
            </div>
          </Field>
          {role === 'super_admin' && (
            <div className="flex items-start gap-2 rounded-xl border border-warn/30 bg-[color:var(--c-warn-soft,#fff7e6)] px-3 py-2 text-[12px] text-ink">
              <ShieldAlert size={15} className="mt-0.5 shrink-0 text-warn" />
              <span>{t('platform.adminInviteLink.superAdminWarn')}</span>
            </div>
          )}
          {err && (
            <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">{err}</div>
          )}
        </div>
      )}

      {tgLink && (
        <div className="space-y-4">
          <p className="text-[13px] text-ink-soft">
            <Trans i18nKey="platform.adminInviteLink.claimNote" values={{ role: roleLabel }} components={{ b: <b /> }} />
          </p>

          <Field label={t('platform.adminInviteLink.tgLink')} hint={t('platform.adminInviteLink.tgLinkHint')}>
            <div className="flex gap-2">
              <input value={tgLink} readOnly className={inputCls + ' font-mono text-[12px]'} />
              <button type="button" onClick={() => copy('tg', tgLink)}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-cream hover:border-ink/30"
                      title={t('platform.adminInviteLink.copy')}>
                {copied === 'tg' ? <CheckCircle2 size={16} className="text-success" /> : <Copy size={16} />}
              </button>
              <a href={tgLink} target="_blank" rel="noreferrer"
                 className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-[color:var(--c-brand-telegram)] px-3 text-[13px] font-semibold text-white hover:brightness-110">
                <MessageCircle size={14} /> {t('platform.adminInviteLink.open')}
              </a>
            </div>
          </Field>

          <Field label={t('platform.adminInviteLink.webLink')} hint={t('platform.adminInviteLink.webLinkHint')}>
            <div className="flex gap-2">
              <input value={webLink} readOnly className={inputCls + ' font-mono text-[12px]'} />
              <button type="button" onClick={() => copy('web', webLink)}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-cream hover:border-ink/30"
                      title={t('platform.adminInviteLink.copy')}>
                {copied === 'web' ? <CheckCircle2 size={16} className="text-success" /> : <Link2 size={16} />}
              </button>
            </div>
          </Field>

          {expires && (
            <p className="text-[11px] text-muted">{t('platform.adminInviteLink.expires')} <span className="font-mono">{expires}</span></p>
          )}
        </div>
      )}
    </Modal>
  );
}
