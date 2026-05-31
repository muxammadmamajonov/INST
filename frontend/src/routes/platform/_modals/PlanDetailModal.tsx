import { useTranslation } from 'react-i18next';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useDeletePlan } from '@/lib/mutations';
import { money } from '@/lib/format';
import { confirmDialog, toast } from '@/lib/feedback';
import type { PlanRow } from '@/lib/queries';

interface Props {
  plan: PlanRow | null;
  onClose: () => void;
  onEdit: (p: PlanRow) => void;
}

/** Read-only plan detail popup. Close is the Modal's standard top-right X;
 *  Edit + Delete sit together at the bottom-right (footer). */
export function PlanDetailModal({ plan, onClose, onEdit }: Props) {
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const lng = (locale ?? i18n.language) as 'uz' | 'ru';
  const del = useDeletePlan();

  if (!plan) return null;

  const onDelete = async () => {
    if (!(await confirmDialog({
      message: t('platformPlans.deleteConfirm', "Bu tarifni o'chirishni istaysizmi?"),
      danger: true, confirmLabel: t('common.delete'),
    }))) return;
    try {
      await del.mutateAsync(plan.code);
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      const detail = e.response?.data?.detail;
      toast.error(detail === 'plan_in_use'
        ? t('platformPlans.inUse', "Bu tarifdan foydalanayotgan bizneslar bor — avval ularni boshqa tarifga o'tkazing.")
        : (detail ?? t('common.errorLoading')));
    }
  };

  const row = (label: string, value: string) => (
    <div className="flex items-center justify-between border-b border-line py-2.5 last:border-0">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="text-[14px] font-medium tabular-nums">{value}</span>
    </div>
  );
  const yesno = (v: boolean) => (v ? t('common.yes', 'Ha') : t('common.no', "Yo'q"));

  return (
    <Modal
      open={!!plan} onClose={onClose}
      title={`${lng === 'ru' ? plan.name_ru : plan.name_uz}`}
      subtitle={plan.code.toUpperCase()}
      size="md"
      footer={
        <>
          <Button variant="outline" size="md" type="button"
                  className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
                  disabled={del.isPending} onClick={onDelete}>
            {del.isPending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            {t('common.delete', "O'chirish")}
          </Button>
          <Button variant="primary" size="md" type="button" onClick={() => onEdit(plan)}>
            <Pencil size={14} /> {t('common.edit', 'Tahrirlash')}
          </Button>
        </>
      }
    >
      <div className="mb-4 flex items-baseline gap-1.5 font-mono">
        {plan.is_contact_sales ? (
          <span className="text-[24px] font-semibold tracking-tight">{t('platformPlans.contactPrice', 'Kelishiladi')}</span>
        ) : (
          <>
            <span className="text-[30px] font-semibold tabular-nums tracking-tight">{money(plan.price_monthly)}</span>
            <span className="text-xs text-muted">UZS/{t('platformPlans.perMonthShort', 'oy')}</span>
          </>
        )}
        <span className="ml-auto">
          {plan.is_active ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="neutral">{t('common.inactive')}</Badge>}
        </span>
      </div>

      <div className="rounded-card border border-line px-4">
        {row(t('platformPlans.activeCap', 'Faol limit'),
          plan.max_active_installments != null ? String(plan.max_active_installments) : '∞')}
        {row(t('tenantStaff.colUser', 'Xodim'), String(plan.max_staff ?? 1))}
        {row(t('platformPlans.broadcasts', 'Broadcast / oy'), String(plan.broadcasts_per_month ?? 0))}
        {row('SMS / oy', String(plan.sms_included_per_month ?? 0))}
        {row(t('platformPlans.botMode', 'Bot rejimi'), plan.bot_mode ?? 'shared')}
        {row(t('platformPlans.customDomain', 'Custom domen'), yesno(!!plan.allow_custom_domain))}
        {row(t('platformPlans.multiBranch', "Ko'p filial"), yesno(!!plan.multi_branch))}
        {row(t('platformPlans.reportsAdv', 'Kengaytirilgan hisobot'), yesno(!!plan.reports_advanced))}
      </div>

      {(lng === 'ru' ? plan.description_ru : plan.description_uz) && (
        <p className="mt-4 text-[13px] text-ink-soft">
          {lng === 'ru' ? plan.description_ru : plan.description_uz}
        </p>
      )}
    </Modal>
  );
}
