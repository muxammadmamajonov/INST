import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { usePlatformAudit, type AuditRow } from '@/lib/queries';
import { useClearAudit } from '@/lib/mutations';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';

export default function PlatformAuditPage() {
  const { t } = useTranslation();
  const q = usePlatformAudit();
  const rows = q.data?.items ?? [];
  const clear = useClearAudit();
  const [detail, setDetail] = useState<AuditRow | null>(null);

  const onClear = async () => {
    if (!(await confirmDialog({ message: t('audit.clearConfirm', "Butun audit jurnalini tozalashni istaysizmi? Bu amalni qaytarib bo'lmaydi."), danger: true, confirmLabel: t('audit.clearAll', 'Hammasini tozalash') }))) return;
    try { await clear.mutateAsync(); }
    catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const columns: Column<AuditRow>[] = [
    { key: 'time',  label: t('audit.colTime', 'Vaqt'),    width: '140px', sortValue: (a) => a.created_at,
      render: (a) => <span className="tabular-nums text-muted">{shortDate(a.created_at)}</span> },
    { key: 'action', label: t('audit.colAction', 'Amal'), width: '200px',
      render: (a) => <span className="font-mono text-xs">{a.action}</span> },
    { key: 'entity', label: t('audit.colEntity', 'Obyekt'), width: '1fr',
      render: (a) => (
        <span className="text-sm">
          {a.entity_type ?? '—'}
          {a.entity_id && <span className="text-muted"> · {a.entity_id.slice(0, 8)}</span>}
        </span>
      ) },
    { key: 'actor', label: t('audit.colActor', 'Aktor'),  width: '160px',
      render: (a) => <span className="text-sm text-muted">{a.actor_user_id?.slice(0, 8) ?? '—'}</span> },
    { key: 'ip',    label: 'IP',       width: '120px',
      render: (a) => <span className="font-mono text-xs text-muted">{a.ip ?? '—'}</span> },
    { key: 'view',  label: '',        width: '64px', align: 'right',
      render: (a) => (
        <button onClick={() => setDetail(a)} title={t('audit.view', "Ko'rish")}
                className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:text-ink hover:bg-ink/5">
          <Eye size={14} />
        </button>
      ) },
  ];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.audit').toUpperCase()}`}
          title={t('nav.audit')}
          subtitle={`${q.data?.total ?? 0} ta yozuv · so'nggi 50 tasi`}
          actions={
            <DesktopActionBar>
              <Button variant="outline" size="md"
                      className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
                      disabled={clear.isPending || rows.length === 0}
                      onClick={onClear}>
                <Trash2 size={16} /> {t('audit.clearAll', 'Hammasini tozalash')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader
          title={t('nav.audit')}
          subtitle={`${q.data?.total ?? 0} ta yozuv`}
          action={
            <button
              disabled={clear.isPending || rows.length === 0}
              onClick={onClear}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-danger/40 text-danger disabled:opacity-30"
              aria-label={t('audit.clearAll', 'Hammasini tozalash')}
            >
              <Trash2 size={18} />
            </button>
          }
        />
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={q.isLoading}
        isError={q.isError}
        rowKey={(r) => r.id}
        emptyTitle={t('audit.emptyTitle', "Audit jurnali bo'sh")}
        emptyBody={t('audit.emptyBody', "Foydalanuvchilar harakatlari shu yerda qayd etiladi (login, sotuv yaratish, to'lov tasdiqlash, va h.k.).")}
      />

      <AuditDetailDrawer row={detail} onClose={() => setDetail(null)} />
    </>
  );
}

function AuditDetailDrawer({ row, onClose }: { row: AuditRow | null; onClose: () => void }) {
  const { t } = useTranslation();
  if (!row) return null;
  const fields: Array<[string, string]> = [
    [t('audit.colTime', 'Vaqt'), new Date(row.created_at).toLocaleString()],
    [t('audit.colAction', 'Amal'), row.action],
    [t('audit.colEntity', 'Obyekt'), row.entity_type ?? '—'],
    [t('audit.entityId', 'Obyekt ID'), row.entity_id ?? '—'],
    [t('audit.colActor', 'Aktor'), row.actor_user_id ?? '—'],
    [t('audit.tenant', 'Tenant'), row.tenant_id ?? '—'],
    ['IP', row.ip ?? '—'],
  ];
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-ink/30 backdrop-blur-sm" aria-label={t('common.close', 'Yopish')} onClick={onClose} />
      <aside className="relative h-full w-full max-w-md overflow-y-auto border-l border-line bg-cream p-6 shadow-pop">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t('audit.detailTitle', 'Audit yozuvi')}</h2>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl border border-line text-ink-soft hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <dl className="mt-6 space-y-3">
          {fields.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5 border-b border-line pb-3">
              <dt className="text-[11px] uppercase tracking-wider text-muted">{k}</dt>
              <dd className="break-all font-mono text-sm">{v}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
