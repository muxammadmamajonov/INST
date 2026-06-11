import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Bell, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { Skeleton, SkeletonList } from '@/components/ui/Skeleton';
import { useSession } from '@/store/session';
import {
  useMyInstallments, useMySummary, useMyNotifications, type MyInstallmentRow, type NotificationRow,
} from '@/lib/queries';
import { useMarkNotificationsRead } from '@/lib/mutations';
import { money } from '@/lib/format';
import { cn } from '@/lib/cn';
import { ProgressRing, SegmentBar } from '@/components/mobile/primitives';

/** Mijoz · Bosh sahifa — real /me/summary + /me/installments dan.
 *
 *  Cash-app style mobile layout (≤ 420px). The orange hero answers the one
 *  question a customer has — "what do I owe next?" — with the term ring and
 *  product context; the list below mirrors the design mockup with segmented
 *  progress bars and status pills.
 */
export default function ClientHomePage() {
  const { t, i18n } = useTranslation();
  const me = useSession((s) => s.me);
  const summary = useMySummary();
  const open = useMyInstallments('open');
  const completed = useMyInstallments('completed');
  const locale = (i18n.language?.startsWith('ru') ? 'ru' : 'uz') as 'uz' | 'ru';
  const nav = useNavigate();

  const s = summary.data;
  const firstOpen = (open.data ?? [])[0];
  const hasOpen = !!(open.data?.length);
  const notifs = useMyNotifications();
  const [notifOpen, setNotifOpen] = useState(false);

  // Determine hero state: due today vs. future vs. all clear (nothing due)
  const isDueToday = s && s.due_today !== '0';
  const isAllClear = s && s.due_today === '0' && !s.next_due_date;

  const heroAmount = s
    ? (isDueToday ? money(s.due_today) : money(s.next_due_amount))
    : '0';
  const heroSubtitle = s
    ? (isDueToday
        ? t('client.dueTodayMsg', 'Bugun to\'lash kerak')
        : s.next_due_date
          ? t('client.nextDueDateMsg', { date: s.next_due_date })
          : t('client.noPaymentNow'))
    : '';

  return (
    <div className="mx-auto w-full max-w-[440px]">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12px] text-muted">{firstOpen?.tenant_name ?? 'Muddato'}</div>
          <div className="mt-0.5 truncate text-2xl font-semibold tracking-tight">
            {t('client.greeting', { name: me?.firstName ?? '' })}
          </div>
        </div>
        <button onClick={() => setNotifOpen(true)}
                className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-ink-soft hover:bg-ink/5"
                aria-label={t('client.notifications', 'Bildirishnomalar')}>
          <Bell size={18} />
          {(notifs.data?.unread ?? 0) > 0 && (
            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
              {notifs.data!.unread > 9 ? '9+' : notifs.data!.unread}
            </span>
          )}
        </button>
      </header>

      {notifOpen && <NotificationsSheet onClose={() => setNotifOpen(false)} />}

      {/* ── Next-payment hero ─────────────────────────────────────────── */}
      <section className="mt-5 overflow-hidden rounded-card bg-accent p-6 text-white shadow-pop">
        <div className="text-[11px] font-medium uppercase tracking-kicker text-white/70">
          {t('client.nextPayment', 'Keyingi to\'lov')}
        </div>

        {/* (#365) Hero-shaped skeleton instead of a spinner — the amount and
            subtitle land without a layout jump. White-tinted to read on the
            accent background. */}
        {summary.isLoading && (
          <div className="mt-4 space-y-3" role="status" aria-busy="true">
            <Skeleton className="h-10 w-2/3 bg-white/25" />
            <Skeleton className="h-3.5 w-1/2 bg-white/20" />
          </div>
        )}

        {summary.isError && !summary.isLoading && (
          <div className="mt-4">
            <p className="text-sm text-white/90">{t('common.loadFailed')}</p>
            <button
              onClick={() => { summary.refetch(); open.refetch(); }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-pill bg-white/20 px-4 py-2 text-[13px] font-medium text-white hover:bg-white/30"
            >
              <RefreshCw size={13} /> {t('common.retry')}
            </button>
          </div>
        )}

        {s && !summary.isError && (
          <>
            {/* All-clear empty state: nothing due now, no future payments */}
            {isAllClear ? (
              <div className="mt-4 text-center">
                <div className="text-[13px] font-medium text-white">{heroSubtitle}</div>
                <div className="mt-3 text-[11px] text-white/70">
                  {t('client.allPaidUp', 'To\'lovlaringiz hamma qilib bo\'ldi')}
                </div>
              </div>
            ) : (
              <>
                {/* Normal/future payment state: show amount + details */}
                <div className="mt-2 flex items-baseline gap-1.5 font-mono leading-none">
                  <span className="text-[40px] font-semibold tabular-nums tracking-tight">{heroAmount}</span>
                  <span className="text-sm text-white/70">{t('billing.currency')}</span>
                </div>
                <div className="mt-2 text-[13px] text-white/85">{heroSubtitle}</div>

                {s.overdue_count > 0 && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-pill bg-white/15 px-3 py-1 text-[12px] font-medium">
                    <AlertTriangle size={12} /> {t('client.overdueCount', { n: s.overdue_count })}
                  </div>
                )}

                {firstOpen && (
                  <div className="mt-5 flex items-center gap-3.5">
                    <ProgressRing paid={firstOpen.paid_count} total={firstOpen.months} size={56} light />
                    <div className="min-w-0 flex-1 text-[11.5px] leading-snug text-white/85">
                      <div className="truncate">
                        {firstOpen.item_summary} · {t('client.monthsTerm', { n: firstOpen.months, defaultValue: '{{n}} oylik' })}
                      </div>
                      <div className="text-white/65">
                        {t('client.remainingShort', 'Qolgan')}: {money(firstOpen.remaining)} {t('billing.currency')}
                      </div>
                    </div>
                  </div>
                )}

                {hasOpen && (
                  <button
                    onClick={() => firstOpen && nav(`/${locale}/me/installments/${firstOpen.id}/pay`)}
                    className="mt-5 w-full rounded-pill bg-white py-3 text-sm font-semibold text-accent"
                  >
                    {t('client.payNow', 'To\'lash')}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </section>

      {/* ── Open installments ────────────────────────────────────────── */}
      <section className="mt-7">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[12px] font-semibold uppercase tracking-kicker text-muted">
            {t('client.myInstallments', 'Bo\'lib to\'lashlarim')}
          </h2>
          <span className="text-[11px] text-muted">
            {t('common.countItems', { n: open.data?.length ?? 0 })}
          </span>
        </div>

        {open.isLoading && <SkeletonList rows={2} />}
        {open.data && open.data.length === 0 && (
          <div className="rounded-card border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
            {t('client.noInstallmentsYet', 'Hozircha aktiv kreditingiz yo\'q.')}
          </div>
        )}

        <ul className="space-y-2.5">
          {(open.data ?? []).map((inst) => (
            <InstallmentCard key={inst.id} inst={inst} locale={locale} />
          ))}
        </ul>
      </section>

      {/* ── Completed ────────────────────────────────────────────────── */}
      {completed.data && completed.data.length > 0 && (
        <section className="mt-7">
          <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-kicker text-muted">
            {t('client.completed', 'Yopilgan kreditlar')}
          </h2>
          <ul className="space-y-2.5">
            {completed.data.slice(0, 5).map((inst) => (
              <InstallmentCard key={inst.id} inst={inst} locale={locale} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function InstallmentCard({
  inst, locale,
}: { inst: MyInstallmentRow; locale: 'uz' | 'ru' }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const overdue = inst.status === 'overdue';

  const isOpen = inst.status === 'active' || inst.status === 'overdue';
  return (
    <li className="rounded-card border border-line bg-surface p-4">
      <button
        onClick={() => nav(`/${locale}/me/installments/${inst.id}`)}
        className="block w-full text-left"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="truncate text-sm font-semibold tracking-tight">{inst.item_summary}</div>
          <StatusPill status={inst.status} />
        </div>

        <div className="mt-3">
          <SegmentBar paid={inst.paid_count} total={inst.months} tone={overdue ? 'danger' : 'ink'} />
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11.5px] text-muted">
          <span className="tabular-nums">
            {inst.paid_count}/{inst.months} · {t('client.remainingShort', 'Qolgan')} {money(inst.remaining)} {t('billing.currency')}
          </span>
          <ChevronRight size={14} className="text-muted/70" />
        </div>
      </button>

      {isOpen && (
        <button
          onClick={() => nav(`/${locale}/me/installments/${inst.id}/pay`)}
          className={cn('mt-3 w-full rounded-pill py-2.5 text-[13px] font-semibold text-white',
            overdue ? 'bg-danger' : 'bg-accent')}
        >
          {t('client.payNow', 'To\'lash')}
        </button>
      )}
    </li>
  );
}

function StatusPill({ status }: { status: MyInstallmentRow['status'] }) {
  const cls: Record<MyInstallmentRow['status'], string> = {
    active:    'bg-success/15 text-success',
    overdue:   'bg-danger/15 text-danger',
    completed: 'bg-ink/10 text-muted',
    cancelled: 'bg-ink/10 text-muted',
    draft:     'bg-ink/10 text-ink-soft',
  };
  const { t } = useTranslation();
  return (
    <span className={`shrink-0 rounded-pill px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${cls[status]}`}>
      {t(`status.${status}`, status)}
    </span>
  );
}

/** Full-screen notifications list. Marks everything read on open so the bell
 *  badge clears, but keeps the items visible. */
function NotificationsSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const q = useMyNotifications();
  const markRead = useMarkNotificationsRead();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if ((q.data?.unread ?? 0) > 0) markRead.mutate();
    return () => { document.body.style.overflow = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data?.unread]);

  const items = q.data?.items ?? [];
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-cream"
         style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
      <div className="flex items-center gap-2 border-b border-line bg-surface px-4 pb-3 pt-1">
        <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl text-ink-soft hover:bg-ink/5" aria-label={t('client.back', 'Orqaga')}>
          <ArrowLeft size={18} />
        </button>
        <span className="text-base font-semibold">{t('client.notifications', 'Bildirishnomalar')}</span>
      </div>
      <div className="flex-1 overflow-y-auto p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {q.isLoading && <div className="py-10 text-center text-sm text-muted"><Loader2 className="mx-auto animate-spin" size={18} /></div>}
        {!q.isLoading && items.length === 0 && (
          <div className="rounded-card border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">
            {t('client.noNotifications', 'Hozircha bildirishnoma yo‘q')}
          </div>
        )}
        <ul className="space-y-2">
          {items.map((n) => <NotifItem key={n.id} n={n} onNav={(link) => { onClose(); nav(link); }} />)}
        </ul>
      </div>
    </div>
  );
}

function NotifItem({ n, onNav }: { n: NotificationRow; onNav: (link: string) => void }) {
  const tappable = !!n.link && n.link.startsWith('/');
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold">{n.title}</span>
        {!n.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" />}
      </div>
      {n.body && <p className="mt-1 whitespace-pre-line text-[13px] text-ink-soft">{n.body.replace(/<[^>]+>/g, '')}</p>}
      <div className="mt-1 text-[11px] text-muted">{n.created_at.slice(0, 16).replace('T', ' ')}</div>
    </>
  );
  return (
    <li className="rounded-card border border-line bg-surface p-4">
      {tappable
        ? <button onClick={() => onNav(n.link!)} className="block w-full text-left">{body}</button>
        : body}
    </li>
  );
}
