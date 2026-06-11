import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Loader2, Search, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { MobileHeader } from '@/components/mobile/primitives';
import { inputCls } from '@/components/ui/Modal';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { usePlatformSegments, usePlatformUsers, type SegmentRow } from '@/lib/queries';

const PAGE = 50;

function segLabel(s: SegmentRow, lng: string): string {
  return lng.startsWith('ru') ? s.label_ru : s.label_uz;
}

/** Platform → the full Muddato user directory, filterable by segment + search.
 *  Doubles as the audience picker reference for the broadcast composer. */
export default function PlatformUsersPage() {
  const { t, i18n } = useTranslation();
  const lng = i18n.language;
  const segs = usePlatformSegments();
  const [segment, setSegment] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);

  const users = usePlatformUsers({ segment, q, limit: PAGE, offset: page * PAGE });
  const items = users.data?.items ?? [];
  const total = users.data?.total ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / PAGE) - 1);

  const pick = (key: string) => { setSegment(key); setPage(0); };
  const subtitle = t('platformUsers.subtitle', "Barcha Muddato foydalanuvchilari");

  return (
    <>
      <div className="hidden md:block">
        <PageHeader kicker="PLATFORM · USERS" title={t('nav.users', 'Foydalanuvchilar')} subtitle={subtitle} />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.users', 'Foydalanuvchilar')} subtitle={subtitle} />
      </div>

      {/* Segment chips (with live recipient counts) */}
      {/* (#408) An errored segments call previously rendered an empty chip row
          indistinguishable from "no segments" — surface it with a retry. */}
      {segs.isError && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-[13px] text-danger">
          {t('platformBroadcasts.segmentsError', 'Segmentlar yuklanmadi')}
          <Button variant="outline" size="sm" onClick={() => segs.refetch()}>
            {t('common.retry', 'Qayta urinish')}
          </Button>
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        {(segs.data ?? []).map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => pick(s.key)}
            aria-pressed={segment === s.key}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-[13px] font-medium',
              segment === s.key
                ? 'border-ink bg-ink text-white'
                : 'border-line bg-surface text-ink-soft hover:border-ink/30',
            )}
          >
            {segLabel(s, lng)}
            <span className={cn('tabular-nums', segment === s.key ? 'text-white/70' : 'text-muted')}>{s.count}</span>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          className={cn(inputCls, 'pl-9')}
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(0); }}
          placeholder={t('platformUsers.search', 'Ism, telefon yoki username…') ?? ''}
        />
      </div>

      <section className="card overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-line px-5 py-3 text-sm">
          <span className="font-semibold inline-flex items-center gap-1.5">
            <Users size={15} className="text-accent" /> {total} {t('platformUsers.count', 'foydalanuvchi')}
          </span>
          {users.isFetching && <Loader2 size={14} className="animate-spin text-muted" />}
        </div>

        {users.isLoading ? (
          <div className="grid place-items-center p-8"><Loader2 className="animate-spin text-accent" /></div>
        ) : users.isError ? (
          /* (#408) A failed users fetch previously collapsed into "Topilmadi". */
          <div className="p-4"><ErrorCard onRetry={() => users.refetch()} /></div>
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">{t('platformUsers.empty', 'Topilmadi')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((u) => {
              const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || (u.telegram_username ? `@${u.telegram_username}` : `#${u.telegram_id}`);
              return (
                <li key={u.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{name}</span>
                      {u.is_client && <Badge tone="success">{t('platformUsers.client', 'Mijoz')}</Badge>}
                      {u.platform_role && <Badge tone="ink">{t(`platformAdmins.roles.${u.platform_role}`, u.platform_role)}</Badge>}
                    </div>
                    <div className="truncate text-[12px] text-muted">
                      {u.phone || '—'}
                      {u.telegram_username ? ` · @${u.telegram_username}` : ''}
                      {u.memberships.length ? ` · ${u.memberships.map((m) => `${m.tenant} (${m.role})`).join(', ')}` : ''}
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] uppercase tabular-nums text-muted">{u.locale}</span>
                </li>
              );
            })}
          </ul>
        )}

        {lastPage > 0 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[13px]">
            <button type="button" disabled={page <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}
                    aria-label={t('common.prev', 'Oldingi') ?? 'prev'}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-ink-soft disabled:opacity-40 hover:bg-ink/5">
              <ChevronLeft size={16} /> {t('common.prev', 'Oldingi')}
            </button>
            <span className="tabular-nums text-muted">{page + 1} / {lastPage + 1}</span>
            <button type="button" disabled={page >= lastPage} onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                    aria-label={t('common.next', 'Keyingi') ?? 'next'}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-ink-soft disabled:opacity-40 hover:bg-ink/5">
              {t('common.next', 'Keyingi')} <ChevronRight size={16} />
            </button>
          </div>
        )}
      </section>
    </>
  );
}

function Badge({ children, tone }: { children: React.ReactNode; tone: 'success' | 'ink' }) {
  return (
    <span className={cn(
      'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase',
      tone === 'success' ? 'bg-success/15 text-success' : 'bg-ink/10 text-ink',
    )}>{children}</span>
  );
}
