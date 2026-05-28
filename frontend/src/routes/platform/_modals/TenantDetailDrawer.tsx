import { Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { useSetTenantStatus } from '@/lib/mutations';
import type { TenantRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';

interface Props { tenant: TenantRow | null; onClose: () => void }

const ALL_STATUSES = ['active', 'demo', 'suspended', 'blocked'] as const;

export function TenantDetailDrawer({ tenant, onClose }: Props) {
  const m = useSetTenantStatus();
  if (!tenant) return null;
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
    </Modal>
  );
}
