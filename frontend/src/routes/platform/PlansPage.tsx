import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { usePlatformPlans, type PlanRow } from '@/lib/queries';
import { money } from '@/lib/format';
import { useParams } from 'react-router-dom';
import { EditPlanModal } from './_modals/EditPlanModal';

export default function PlatformPlansPage() {
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const lng = (locale ?? i18n.language) as 'uz' | 'ru';
  const [editing, setEditing] = useState<PlanRow | null>(null);
  const query = usePlatformPlans();
  const plans = query.data ?? [];

  return (
    <>
      <PageHeader
        kicker={`PLATFORM · ${t('nav.plans').toUpperCase()}`}
        title={t('nav.plans')}
        subtitle="SaaS tariflari · Trial / Lite / Pro / Custom"
        actions={<DesktopActionBar />}
      />

      {query.isLoading && <div className="card p-10 text-center text-sm text-muted">Yuklanmoqda…</div>}
      {query.isError && (
        <div className="card p-10 text-center text-sm text-danger">
          Ma'lumot olinmadi · {(query.error as Error)?.message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => (
          <article key={p.id} className="card flex flex-col p-6">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-kicker text-accent">
                {p.code}
              </span>
              {p.is_active ? <Badge tone="success">Faol</Badge> : <Badge tone="neutral">Off</Badge>}
            </div>
            <h3 className="mt-3 text-xl font-semibold">{lng === 'ru' ? p.name_ru : p.name_uz}</h3>
            <div className="mt-3 flex items-baseline gap-1">
              <span className="text-[28px] font-semibold tabular-nums tracking-tight">{money(p.price_monthly)}</span>
              <span className="text-xs text-muted">UZS / oy</span>
            </div>
            {p.max_active_installments !== null && (
              <p className="mt-2 text-sm text-ink-soft">{p.max_active_installments} ta faol installment'gacha</p>
            )}
            <p className="mt-3 text-sm text-ink-soft">{lng === 'ru' ? p.description_ru : p.description_uz}</p>
            <Button variant="outline" size="sm" className="mt-auto" onClick={() => setEditing(p)}>
              <Pencil size={14} /> Tahrirlash
            </Button>
          </article>
        ))}
      </div>

      <EditPlanModal open={!!editing} onClose={() => setEditing(null)} plan={editing} />
    </>
  );
}
