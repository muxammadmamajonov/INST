import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Layers, Plus } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { usePlatformPlans, type PlanRow } from '@/lib/queries';
import { money } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { toast } from '@/lib/feedback';
import { EditPlanModal } from './_modals/EditPlanModal';
import { CreatePlanModal } from './_modals/CreatePlanModal';
import { PlanDetailModal } from './_modals/PlanDetailModal';
import { DemoPlanModal } from './_modals/DemoPlanModal';

// Mirror of the backend MAX_PLANS cap (app/api/platform.py).
const MAX_PLANS = 5;

/**
 * Plan management — owner-defined plans (R36, free-form codes, capped at 5).
 * Cards open a read-only detail popup; the popup's footer has Edit + Delete.
 */
export default function PlatformPlansPage() {
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const lng = (locale ?? i18n.language) as 'uz' | 'ru';
  const [detail, setDetail] = useState<PlanRow | null>(null);
  const [editing, setEditing] = useState<PlanRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const query = usePlatformPlans();
  const plans = query.data ?? [];

  const atCap = plans.length >= MAX_PLANS;
  const onAdd = () => {
    if (atCap) { toast.info(t('platformPlans.limitReached', "Eng ko'pi 5 ta tarif yaratish mumkin.")); return; }
    setCreating(true);
  };

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.plans').toUpperCase()}`}
          title={t('nav.plans')}
          subtitle={`${t('platformPlans.subtitle')} · ${plans.length}/${MAX_PLANS}`}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" disabled={atCap} onClick={onAdd}>
                <Plus size={16} />
                {t('platformPlans.add', 'Yangi tarif')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader
          title={t('nav.plans')}
          subtitle={`${plans.length}/${MAX_PLANS} ${t('platformPlans.tariffs', 'tarif')}`}
          onAdd={atCap ? undefined : onAdd}
          addLabel={t('platformPlans.add', 'Yangi tarif')}
        />
      </div>

      {/* Demo plan — special, distinct from the 5 owner-defined plans */}
      <button type="button" onClick={() => setDemoOpen(true)}
              className="mb-4 flex w-full items-center justify-between gap-3 rounded-card border border-dashed border-accent/50 bg-[color:var(--c-accent-soft)] p-5 text-left transition hover:border-accent">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-kicker text-accent">{t('demoPlan.badge', 'Demo / sinov')}</div>
          <div className="mt-0.5 text-base font-semibold">{t('demoPlan.title', 'Demo (sinov) tarifi')}</div>
          <div className="mt-1 text-[12px] text-ink-soft">{t('demoPlan.cardHint', 'Sinov muddati, cheklovlar va tugash xatti-harakatini boshqaring')}</div>
        </div>
        <ChevronRight size={18} className="shrink-0 text-accent" />
      </button>

      {query.isLoading ? (
        <SkeletonList rows={4} />
      ) : query.isError ? (
        <ErrorCard onRetry={() => query.refetch()} />
      ) : (
        <ul className="space-y-2">
          {plans.map((p) => (
            <li key={p.id}>
              <RowCard
                leading={<span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Layers size={18} /></span>}
                title={lng === 'ru' ? p.name_ru : p.name_uz}
                subtitle={`${p.code.toUpperCase()} · ${p.max_active_installments != null ? p.max_active_installments : '∞'} ${t('platformPlans.activeCap')} · ${p.max_staff ?? 1} ${t('tenantStaff.colUser', 'xodim').toLowerCase()}`}
                leftBadge={p.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge>}
                trailing={<span className="text-sm font-semibold tabular-nums">{p.is_contact_sales ? t('platformPlans.contactPrice', 'Kelishiladi') : money(p.price_monthly)}</span>}
                onClick={() => setDetail(p)}
              />
            </li>
          ))}
        </ul>
      )}

      <PlanDetailModal
        plan={detail}
        onClose={() => setDetail(null)}
        onEdit={(p) => { setDetail(null); setEditing(p); }}
      />
      <EditPlanModal open={!!editing} onClose={() => setEditing(null)} plan={editing} />
      <CreatePlanModal open={creating} onClose={() => setCreating(false)} />
      <DemoPlanModal open={demoOpen} onClose={() => setDemoOpen(false)} />
    </>
  );
}
