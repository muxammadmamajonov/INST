import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileClock, Lock } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { FilterButton, FilterDrawer, CheckGroup } from '@/components/ui/FilterDrawer';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { usePlatformAudit, usePlatformTenants, type AuditRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function PlatformAuditPage() {
  const { t } = useTranslation();
  const [actions, setActions] = useState<string[]>([]);
  const [tenantIds, setTenantIds] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [filterOpen, setFilterOpen] = useState(false);
  const q = usePlatformAudit({ action: actions.join(','), tenant_id: tenantIds.join(','), date_from: from, date_to: to, limit: 200 });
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

  const activeFilters = actions.length + tenantIds.length + (from || to ? 1 : 0);
  const clearFilters = () => { setActions([]); setTenantIds([]); setFrom(''); setTo(''); };

  const filterBar = (
    <div className="flex justify-end">
      <FilterButton count={activeFilters} onClick={() => setFilterOpen(true)} />
      <FilterDrawer open={filterOpen} onClose={() => setFilterOpen(false)} onClear={clearFilters}>
        <CheckGroup label={t('audit.colAction', 'Amal')} value={actions} onChange={setActions} options={actionOptions} />
        <CheckGroup label={t('audit.tenant', 'Tenant')} value={tenantIds} onChange={setTenantIds} options={tenantOptions} />
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{t('audit.period', 'Davr')}</div>
          <DateRangePicker from={from} to={to} max={todayISO()}
                           onChange={(r) => { setFrom(r.from); setTo(r.to); }} />
        </div>
      </FilterDrawer>
    </div>
  );

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.audit').toUpperCase()}`}
          title={t('nav.audit')}
          subtitle={t('audit.showing', { shown: rows.length, total: q.data?.total ?? 0, defaultValue: "{{total}} ta yozuv · {{shown}} tasi ko'rsatildi" })}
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
          subtitle={t('audit.showing', { shown: rows.length, total: q.data?.total ?? 0, defaultValue: "{{total}} ta yozuv · {{shown}} tasi ko'rsatildi" })}
        />
      </div>
      <div className="mb-4 rounded-card border border-line bg-surface p-3 md:p-4">{filterBar}</div>

      {q.isLoading ? (
        <SkeletonList rows={8} />
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
          <FileClock size={20} className="text-muted" />
          <h3 className="text-lg font-semibold">{t('audit.emptyTitle', "Audit jurnali bo'sh")}</h3>
          <p className="max-w-md text-sm text-muted">{t('audit.emptyBody', "Foydalanuvchilar harakatlari shu yerda qayd etiladi (login, sotuv yaratish, to'lov tasdiqlash, va h.k.).")}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((a) => (
            <li key={a.id}>
              <RowCard
                leading={<span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink/5 text-ink-soft"><FileClock size={18} /></span>}
                title={<span className="font-mono text-[13px]">{a.action}</span>}
                subtitle={`${a.entity_type ?? '—'}${a.entity_id ? ` · ${a.entity_id.slice(0, 8)}` : ''}`}
                trailing={<span className="hidden text-[12px] tabular-nums text-muted sm:block">{shortDate(a.created_at)}</span>}
                onClick={() => setDetail(a)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal open={!!detail} onClose={() => setDetail(null)} title={t('audit.detailTitle', 'Audit yozuvi')}
        subtitle={detail ? <span className="font-mono text-xs">{detail.action}</span> : undefined}>
        {detail && (
          <DefList>
            <DefRow label={t('audit.colTime', 'Vaqt')}>{new Date(detail.created_at).toLocaleString()}</DefRow>
            <DefRow label={t('audit.colAction', 'Amal')}><span className="font-mono text-xs">{detail.action}</span></DefRow>
            <DefRow label={t('audit.colEntity', 'Obyekt')}>{detail.entity_type}</DefRow>
            <DefRow label={t('audit.entityId', 'Obyekt ID')}><span className="font-mono text-xs">{detail.entity_id}</span></DefRow>
            <DefRow label={t('audit.colActor', 'Aktor')}><span className="font-mono text-xs">{detail.actor_user_id}</span></DefRow>
            <DefRow label={t('audit.tenant', 'Tenant')}><span className="font-mono text-xs">{detail.tenant_id}</span></DefRow>
            <DefRow label="IP"><span className="font-mono text-xs">{detail.ip}</span></DefRow>
          </DefList>
        )}
      </DetailModal>
    </>
  );
}
