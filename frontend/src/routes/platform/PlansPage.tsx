import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { usePlatformPlans, type PlanRow } from '@/lib/queries';
import { useCreatePlan, useDeletePlan } from '@/lib/mutations';
import { money } from '@/lib/format';
import { MobileHeader } from '@/components/mobile/primitives';
import { confirmDialog, toast } from '@/lib/feedback';
import { EditPlanModal } from './_modals/EditPlanModal';

const ALL_CODES = ['trial', 'lite', 'pro', 'custom'] as const;

/**
 * Plan management — a table (not pricing cards): the operator compares plans
 * horizontally (price / active-limit / status) and edits inline, rather than
 * the customer-facing pricing-card metaphor this used to borrow.
 */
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
      toast.info(t('platformPlans.allExist', "Barcha to'rt tarif (trial/lite/pro/custom) allaqachon mavjud."));
      return;
    }
    try {
      await createPlan.mutateAsync({ code, name_uz: code.toUpperCase(), name_ru: code.toUpperCase(), price_monthly: 0 });
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const onDelete = async (code: string) => {
    if (!(await confirmDialog({ message: t('platformPlans.deleteConfirm', "Bu tarifni o'chirishni istaysizmi?"), danger: true, confirmLabel: t('common.delete') }))) return;
    try {
      await deletePlan.mutateAsync(code);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      const detail = e.response?.data?.detail;
      toast.error(detail === 'plan_in_use'
        ? t('platformPlans.inUse', "Bu tarifdan foydalanayotgan bizneslar bor — avval ularni boshqa tarifga o'tkazing.")
        : (detail ?? t('common.errorLoading')));
    }
  };

  const columns: Column<PlanRow>[] = [
    {
      key: 'plan', label: t('platformPlans.colPlan'), width: '1.4fr',
      render: (p) => (
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="text-[11px] font-medium uppercase tracking-kicker text-accent">{p.code}</span>
            {p.is_active
              ? <Badge tone="success">{t('common.active')}</Badge>
              : <Badge tone="neutral">{t('common.inactive')}</Badge>}
          </span>
          <span className="mt-0.5 block truncate font-medium">{lng === 'ru' ? p.name_ru : p.name_uz}</span>
        </span>
      ),
    },
    {
      key: 'price', label: t('platformPlans.colPrice'), width: '180px',
      render: (p) => (
        <span className="tabular-nums">
          {money(p.price_monthly)} <span className="text-xs text-muted">UZS/oy</span>
        </span>
      ),
    },
    {
      key: 'limit', label: t('platformPlans.colLimit'), width: '200px',
      render: (p) => (
        <span className="text-sm text-ink-soft">
          {p.max_active_installments != null ? `${p.max_active_installments} ${t('platformPlans.activeCap')}` : '∞'}
        </span>
      ),
    },
    {
      key: 'actions', label: '', width: '110px', align: 'right',
      render: (p) => (
        <div className="flex justify-end gap-1.5">
          <button onClick={() => setEditing(p)} title={t('common.edit')}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink-soft hover:text-ink hover:bg-ink/5">
            <Pencil size={14} />
          </button>
          <button onClick={() => onDelete(p.code)} disabled={deletePlan.isPending} title={t('common.delete')}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)] disabled:opacity-40">
            <Trash2 size={14} />
          </button>
        </div>
      ),
    },
  ];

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

      <DataTable
        columns={columns}
        rows={plans}
        isLoading={query.isLoading}
        isError={query.isError}
        rowKey={(r) => r.id}
        emptyTitle={t('platformPlans.emptyTitle')}
        emptyBody={t('platformPlans.emptyBody')}
      />

      <EditPlanModal open={!!editing} onClose={() => setEditing(null)} plan={editing} />
    </>
  );
}
