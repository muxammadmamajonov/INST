import { cn } from '@/lib/cn';

/** Segment-style progress (filled cells vs hollow), matches the customer detail mockup. */
export function SegmentProgress({
  paid, total, className,
}: { paid: number; total: number; className?: string }) {
  const cells = Math.max(1, Math.min(total, 36));
  return (
    <div className={cn('flex gap-1', className)}>
      {Array.from({ length: cells }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 flex-1 rounded-full',
            i < paid ? 'bg-ink' : 'bg-ink/10',
          )}
        />
      ))}
    </div>
  );
}

/** Thin horizontal track for completion percentages. */
export function LinearProgress({
  pct, tone = 'accent', className,
}: { pct: number; tone?: 'accent' | 'success' | 'warn'; className?: string }) {
  const fill =
    tone === 'success' ? 'bg-success' :
    tone === 'warn'    ? 'bg-warn'    : 'bg-accent';
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-ink/8', className)}>
      <span className={cn('block h-full rounded-full', fill)} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}
