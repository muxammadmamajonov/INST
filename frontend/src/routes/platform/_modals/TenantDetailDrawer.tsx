import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, Link2, Loader2, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { useSetTenantStatus, useDeleteTenant, useTenantOwnerInvite } from '@/lib/mutations';
import type { TenantRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';
import { confirmDialog, toast } from '@/lib/feedback';

interface Props { tenant: TenantRow | null; onClose: () => void }

const ALL_STATUSES = ['active', 'demo', 'suspended', 'blocked'] as const;

export function TenantDetailDrawer({ tenant, onClose }: Props) {
  const { t } = useTranslation();
  const m = useSetTenantStatus();
  const del = useDeleteTenant();
  const ownerInvite = useTenantOwnerInvite();
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  // Reset the generated link whenever a different tenant is opened.
  useEffect(() => { setLink(null); setCopied(false); }, [tenant?.id]);

  if (!tenant) return null;

  const generate = async () => {
    try {
      const res = await ownerInvite.mutateAsync(tenant.id);
      setLink(res.share_url);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const copyShare = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const onDelete = async () => {
    if (!(await confirmDialog({ message: t('platformTenants.deleteConfirm', "Bu biznesni butunlay o'chirishni istaysizmi? Bu amalni qaytarib bo'lmaydi."), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await del.mutateAsync(tenant.id);
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };
  return (
    <Modal
      open={!!tenant} onClose={onClose}
      title={tenant.name}
      subtitle={tenant.slug}
      size="lg"
    >
      <div className="flex items-center gap-4">
        <Avatar name={tenant.name} size="lg" />
        <div className="min-w-0">
          <div className="text-xl font-semibold tracking-tight">{tenant.name}</div>
          <div className="mt-1 flex items-center gap-2">
            <StatusBadge status={tenant.status} />
            <span className="text-[12px] text-muted">·</span>
            <span className="text-[12px] text-muted uppercase tracking-wider">{tenant.plan_code}</span>
            <span className="text-[12px] text-muted">·</span>
            <span className="text-[12px] text-muted">{tenant.locale.toUpperCase()}</span>
          </div>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-[12px] uppercase tracking-wider text-muted">Slug</dt>
          <dd className="font-mono text-[13px]">{tenant.slug}</dd>
        </div>
        <div>
          <dt className="text-[12px] uppercase tracking-wider text-muted">Tenant ID</dt>
          <dd className="font-mono text-[12px] text-ink-soft">{tenant.id}</dd>
        </div>
        <div>
          <dt className="text-[12px] uppercase tracking-wider text-muted">Telefon</dt>
          <dd>{tenant.contact_phone ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-[12px] uppercase tracking-wider text-muted">Yaratilgan</dt>
          <dd>{shortDate(tenant.created_at)}</dd>
        </div>
      </dl>

      <div className="mt-8">
        <div className="text-[12px] uppercase tracking-wider text-muted mb-3">Statusni o'zgartirish</div>
        <div className="flex flex-wrap gap-2">
          {ALL_STATUSES.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={tenant.status === s ? 'dark' : 'outline'}
              disabled={m.isPending || tenant.status === s}
              onClick={async () => {
                await m.mutateAsync({ id: tenant.id, status: s });
                onClose();
              }}
            >
              {m.isPending && <Loader2 size={14} className="animate-spin" />}
              <StatusBadge status={s} />
            </Button>
          ))}
        </div>
        {m.isError && (
          <div className="mt-3 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
            {(m.error as Error)?.message}
          </div>
        )}
      </div>

      <div className="mt-8">
        <div className="text-[12px] uppercase tracking-wider text-muted mb-2">
          {t('platformTenants.shareLink', 'Boshqaruv havolasi')}
        </div>
        <p className="text-[12px] text-muted mb-3">
          {t('platformTenants.shareHintToken', "Bir martalik havola — biznes egasiga yuboring. Ochib tasdiqlagan birinchi kishi egasi bo‘ladi, so‘ng havola kuchini yo‘qotadi (72 soat ichida).")}
        </p>
        {link ? (
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded-xl border border-line bg-cream px-3 py-2 font-mono text-[12px]">
              {link}
            </code>
            <Button size="sm" variant="outline" onClick={copyShare}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? t('common.copied', 'Nusxalandi') : t('common.copy', 'Nusxa olish')}
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={generate} disabled={ownerInvite.isPending}>
            {ownerInvite.isPending ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
            {t('platformTenants.genOwnerLink', 'Egasi uchun havola yaratish')}
          </Button>
        )}
      </div>

      <div className="mt-8 border-t border-line pt-5">
        <Button
          size="sm"
          variant="outline"
          className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
          disabled={del.isPending}
          onClick={onDelete}
        >
          {del.isPending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          {t('platformTenants.delete', "Biznesni o'chirish")}
        </Button>
      </div>
    </Modal>
  );
}
