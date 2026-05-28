import { useTranslation } from 'react-i18next';
import { CreditCard, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { StatusBadge } from '@/components/ui/Badge';
import { useTenantInstallments, type InstallmentRow } from '@/lib/queries';
import { money, shortDate } from '@/lib/format';
import { EmptyCard } from './CustomersPage';

export default function TenantInstallmentsPage() {
  const { t } = useTranslation();
  const query = useTenantInstallments();
  const rows = query.data?.items ?? [];

  return (
    <>
      <PageHeader
        kicker={`BUSINESS · ${t('nav.installments').toUpperCase()}`}
        title={t('nav.installments')}
        subtitle={`${query.data?.total ?? 0} ta bo'lib to'lash`}
        actions={
          <DesktopActionBar>
            <Button variant="primary" size="md"><Plus size={16} /> {t('common.newInstallment')}</Button>
          </DesktopActionBar>
        }
      />

      <div className="card overflow-hidden p-0">
        <div className="hidden grid-cols-[160px_140px_120px_160px_120px_140px] gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid">
          <span>Kod</span><span>Asosiy summa</span><span>Status</span><span>Jadval</span><span>To'langan</span><span className="text-right">Keyingi</span>
        </div>
        {query.isLoading && <div className="px-6 py-12 text-center text-sm text-muted">Yuklanmoqda…</div>}
        {!query.isLoading && rows.length === 0 && (
          <EmptyCard
            icon={<CreditCard size={20} className="text-muted" />}
            title="Birinchi sotuvni boshlang"
            body="Mahsulot va mijozni tanlang, oy sonini belgilang — Muddato avtomatik grafik tuzadi."
          />
        )}
        <ul>
          {rows.map((i) => <InstallmentRowItem key={i.id} i={i} />)}
        </ul>
      </div>
    </>
  );
}

function InstallmentRowItem({ i }: { i: InstallmentRow }) {
  return (
    <li className="grid grid-cols-1 gap-2 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[160px_140px_120px_160px_120px_140px] md:items-center md:gap-4">
      <span className="font-mono text-sm">{i.reference ?? i.id.slice(0, 8)}</span>
      <span className="tabular-nums text-sm">{money(i.principal)} UZS</span>
      <StatusBadge status={i.status} />
      <span className="text-sm text-ink-soft">{i.paid_count}/{i.months} · {money(i.monthly_amount)} UZS/oy</span>
      <span className="tabular-nums text-sm">{money(i.paid_amount)} UZS</span>
      <span className="text-sm text-muted md:text-right">{shortDate(i.next_due_date)}</span>
    </li>
  );
}
