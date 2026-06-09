import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Check, Copy, CreditCard, Link2, Loader2, LogIn, Plus, SlidersHorizontal, Trash2, Wallet,
} from 'lucide-react';
import { Modal, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { StatusBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import {
  useSetTenantStatus, useDeleteTenant, useTenantOwnerInvite,
  useTopupBalance, useSetTenantPlan,
} from '@/lib/mutations';
import { useTenantDetail, usePlatformPlans, type TenantRow } from '@/lib/queries';
import { PlanOverridesModal } from './PlanOverridesModal';
import { useSession } from '@/store/session';
import { money, shortDate } from '@/lib/format';
import { confirmDialog, toast } from '@/lib/feedback';

interface Props { tenant: TenantRow | null; onClose: () => void }

const ALL_STATUSES = ['active', 'demo', 'suspended', 'blocked'] as const;

// (#474) Renamed from TenantDetailDrawer — this renders a centered <Modal>, not
// a right-anchored drawer, so the name now matches the actual pattern.
export function TenantDetailModal({ tenant, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const enterTenant = useSession((s) => s.enterTenant);
  const canManage = useSession((s) => s.canManagePlatform());

  const detail = useTenantDetail(tenant?.id ?? null);
  const d = detail.data;
  const plans = usePlatformPlans();
  // Free-form plans (R36) + the built-in "trial" tier.
  const planOptions = [
    { value: 'trial', label: 'TRIAL' },
    ...(plans.data ?? []).map((p) => ({ value: p.code, label: p.code.toUpperCase() })),
  ];

  const setStatus = useSetTenantStatus();
  const del = useDeleteTenant();
  const ownerInvite = useTenantOwnerInvite();
  const topup = useTopupBalance();
  const setPlan = useSetTenantPlan();

  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [topupAmt, setTopupAmt] = useState('');
  const [overridesOpen, setOverridesOpen] = useState(false);

  useEffect(() => { setLink(null); setCopied(false); setTopupAmt(''); }, [tenant?.id]);
  if (!tenant) return null;

  const fail = (ex: unknown) => {
    const e = ex as { response?: { data?: { detail?: string } } };
    toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
  };

  const generate = async () => {
    try { setLink((await ownerInvite.mutateAsync(tenant.id)).share_url); } catch (ex) { fail(ex); }
  };
  const copyShare = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };
  const onTopup = async () => {
    const amt = Number(topupAmt.replace(/\D/g, ''));
    if (!amt) return;
    try { await topup.mutateAsync({ id: tenant.id, amount: amt }); setTopupAmt(''); toast.success(t('platformTenants.toppedUp', 'Balans to‘ldirildi')); }
    catch (ex) { fail(ex); }
  };
  const onPlan = async (code: string) => {
    if (code === d?.plan_code) return;
    // (#484) Explicit confirm before applying a plan change — billing-affecting,
    // so it must not auto-commit on select. Cancel reverts: the Select is
    // controlled by the server value (d?.plan_code), so it snaps back on re-render.
    const cur = (d?.plan_code ?? tenant.plan_code ?? '').toUpperCase() || '—';
    if (!(await confirmDialog({
      message: `${t('platformTenants.planChangeConfirm', "Tarifni o'zgartirilsinmi?")}  ${cur} → ${code.toUpperCase()}`,
      confirmLabel: t('common.change', "O'zgartirish"),
    }))) return;
    try { await setPlan.mutateAsync({ id: tenant.id, plan_code: code }); toast.success(t('common.saved', 'Saqlandi')); }
    catch (ex) { fail(ex); }
  };
  const onStatus = async (s: string) => {
    if (s === d?.status) return;
    // (#484) Explicit confirm — suspend/block cut off a tenant's access, so an
    // accidental select must not take effect silently. Danger styling for those.
    const cur = d?.status ?? tenant.status;
    const danger = s === 'blocked' || s === 'suspended';
    if (!(await confirmDialog({
      message: `${t('platformTenants.statusChangeConfirm', "Holatni o'zgartirilsinmi?")}  ${t(`status.${cur}`, cur)} → ${t(`status.${s}`, s)}`,
      danger,
      confirmLabel: t('common.change', "O'zgartirish"),
    }))) return;
    try { await setStatus.mutateAsync({ id: tenant.id, status: s }); toast.success(t('common.saved', 'Saqlandi')); }
    catch (ex) { fail(ex); }
  };
  const onEnter = () => {
    enterTenant(tenant.id, tenant.name);
    onClose();
    nav(`/${lng}/tenant/overview`);
  };
  const onDelete = async () => {
    if (!(await confirmDialog({ message: t('platformTenants.deleteConfirm', "Bu biznesni butunlay o'chirishni istaysizmi? Bu amalni qaytarib bo'lmaydi."), danger: true, confirmLabel: t('common.delete') }))) return;
    try { await del.mutateAsync(tenant.id); onClose(); } catch (ex) { fail(ex); }
  };

  const stat = (label: string, value: string) => (
    <div className="rounded-xl border border-line bg-cream px-3 py-2.5">
      <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-0.5 text-[15px] font-semibold tabular-nums">{value}</div>
    </div>
  );

  return (
    <Modal open={!!tenant} onClose={onClose} title={tenant.name} subtitle={tenant.slug} size="lg">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Avatar name={tenant.name} size="lg" />
        <div className="min-w-0">
          <div className="text-xl font-semibold tracking-tight">{tenant.name}</div>
          <div className="mt-1 flex items-center gap-2">
            <StatusBadge status={d?.status ?? tenant.status} />
            <span className="text-[12px] uppercase tracking-wider text-muted">{(d?.plan_code ?? tenant.plan_code)}</span>
            {d?.contact_phone && <><span className="text-muted">·</span><span className="text-[12px] text-ink-soft tabular-nums">{d.contact_phone}</span></>}
          </div>
        </div>
      </div>

      {/* Enter dashboard — support access */}
      <Button variant="primary" size="md" className="mt-5 w-full" onClick={onEnter}>
        <LogIn size={16} /> {t('platformTenants.enterDashboard', 'Boshqaruv paneliga kirish')}
      </Button>

      {/* Stats */}
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {detail.isLoading ? (
          <div className="col-span-full py-4 text-center text-sm text-muted">{t('common.loading')}</div>
        ) : d ? (
          <>
            {stat(t('platformTenants.statCustomers', 'Mijozlar'), String(d.stats.customers))}
            {stat(t('platformTenants.statContracts', 'Faol shartnoma'), String(d.stats.active_contracts))}
            {stat(t('platformTenants.statStaff', 'Xodimlar'), String(d.stats.staff))}
            {stat(t('platformTenants.statFinanced', 'Moliyalashtirilgan'), `${money(d.stats.financed)}`)}
            {stat(t('platformTenants.statReceived', 'Qabul qilingan'), `${money(d.stats.received)}`)}
            {stat(t('platformTenants.statCreated', 'Yaratilgan'), shortDate(d.created_at))}
          </>
        ) : null}
      </div>

      {canManage && (<>
      {/* Balance + top-up */}
      <div className="mt-5 rounded-card border border-line p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-wider text-muted"><Wallet size={14} /> {t('platformTenants.balance', 'Balans')}</div>
          <div className="text-lg font-semibold tabular-nums">{money(d?.balance ?? 0)} {t('billing.currency')}</div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <input className={inputCls} inputMode="numeric" value={topupAmt}
                 onChange={(e) => setTopupAmt(e.target.value.replace(/\D/g, ''))}
                 placeholder={t('platformTenants.topupPh', 'Summa, so‘m')} />
          <Button variant="outline" size="md" onClick={onTopup} disabled={topup.isPending || !topupAmt}>
            {topup.isPending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            {t('platformTenants.topup', 'To‘ldirish')}
          </Button>
        </div>
      </div>

      {/* Plan + status — compact editable selects (the header badges show the
          current values at a glance; these change them). */}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 text-[12px] font-medium text-muted">
          <span className="inline-flex items-center gap-1.5"><CreditCard size={14} /> {t('platformTenants.colPlan')}</span>
          <Select
            value={d?.plan_code ?? tenant.plan_code}
            disabled={setPlan.isPending}
            onChange={(v) => onPlan(v)}
            options={planOptions}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[12px] font-medium text-muted">
          <span>{t('platformTenants.colStatus')}</span>
          <Select
            value={d?.status ?? tenant.status}
            disabled={setStatus.isPending}
            onChange={(v) => onStatus(v as typeof ALL_STATUSES[number])}
            options={ALL_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`, s) }))}
          />
        </label>
      </div>

      {/* Per-customer custom plan terms */}
      {d && (
        <Button variant="outline" size="md" className="mt-3 w-full" onClick={() => setOverridesOpen(true)}>
          <SlidersHorizontal size={15} /> {t('platformTenants.customPlan', 'Maxsus shartlar (narx / limit / overage)')}
        </Button>
      )}

      {/* Owner invite link */}
      <div className="mt-5">
        <div className="mb-2 text-[12px] uppercase tracking-wider text-muted">{t('platformTenants.shareLink', 'Boshqaruv havolasi')}</div>
        {link ? (
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded-xl border border-line bg-cream px-3 py-2 font-mono text-[12px]">{link}</code>
            <Button size="sm" variant="outline" onClick={copyShare}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? t('common.copied', 'Nusxalandi') : t('common.copy', 'Nusxa olish')}
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={generate} disabled={ownerInvite.isPending}>
            {ownerInvite.isPending ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
            {t('platformTenants.genOwnerLink', 'Egasi uchun havola yaratish')}
          </Button>
        )}
      </div>

      {/* Delete */}
      <div className="mt-6 border-t border-line pt-4">
        <Button size="sm" variant="outline" className="border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]"
                disabled={del.isPending} onClick={onDelete}>
          {del.isPending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          {t('platformTenants.delete', "Biznesni o'chirish")}
        </Button>
      </div>
      </>)}

      {!canManage && (
        <div className="mt-5 rounded-xl border border-line bg-cream px-4 py-3 text-[12px] text-muted">
          {t('platform.supportReadOnly', 'Support rejimida — ko‘rish mumkin, o‘zgartirish faqat super-admin uchun.')}
        </div>
      )}

      {overridesOpen && <PlanOverridesModal tenant={d ?? null} onClose={() => setOverridesOpen(false)} />}
    </Modal>
  );
}
