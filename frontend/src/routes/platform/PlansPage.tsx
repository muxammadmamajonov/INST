import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Plus } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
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

      {query.isLoading && <div className="card p-10 text-center text-sm text-muted">{t('common.loading')}</div>}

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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => (
          <button key={p.id} type="button" onClick={() => setDetail(p)}
                  className="group flex flex-col rounded-card border border-line bg-surface p-5 text-left transition hover:border-ink/25 hover:shadow-pop">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium uppercase tracking-kicker text-accent">{p.code}</div>
                <div className="mt-0.5 truncate text-base font-semibold">{lng === 'ru' ? p.name_ru : p.name_uz}</div>
              </div>
              {p.is_active
                ? <Badge tone="success">{t('common.active')}</Badge>
                : <Badge tone="neutral">{t('common.inactive')}</Badge>}
            </div>

            <div className="mt-4 flex items-baseline gap-1 font-mono">
              {p.is_contact_sales ? (
                <span className="text-[20px] font-semibold tracking-tight">{t('platformPlans.contactPrice', 'Kelishiladi')}</span>
              ) : (
                <>
                  <span className="text-[26px] font-semibold tabular-nums tracking-tight">{money(p.price_monthly)}</span>
                  <span className="text-xs text-muted">UZS/{t('platformPlans.perMonthShort', 'oy')}</span>
                </>
              )}
            </div>
            <div className="mt-1 text-[12px] text-muted">
              {p.max_active_installments != null
                ? `${p.max_active_installments} ${t('platformPlans.activeCap')}`
                : `∞ ${t('platformPlans.activeCap')}`}
              {' · '}{p.max_staff ?? 1} {t('tenantStaff.colUser', 'xodim').toLowerCase()}
            </div>

            <div className="mt-4 flex items-center justify-end border-t border-line pt-3 text-muted">
              <ChevronRight size={16} />
            </div>
          </button>
        ))}
      </div>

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
