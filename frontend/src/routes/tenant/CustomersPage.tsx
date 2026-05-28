import { useTranslation } from 'react-i18next';
import { Plus, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatusBadge } from '@/components/ui/Badge';
import { useTenantCustomers, type CustomerRow } from '@/lib/queries';
import { shortDate } from '@/lib/format';

export default function TenantCustomersPage() {
  const { t } = useTranslation();
  const query = useTenantCustomers();
  const rows = query.data?.items ?? [];

  return (
    <>
      <PageHeader
        kicker={`BUSINESS · ${t('nav.customers').toUpperCase()}`}
        title={t('nav.customers')}
        subtitle={`${query.data?.total ?? 0} ta mijoz`}
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md"><Plus size={16} /> Yangi mijoz</Button>
          </DesktopActionBar>
        }
      />

      <div className="card overflow-hidden p-0">
        <div className="hidden grid-cols-[1.4fr_180px_140px_120px_120px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid">
          <span>Mijoz</span>
          <span>Telefon</span>
          <span>Passport</span>
          <span>Status</span>
          <span className="text-right">Qo'shildi</span>
        </div>

        {query.isLoading && <div className="px-6 py-12 text-center text-sm text-muted">Yuklanmoqda…</div>}
        {query.isError && (
          <div className="px-6 py-12 text-center text-sm text-danger">
            Ma'lumot olinmadi · {(query.error as Error)?.message}
          </div>
        )}
        {!query.isLoading && rows.length === 0 && <EmptyCustomers />}

        <ul>
          {rows.map((c) => <CustomerRowItem key={c.id} c={c} />)}
        </ul>
      </div>
    </>
  );
}

function CustomerRowItem({ c }: { c: CustomerRow }) {
  return (
    <li className="grid grid-cols-[1fr_auto] gap-4 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[1.4fr_180px_140px_120px_120px] md:items-center">
      <div className="flex items-center gap-3 min-w-0">
        <Avatar name={c.full_name} size="sm" />
        <div className="min-w-0">
          <div className="truncate font-medium">{c.full_name}</div>
          <div className="truncate text-[12px] text-muted">{c.address ?? '—'}</div>
        </div>
      </div>
      <div className="text-right text-sm md:text-left md:text-ink-soft">{c.phone}</div>
      <div className="hidden text-sm text-ink-soft md:block">{c.passport_id ?? '—'}</div>
      <div className="hidden md:block"><StatusBadge status={c.status} /></div>
      <div className="hidden text-sm tabular-nums text-muted md:text-right md:block">{shortDate(c.created_at)}</div>
    </li>
  );
}

function EmptyCustomers() {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <Users size={20} className="text-muted" />
      <h3 className="text-lg font-semibold">Hali mijoz qo'shilmagan</h3>
      <p className="max-w-md text-sm text-muted">
        Birinchi mijozni qo'shing — Telegram orqali u bilan bog'lanasiz.
      </p>
    </div>
  );
}

// Re-export for InstallmentsPage / ProductsPage that need an empty state.
export function EmptyCard({
  icon, title, body,
}: { icon?: React.ReactNode; title: string; body: string }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
      {icon}
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="max-w-md text-sm text-muted">{body}</p>
    </div>
  );
}
