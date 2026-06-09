import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Copy, Link2, Loader2, Share2 } from 'lucide-react';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { shareViaTelegram } from '@/lib/telegram';
import { useCreateInvitation } from '@/lib/mutations';

interface Props {
  open: boolean;
  onClose: () => void;
  kind: 'customer' | 'staff';
  /** For staff invites — pre-fill the role. */
  role?: 'manager' | 'sales' | 'accountant';
  /** For customer invites — pre-fill the catalog model or product. */
  preset?: Record<string, unknown>;
}

/**
 * Universal "Get invite link" modal.
 *
 * On open it POSTs to /tenant/invitations and shows the two URL shapes
 * (Telegram deep-link + web fallback) with one-click copy. The tenant can
 * forward either to the recipient.
 */
export function InvitationLinkModal({ open, onClose, kind, role, preset }: Props) {
  const { t } = useTranslation();
  const create = useCreateInvitation();
  const [tgLink, setTgLink] = useState('');
  const [webLink, setWebLink] = useState('');
  const [expires, setExpires] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<'tg' | 'web' | null>(null);

  // (#549) Extracted so the error banner's Retry can re-run link creation
  // without forcing a close/reopen cycle.
  const generate = async () => {
    setErr(null); setCopied(null); setTgLink(''); setWebLink('');
    try {
      const data = await create.mutateAsync({ kind, role, preset });
      setTgLink(data.telegram_url);
      setWebLink(data.web_url);
      setExpires(new Date(data.expires_at).toLocaleString());
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } }; message?: string };
      setErr(e.response?.data?.detail ?? e.message ?? 'failed');
    }
  };

  useEffect(() => {
    if (open) void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const copy = async (which: 'tg' | 'web', text: string) => {
    try { await navigator.clipboard.writeText(text); }
    catch { /* ignore */ }
    setCopied(which);
    setTimeout(() => setCopied(null), 1800);
  };

  const share = (text: string) => {
    // Share through Telegram (forward to a chat) — not the OS share sheet.
    if (!shareViaTelegram(text)) void copy('tg', text);
  };

  return (
    <Modal
      open={open} onClose={onClose}
      title={kind === 'customer' ? t('invite.customerTitle') : t('invite.staffTitle')}
      subtitle={t('invite.subtitle')}
      footer={
        <Button variant="primary" size="md" onClick={onClose}>
          {t('common.confirm')}
        </Button>
      }
    >
      {create.isPending && (
        <div className="grid place-items-center py-12 text-sm text-muted">
          <Loader2 size={20} className="animate-spin" />
        </div>
      )}

      {err && (
        <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
          <p>{err}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void generate()} disabled={create.isPending}>
            {create.isPending && <Loader2 size={14} className="animate-spin" />}
            {t('common.retry', 'Qayta urinish')}
          </Button>
        </div>
      )}

      {tgLink && (
        <div className="space-y-4">
          <p className="text-[13px] text-ink-soft">{t('invite.howToUse')}</p>

          {/* Telegram link (preferred) */}
          <Field label={t('invite.telegramLink')} hint={t('invite.telegramLinkHint')}>
            <div className="flex gap-2">
              <input value={tgLink} readOnly className={inputCls + ' font-mono text-[12px]'} />
              <button
                type="button"
                onClick={() => copy('tg', tgLink)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-cream hover:border-ink/30"
                title={t('invite.copy')}
              >
                {copied === 'tg' ? <CheckCircle2 size={16} className="text-success" /> : <Copy size={16} />}
              </button>
              <button
                type="button"
                onClick={() => share(tgLink)}
                className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-accent px-3 text-[13px] font-semibold text-white hover:brightness-110"
              >
                <Share2 size={14} /> {t('invite.share', 'Ulashish')}
              </button>
            </div>
          </Field>

          {/* Web fallback */}
          <Field label={t('invite.webLink')} hint={t('invite.webLinkHint')}>
            <div className="flex gap-2">
              <input value={webLink} readOnly className={inputCls + ' font-mono text-[12px]'} />
              <button
                type="button"
                onClick={() => copy('web', webLink)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-cream hover:border-ink/30"
                title={t('invite.copy')}
              >
                {copied === 'web' ? <CheckCircle2 size={16} className="text-success" /> : <Link2 size={16} />}
              </button>
            </div>
          </Field>

          {expires && (
            <p className="text-[11px] text-muted">
              {t('invite.expiresAt')}: <span className="font-mono">{expires}</span>
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
