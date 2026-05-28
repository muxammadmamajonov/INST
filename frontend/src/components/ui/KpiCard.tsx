import { cn } from '@/lib/cn';
import { money } from '@/lib/format';

interface Props {
  label: string;
  value: number | string;
  unit?: string;
  delta?: { value: string; positive?: boolean };
  hint?: string;
  tone?: 'default' | 'accent' | 'success' | 'warn' | 'danger';
  formatNumber?: boolean;
  className?: string;
}

/**
 * The KPI block from the dashboards: small status dot + kicker label,
 * giant tabular-figures value, optional unit, optional delta + hint.
 */
export function KpiCard({
  label, value, unit, delta, hint, tone = 'default', formatNumber = true, className,
}: Props) {
  const dotTone =
    tone === 'success' ? 'bg-success' :
    tone === 'warn'    ? 'bg-warn'    :
    tone === 'danger'  ? 'bg-danger'  :
    tone === 'accent'  ? 'bg-accent'  : 'bg-success';

  const display = typeof value === 'number' && formatNumber ? money(value) : value;

  return (
    <div className={cn('card p-5 flex flex-col gap-3 min-h-[150px]', className)}>
      <div className="flex items-center gap-2 text-[13px] text-ink-soft">
        <span className={cn('h-1.5 w-1.5 rounded-full', dotTone)} />
        <span className="font-medium">{label}</span>
      </div>

      <div className="flex items-end gap-2 leading-none">
        <span className="text-[40px] font-semibold tabular-nums tracking-tight">{display}</span>
        {unit && <span className="mb-1 text-xs uppercase tracking-wider text-muted">{unit}</span>}
      </div>

      {(hint || delta) && (
        <div className="mt-auto flex items-center justify-between text-[12px]">
          {hint && <span className="text-muted">{hint}</span>}
          {delta && (
            <span className={cn('font-medium', delta.positive ? 'text-success' : 'text-danger')}>
              {delta.value}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
