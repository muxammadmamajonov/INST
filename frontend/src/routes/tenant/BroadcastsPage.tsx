import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Megaphone, Send } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Badge } from '@/components/ui/Badge';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { RowCard } from '@/components/ui/RowCard';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { DetailModal, DefList, DefRow } from '@/components/ui/DetailModal';
import { MobileHeader } from '@/components/mobile/primitives';
import { toast, confirmDialog } from '@/lib/feedback';
import { useTenantBroadcasts, type BroadcastRow } from '@/lib/queries';
import { useCreateBroadcast, useDeleteBroadcast } from '@/lib/mutations';
import { shortDate } from '@/lib/format';
import { EmptyCard } from './CustomersPage';

/** Owner / manager — compose a one-off message and push it to customers over
 *  the Telegram bot. Delivery is immediate; past sends are read-only (reach only). */
export default function TenantBroadcastsPage() {
  const { t } = useTranslation();
  const query = useTenantBroadcasts();
  const rows = query.data?.items ?? [];
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<BroadcastRow | null>(null);
  const del = useDeleteBroadcast();
  const canDelete = detail != null && ['failed', 'draft', 'sent'].includes(detail.status);

  const onDelete = async () => {
    if (!detail) return;
    const ok = await confirmDialog({ danger: true, message: t('broadcasts.deleteConfirm', { defaultValue: "Bu xabarnomani o'chirasizmi?" }) });
    if (!ok) return;
    await del.mutateAsync(detail.id);
    toast.success(t('broadcasts.deleted', { defaultValue: "Xabarnoma o'chirildi" }));
    setDetail(null);
  };

  const subtitle = t('broadcasts.subtitle', { count: query.data?.total ?? 0, defaultValue: '{{count}} ta xabarnoma' });

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('nav.broadcasts').toUpperCase()}`}
          title={t('nav.broadcasts')}
          subtitle={subtitle}
          actions={
            <DesktopActionBar>
              <Button variant="primary" size="md" onClick={() => setOpen(true)}>
                <Megaphone size={16} /> {t('broadcasts.compose', { defaultValue: 'Yangi xabarnoma' })}
              </Button>
            </DesktopActionBar>
          }
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.broadcasts')} subtitle={subtitle}
                      onAdd={() => setOpen(true)} addLabel={t('broadcasts.compose', { defaultValue: 'Yangi xabarnoma' })} />
      </div>

      {query.isLoading ? (
        <SkeletonList rows={5} />
      ) : query.isError ? (
        <ErrorCard onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyCard icon={<Megaphone size={20} className="text-muted" />}
                   title={t('broadcasts.emptyTitle', { defaultValue: 'Hali xabarnoma yuborilmagan' })}
                   body={t('broadcasts.emptyBody', { defaultValue: "Mijozlaringizga aksiya, eslatma yoki yangilik haqida bitta xabar yuboring — Telegram bot orqali yetkaziladi." })} />
      ) : (
        <ul className="space-y-2">
          {rows.map((b) => (
            <li key={b.id}>
              <RowCard
                leading={<span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Megaphone size={18} /></span>}
                title={b.title}
                subtitle={b.body_uz}
                leftBadge={<StatusPill row={b} />}
                trailing={<span className="hidden text-[12px] tabular-nums text-muted sm:block">{shortDate(b.created_at ?? '')}</span>}
                onClick={() => setDetail(b)}
              />
            </li>
          ))}
        </ul>
      )}

      <DetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        size="lg"
        title={detail?.title ?? ''}
        subtitle={detail ? <StatusPill row={detail} /> : undefined}
        onDelete={canDelete ? onDelete : undefined}
        deleting={del.isPending}
      >
        {detail && (
          <div className="space-y-4">
            <p className="whitespace-pre-wrap text-sm text-ink">{detail.body_uz}</p>
            <DefList>
              <DefRow label={t('broadcasts.audience', 'Kimga')}>{t(`broadcasts.target.${detail.target}`, detail.target)}</DefRow>
              <DefRow label={t('broadcasts.sentN', { count: detail.sent_count, defaultValue: '{{count}} yuborildi' })}>
                <span className="text-success">{detail.sent_count}</span>
              </DefRow>
              <DefRow label={t('broadcasts.failedLabel', 'Yetmadi')}>{detail.failed_count > 0 ? <span className="text-danger">{detail.failed_count}</span> : null}</DefRow>
              <DefRow label={t('broadcasts.btnLabel', 'Tugma')}>
                {detail.button_label ? `${detail.button_label} → ${detail.button_url ?? ''}` : null}
              </DefRow>
              <DefRow label={t('customers.colJoined', 'Sana')}>{shortDate(detail.created_at ?? '')}</DefRow>
            </DefList>
          </div>
        )}
      </DetailModal>

      <ComposeModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function StatusPill({ row }: { row: BroadcastRow }) {
  const { t } = useTranslation();
  const tone = row.status === 'failed' ? 'danger' : row.status === 'sent' ? 'success' : 'warn';
  return <Badge tone={tone}>{t(`broadcasts.status.${row.status}`, row.status)}</Badge>;
}

function ComposeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateBroadcast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [target, setTarget] = useState<'all' | 'active'>('all');
  const [btnLabel, setBtnLabel] = useState('');
  const [btnUrl, setBtnUrl] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) { setTitle(''); setBody(''); setTarget('all'); setBtnLabel(''); setBtnUrl(''); setErr(null); }
  }, [open]);

  const submit = async () => {
    if (!title.trim() || !body.trim()) { setErr(t('broadcasts.needFields', { defaultValue: 'Sarlavha va matnni kiriting.' })); return; }
    if (btnUrl.trim() && !/^https?:\/\/.+/i.test(btnUrl.trim())) {
      setErr(t('broadcasts.badUrl', { defaultValue: "Tugma havolasi http(s):// bilan boshlanishi kerak." }));
      return;
    }
    setErr(null);
    // Irreversible mass-send — confirm first.
    const ok = await confirmDialog({
      title: t('broadcasts.confirmTitle', { defaultValue: 'Xabarnomani yuborish?' }),
      message: t('broadcasts.confirmBody', {
        defaultValue: target === 'all'
          ? 'Xabar barcha mijozlarga darhol yuboriladi. Buni ortga qaytarib bo\'lmaydi.'
          : 'Xabar faol mijozlarga darhol yuboriladi. Buni ortga qaytarib bo\'lmaydi.',
      }),
      confirmLabel: t('broadcasts.send', { defaultValue: 'Yuborish' }),
    });
    if (!ok) return;
    try {
      const res = await create.mutateAsync({
        title: title.trim(),
        body_uz: body.trim(),
        target,
        button_label: btnLabel.trim() || null,
        button_url: btnUrl.trim() || null,
      });
      toast.success(t('broadcasts.sentToast', { count: (res as BroadcastRow).sent_count, defaultValue: '{{count}} ta mijozga yuborildi' }));
      onClose();
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('broadcasts.compose', { defaultValue: 'Yangi xabarnoma' })}
           subtitle={t('broadcasts.composeSub', { defaultValue: 'Xabar Telegram bot orqali darhol yuboriladi.' })} size="lg"
           footer={
             <>
               <Button variant="outline" size="md" onClick={onClose}>{t('common.cancel')}</Button>
               <Button variant="primary" size="md" onClick={submit} disabled={create.isPending || !title.trim() || !body.trim()}>
                 {create.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                 {t('broadcasts.send', { defaultValue: 'Yuborish' })}
               </Button>
             </>
           }>
      <div className="grid gap-3">
        <Field label={t('broadcasts.title', { defaultValue: 'Sarlavha' })} required>
          <input className={inputCls} value={title} maxLength={160}
                 onChange={(e) => setTitle(e.target.value)} placeholder={t('broadcasts.titlePh', { defaultValue: 'Aksiya: 0% ustama!' })} />
        </Field>
        <Field label={t('broadcasts.body', { defaultValue: 'Matn' })} required>
          <textarea className={inputCls + ' min-h-[120px] resize-y py-2'} value={body} maxLength={4000}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={t('broadcasts.bodyPh', { defaultValue: 'Hurmatli mijoz! Shu hafta...' })} />
        </Field>
        <Field label={t('broadcasts.audience', { defaultValue: 'Kimga' })}>
          <Select
            value={target}
            onChange={(v) => setTarget(v as 'all' | 'active')}
            options={[
              { value: 'all', label: t('broadcasts.audienceAll', { defaultValue: 'Barcha mijozlar' }) },
              { value: 'active', label: t('broadcasts.audienceActive', { defaultValue: 'Faqat faol mijozlar' }) },
            ]}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('broadcasts.btnLabel', { defaultValue: 'Tugma matni (ixtiyoriy)' })}>
            <input className={inputCls} value={btnLabel} maxLength={64}
                   onChange={(e) => setBtnLabel(e.target.value)} placeholder={t('broadcasts.btnLabelPh', { defaultValue: 'Batafsil' })} />
          </Field>
          <Field label={t('broadcasts.btnUrl', { defaultValue: 'Tugma havolasi (ixtiyoriy)' })}>
            <input className={inputCls} value={btnUrl} maxLength={500} inputMode="url"
                   onChange={(e) => setBtnUrl(e.target.value)} placeholder="https://" />
          </Field>
        </div>
        {err && <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">{err}</div>}
      </div>
    </Modal>
  );
}
