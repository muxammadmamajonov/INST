import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, Lock, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { MultiSelect } from '@/components/ui/MultiSelect';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Button } from '@/components/ui/Button';
import { usePlatformAudit, usePlatformTenants, type AuditRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { isInsideTelegramClient } from '@/lib/telegram';

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function PlatformAuditPage() {
  const { t } = useTranslation();
  const [actions, setActions] = useState<string[]>([]);
  const [tenantIds, setTenantIds] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const q = usePlatformAudit({ action: actions.join(','), tenant_id: tenantIds.join(','), date_from: from, date_to: to });
  const tenants = usePlatformTenants({ limit: 200 });
  const rows = q.data?.items ?? [];
  const [detail, setDetail] = useState<AuditRow | null>(null);

  // Action options: distinct actions from the server, plus category prefixes
  // (e.g. "tenant." matches every tenant.* action) derived from those actions.
  const actionOptions = useMemo(() => {
    const list = q.data?.actions ?? [];
    const cats = Array.from(new Set(list.map((a) => a.split('.')[0]))).sort();
    return [
      ...cats.map((c) => ({ value: `${c}.`, label: `${c}.* (${t('audit.category', 'kategoriya')})` })),
      ...list.map((a) => ({ value: a, label: a })),
    ];
  }, [q.data?.actions, t]);

  const tenantOptions = useMemo(() =>
    (tenants.data?.items ?? []).map((tn) => ({ value: tn.id, label: tn.name })),
  [tenants.data]);

  const hasFilters = actions.length > 0 || tenantIds.length > 0 || !!from || !!to;
  const clearFilters = () => { setActions([]); setTenantIds([]); setFrom(''); setTo(''); };

  const filterBar = (
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-[180px] flex-1">
        <div className="mb-1 text-[11px] uppercase tracking-wider text-muted">{t('audit.colAction', 'Amal')}</div>
        <MultiSelect value={actions} onChange={setActions} options={actionOptions}
                     placeholder={t('audit.allActions', 'Barcha amallar') ?? ''} />
      </div>
      <div className="min-w-[160px] flex-1">
        <div className="mb-1 text-[11px] uppercase tracking-wider text-muted">{t('audit.tenant', 'Tenant')}</div>
        <MultiSelect value={tenantIds} onChange={setTenantIds} options={tenantOptions}
                     placeholder={t('audit.allTenants', 'Barcha bizneslar') ?? ''} />
      </div>
      <div className="min-w-[200px] flex-1">
        <div className="mb-1 text-[11px] uppercase tracking-wider text-muted">{t('audit.period', 'Davr')}</div>
        <DateRangePicker from={from} to={to} max={todayISO()}
                         onChange={(r) => { setFrom(r.from); setTo(r.to); }} />
      </div>
      {hasFilters && (
        <Button variant="outline" size="md" onClick={clearFilters}>
          <X size={14} /> {t('common.clear', 'Tozalash')}
        </Button>
      )}
    </div>
  );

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
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-muted">
              <Lock size={13} /> {t('audit.appendOnly', "Faqat qo'shiladi · o'zgartirib bo'lmaydi")}
            </span>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader
          title={t('nav.audit')}
          subtitle={`${q.data?.total ?? 0} ta yozuv`}
        />
      </div>
      <div className="mb-4 rounded-card border border-line bg-surface p-3 md:p-4">{filterBar}</div>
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
  // Reserve clearance for Telegram's floating Close / ⋮ controls so the drawer's
  // own X button isn't trapped underneath them at the top of the viewport.
  const insideTg = isInsideTelegramClient();
  const topPad = insideTg ? 'calc(env(safe-area-inset-top) + 3.75rem)' : '1.5rem';
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-ink/30 backdrop-blur-sm" aria-label={t('common.close', 'Yopish')} onClick={onClose} />
      <aside className="relative h-full w-full max-w-md overflow-y-auto border-l border-line bg-cream px-6 pb-6 shadow-pop" style={{ paddingTop: topPad }}>
        <div className="sticky top-0 -mx-6 flex items-center justify-between border-b border-line bg-cream px-6 pb-3">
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
