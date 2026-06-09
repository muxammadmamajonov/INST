/* eslint-disable react-refresh/only-export-components -- UI-kit module: the
   filter components are colocated with the shared matchesDatePreset() helper
   used across route pages. The rule only guards dev-time Fast Refresh. */
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { isInsideTelegramClient } from '@/lib/telegram';
import { useFocusTrap } from '@/hooks/useFocusTrap';

/** A "Filtr" trigger button with an active-count badge. */
export function FilterButton({ count, onClick, label }: { count: number; onClick: () => void; label?: string }) {
  const { t } = useTranslation();
  return (
    <button onClick={onClick}
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink-soft hover:border-ink/30 hover:text-ink">
      <SlidersHorizontal size={15} />
      {label ?? t('common.filter', 'Filtr')}
      {count > 0 && (
        <span className="grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-ink px-1 text-[11px] font-semibold text-white">{count}</span>
      )}
    </button>
  );
}

/** Right-side slide-in filter panel (works on mobile). Children are the filter
 *  controls; the footer has Clear + Apply. */
export function FilterDrawer({ open, onClose, onClear, children, title }: {
  open: boolean; onClose: () => void; onClear?: () => void; children: React.ReactNode; title?: string;
}) {
  const { t } = useTranslation();
  const panelRef = useRef<HTMLElement>(null);
  useFocusTrap(panelRef, open, onClose);  // (#161) Esc + focus-trap + return + scroll-lock
  if (!open) return null;
  // Clear Telegram's floating controls at the very top.
  const topPad = isInsideTelegramClient() ? 'calc(env(safe-area-inset-top) + 3.75rem)' : '0px';
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-ink/30 backdrop-blur-sm" aria-label={t('common.close', 'Yopish')} onClick={onClose} />
      <aside ref={panelRef} className="relative flex h-full w-[min(22rem,92vw)] flex-col border-l border-line bg-cream shadow-pop"
             style={{ paddingTop: topPad }}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold">{title ?? t('common.filter', 'Filtr')}</h2>
          <button onClick={onClose} className="grid h-9 w-9 tap-target place-items-center rounded-xl border border-line text-ink-soft hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex items-center justify-between gap-2 border-t border-line px-5 py-3">
          <Button variant="ghost" size="md" onClick={onClear}>{t('common.clear', 'Tozalash')}</Button>
          {/* (#654) Filters apply live as options are tapped, so the primary
              action is a close/done affordance — not a draft "Apply" step. */}
          <Button variant="primary" size="md" onClick={onClose}>{t('common.done', 'Tayyor')}</Button>
        </div>
      </aside>
    </div>
  );
}

/** Single-choice pill group — the standard way to pick one value (status, etc.). */
export function RadioGroup<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label}>
      <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
                  className={cn('inline-flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-sm transition',
                    value === o.value ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:border-ink/30')}>
            {o.label}
            {o.count != null && o.count > 0 && (
              <span className={cn('grid h-4 min-w-[1rem] place-items-center rounded-full px-1 text-[10px] font-semibold',
                value === o.value ? 'bg-white/20 text-white' : 'bg-ink/10 text-ink')}>{o.count}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export type DatePreset = 'all' | 'today' | '7d' | '30d' | '90d';

/** Single-choice "by time" filter. Presets cover the common windows; pages map
 *  the chosen preset to a date field via {@link matchesDatePreset}. */
export function DateRangeGroup({ label, value, onChange }: {
  label?: string; value: DatePreset; onChange: (v: DatePreset) => void;
}) {
  const { t } = useTranslation();
  const opts: { value: DatePreset; label: string }[] = [
    { value: 'all',   label: t('common.all', 'Barchasi') },
    { value: 'today', label: t('filters.today', 'Bugun') },
    { value: '7d',    label: t('filters.last7', "7 kun") },
    { value: '30d',   label: t('filters.last30', '30 kun') },
    { value: '90d',   label: t('filters.last90', '90 kun') },
  ];
  return (
    <div>
      <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{label ?? t('filters.byTime', 'Vaqt bo‘yicha')}</div>
      <div className="flex flex-wrap gap-1.5">
        {opts.map((o) => (
          <button key={o.value} type="button" onClick={() => onChange(o.value)}
                  className={cn('rounded-pill border px-3 py-1.5 text-sm transition',
                    value === o.value ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:border-ink/30')}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** True if an ISO timestamp falls within the chosen preset window (client-side). */
export function matchesDatePreset(iso: string | null | undefined, preset: DatePreset): boolean {
  if (preset === 'all') return true;
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  const now = new Date();
  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return t >= start;
  }
  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
  return t >= now.getTime() - days * 86_400_000;
}

/** A labelled group of checkable option rows (no dropdown). */
export function CheckGroup({ label, options, value, onChange }: {
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const toggle = (v: string) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div role="group" aria-label={label}>
      <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className="space-y-1">
        {options.map((o) => {
          const sel = value.includes(o.value);
          return (
            <button key={o.value} type="button" role="checkbox" aria-checked={sel} onClick={() => toggle(o.value)}
                    className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition',
                      sel ? 'border-ink bg-ink/5 text-ink' : 'border-line text-ink-soft hover:border-ink/30')}>
              <span className="min-w-0 truncate">{o.label}</span>
              <span className={cn('grid h-4 w-4 shrink-0 place-items-center rounded border', sel ? 'border-ink bg-ink text-white' : 'border-line')}>
                {sel && <Check size={12} />}
              </span>
            </button>
          );
        })}
        {options.length === 0 && <div className="text-[12px] text-muted">—</div>}
      </div>
    </div>
  );
}
