import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { usePlatformPlans, type PlanRow } from '@/lib/queries';
import { useCreatePlan, useDeletePlan } from '@/lib/mutations';
import { money } from '@/lib/format';
import { useParams } from 'react-router-dom';
import { MobileHeader } from '@/components/mobile/primitives';
import { EditPlanModal } from './_modals/EditPlanModal';

const ALL_CODES = ['trial', 'lite', 'pro', 'custom'] as const;

export default function PlatformPlansPage() {
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const lng = (locale ?? i18n.language) as 'uz' | 'ru';
  const [editing, setEditing] = useState<PlanRow | null>(null);
  const query = usePlatformPlans();
  const plans = query.data ?? [];
  const createPlan = useCreatePlan();
  const deletePlan = useDeletePlan();

  const existingCodes = new Set(plans.map((p) => p.code));
  const missingCodes = ALL_CODES.filter((c) => !existingCodes.has(c));

  const onAdd = async () => {
    const code = missingCodes[0];
    if (!code) {
      alert(t('platformPlans.allExist', "Barcha to'rt tarif (trial/lite/pro/custom) allaqachon mavjud."));
      return;
    }
    try {
      await createPlan.mutateAsync({ code, name_uz: code.toUpperCase(), name_ru: code.toUpperCase(), price_monthly: 0 });
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      alert(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const onDelete = async (code: string) => {
    if (!confirm(t('platformPlans.deleteConfirm', "Bu tarifni o'chirishni istaysizmi?"))) return;
    try {
      await deletePlan.mutateAsync(code);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      const detail = e.response?.data?.detail;
      alert(detail === 'plan_in_use'
        ? t('platformPlans.inUse', "Bu tarifdan foydalanayotgan bizneslar bor — avval ularni boshqa tarifga o'tkazing.")
        : (detail ?? t('common.errorLoading')));
    }
  };

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`PLATFORM · ${t('nav.plans').toUpperCase()}`}
          title={t('nav.plans')}
          subtitle={t('platformPlans.subtitle')}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" disabled={createPlan.isPending || missingCodes.length === 0} onClick={onAdd}>
                {createPlan.isPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                {t('platformPlans.add', 'Yangi tarif')}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader
          title={t('nav.plans')}
          subtitle="Trial / Lite / Pro / Custom"
          onAdd={missingCodes.length === 0 ? undefined : onAdd}
          addLabel={t('platformPlans.add', 'Yangi tarif')}
        />
      </div>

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
              {p.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge>}
            </div>
            <h3 className="mt-3 text-xl font-semibold">{lng === 'ru' ? p.name_ru : p.name_uz}</h3>
            <div className="mt-3 flex items-baseline gap-1">
              <span className="text-[28px] font-semibold tabular-nums tracking-tight">{money(p.price_monthly)}</span>
              <span className="text-xs text-muted">UZS / oy</span>
            </div>
            {p.max_active_installments !== null && (
              <p className="mt-2 text-sm text-ink-soft">{p.max_active_installments} {t('platformPlans.activeCap', "ta faol bo'lib to'lashgacha")}</p>
            )}
            <p className="mt-3 text-sm text-ink-soft">{lng === 'ru' ? p.description_ru : p.description_uz}</p>
            <div className="mt-auto flex gap-2 pt-4">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => setEditing(p)}>
                <Pencil size={14} /> Tahrirlash
              </Button>
              <Button
                variant="outline" size="sm"
                className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
                disabled={deletePlan.isPending}
                onClick={() => onDelete(p.code)}
                aria-label={t('common.delete', "O'chirish")}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          </article>
        ))}
      </div>

      <EditPlanModal open={!!editing} onClose={() => setEditing(null)} plan={editing} />
    </>
  );
}
