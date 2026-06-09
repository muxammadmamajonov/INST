import { useState, type ReactNode } from 'react';
import { ArrowLeft, Plus, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Collapsed status filter — a single button that opens an advanced panel.
 * Replaces always-open chip rows so lists aren't crowded by filter UI.
 * The first option is treated as the neutral "all" state (no active styling).
 */
export function FilterMenu<T extends string>({
  value, onChange, options, label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { key: T; label: string; count?: number }[];
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const neutral = options[0]?.key;
  const isActive = value !== neutral;
  const current = options.find((o) => o.key === value);
  return (
    <div className="relative mb-4 w-fit">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex h-10 items-center gap-2 rounded-pill border px-4 text-sm font-medium transition',
          isActive ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-soft hover:text-ink',
        )}
      >
        <SlidersHorizontal size={15} />
        {label}
        {isActive && current && (
          <span className="rounded-pill bg-white/20 px-2 py-0.5 text-[11px] font-semibold">{current.label}</span>
        )}
      </button>
      {open && (
        <>
          <button type="button" aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-20 cursor-default" />
          <div className="absolute left-0 z-30 mt-2 w-60 rounded-card border border-line bg-surface p-2 shadow-pop">
            {options.map((o) => (
              <button
                key={o.key}
                onClick={() => { onChange(o.key); setOpen(false); }}
                className={cn(
                  'flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition',
                  value === o.key ? 'bg-ink text-white' : 'text-ink-soft hover:bg-ink/5',
                )}
              >
                <span>{o.label}</span>
                {o.count != null && (
                  <span className={cn('text-[11px] tabular-nums', value === o.key ? 'text-white/70' : 'text-muted')}>{o.count}</span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Compact mobile page header — optional back button, subtitle kicker + title,
 * and an optional accent "+" action (or any custom action node).
 */
export function MobileHeader({
  title, onAdd, onBack, action, addLabel,
}: {
  // (#205) `subtitle` is accepted for caller-compat but no longer rendered — the
  // stat strings (Demo tenant · Nta mijoz · …) were noise above the title, and the
  // desktop PageHeader already drops them.
  title: string; subtitle?: string; onAdd?: () => void; onBack?: () => void;
  action?: ReactNode; addLabel?: string;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {onBack && (
          <button onClick={onBack} className="grid h-9 w-9 tap-target shrink-0 place-items-center rounded-xl text-ink-soft hover:bg-ink/5" aria-label={addLabel ?? 'back'}>
            <ArrowLeft size={18} />
          </button>
        )}
        <div className="min-w-0">
          <div className="truncate text-2xl font-semibold tracking-tight">{title}</div>
        </div>
      </div>
      {action}
      {!action && onAdd && (
        <button onClick={onAdd} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[color:var(--c-accent-fill)] text-white shadow-pop" aria-label={addLabel ?? 'add'}>
          <Plus size={20} />
        </button>
      )}
    </div>
  );
}

/** Horizontally-scrollable pill filter chips with optional counts. */
export function FilterChips<T extends string>({
  value, onChange, options,
}: { value: T; onChange: (v: T) => void; options: { key: T; label: string; count?: number }[] }) {
  return (
    <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            'shrink-0 rounded-pill px-3.5 py-1.5 text-[12px] font-semibold transition',
            value === o.key ? 'bg-ink text-white' : 'border border-line bg-surface text-ink-soft',
          )}
        >
          {o.label}
          {o.count != null && <span className={value === o.key ? ' text-white/60' : ' text-muted'}> {o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Small stat tile with a colored status dot — used in mobile dashboard grids. */
export function StatTile({
  dot, label, value, sub,
}: { dot: string; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-center gap-1.5">
        <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />
        <span className="text-[11px] text-muted">{label}</span>
      </div>
      <div className="mt-1.5 font-mono text-[18px] font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-[10.5px] text-muted">{sub}</div>}
    </div>
  );
}

/**
 * Circular term-progress dial (paid / total). Matches the mockup's payment ring.
 * `light` renders white-on-translucent for use inside dark/accent hero cards.
 */
export function ProgressRing({
  paid, total, size = 56, stroke = 5, light = false,
}: { paid: number; total: number; size?: number; stroke?: number; light?: boolean }) {
  const radius = (size - stroke) / 2 - 1;
  const circ = 2 * Math.PI * radius;
  const pct = total > 0 ? Math.min(1, Math.max(0, paid / total)) : 0;
  const track = light ? 'rgba(255,255,255,0.22)' : 'var(--c-line, #e7e2da)';
  const fill = light ? '#ffffff' : 'var(--c-accent)';
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={fill}
          strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${circ * pct} ${circ}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-[11px] font-semibold tabular-nums">
        {paid}/{total}
      </div>
    </div>
  );
}

/**
 * Segmented installment progress bar — one segment per period, filled up to `paid`.
 * Falls back to a single continuous bar when there are too many periods to show
 * individual segments cleanly.
 */
export function SegmentBar({
  paid, total, tone = 'ink',
}: { paid: number; total: number; tone?: 'ink' | 'danger' }) {
  const filled = tone === 'danger' ? 'bg-danger' : 'bg-ink';
  if (total > 18 || total <= 0) {
    const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 0;
    return (
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
        <div className={cn('h-full rounded-full', filled)} style={{ width: `${pct}%` }} />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: total }).map((_, j) => (
        <div key={j} className={cn('h-1 flex-1 rounded-full', j < paid ? filled : 'bg-ink/15')} />
      ))}
    </div>
  );
}
