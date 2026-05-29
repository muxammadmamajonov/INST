import { cn } from '@/lib/cn';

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
