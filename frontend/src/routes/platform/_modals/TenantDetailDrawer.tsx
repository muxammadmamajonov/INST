import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Check, Copy, CreditCard, Link2, Loader2, LogIn, Plus, Trash2, Wallet,
} from 'lucide-react';
import { Modal, inputCls } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import {
  useSetTenantStatus, useDeleteTenant, useTenantOwnerInvite,
  useTopupBalance, useSetTenantPlan,
} from '@/lib/mutations';
import { useTenantDetail, type TenantRow } from '@/lib/queries';
import { useSession } from '@/store/session';
import { money, shortDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import { confirmDialog, toast } from '@/lib/feedback';

interface Props { tenant: TenantRow | null; onClose: () => void }

const ALL_STATUSES = ['active', 'demo', 'suspended', 'blocked'] as const;
const PLANS = ['lite', 'pro', 'custom'] as const;

export function TenantDetailDrawer({ tenant, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const lng = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  const enterTenant = useSession((s) => s.enterTenant);
  const canManage = useSession((s) => s.canManagePlatform());

  const detail = useTenantDetail(tenant?.id ?? null);
  const d = detail.data;

  const setStatus = useSetTenantStatus();
  const del = useDeleteTenant();
  const ownerInvite = useTenantOwnerInvite();
  const topup = useTopupBalance();
  const setPlan = useSetTenantPlan();

  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [topupAmt, setTopupAmt] = useState('');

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
    try { await setPlan.mutateAsync({ id: tenant.id, plan_code: code }); toast.success(t('common.saved', 'Saqlandi')); }
    catch (ex) { fail(ex); }
  };
  const onStatus = async (s: string) => {
    if (s === d?.status) return;
    try { await setStatus.mutateAsync({ id: tenant.id, status: s }); }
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

      {/* Plan (platform override) */}
      <div className="mt-5">
        <div className="mb-2 flex items-center gap-2 text-[12px] uppercase tracking-wider text-muted"><CreditCard size={14} /> {t('platformTenants.colPlan')}</div>
        <div className="flex flex-wrap gap-2">
          {PLANS.map((p) => (
            <button key={p} onClick={() => onPlan(p)} disabled={setPlan.isPending}
                    className={cn('rounded-pill border px-4 py-2 text-[13px] font-semibold transition',
                      (d?.plan_code ?? tenant.plan_code) === p ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-ink/5')}>
              {p.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Status — segmented */}
      <div className="mt-5">
        <div className="mb-2 text-[12px] uppercase tracking-wider text-muted">{t('platformTenants.colStatus')}</div>
        <div className="grid grid-cols-4 gap-1.5">
          {ALL_STATUSES.map((s) => (
            <button key={s} onClick={() => onStatus(s)} disabled={setStatus.isPending}
                    className={cn('rounded-xl border px-2 py-2 text-[12px] font-semibold capitalize transition',
                      (d?.status ?? tenant.status) === s ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-ink/5')}>
              {t(`status.${s}`, s)}
            </button>
          ))}
        </div>
      </div>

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
    </Modal>
  );
}
