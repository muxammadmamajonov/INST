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
    <div className={cn('card p-4 sm:p-5 flex flex-col gap-2 sm:gap-3 min-h-[120px] sm:min-h-[150px] overflow-hidden', className)}>
      <div className="flex items-center gap-2 text-[12px] sm:text-[13px] text-ink-soft min-w-0">
        <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotTone)} />
        <span className="truncate font-medium">{label}</span>
      </div>

      <div className="flex items-baseline gap-1.5 sm:gap-2 leading-none min-w-0">
        <span className="text-[26px] sm:text-[32px] lg:text-[40px] font-semibold tabular-nums tracking-tight truncate">
          {display}
        </span>
        {unit && <span className="text-[10px] sm:text-xs uppercase tracking-wider text-muted shrink-0">{unit}</span>}
      </div>

      {(hint || delta) && (
        <div className="mt-auto flex items-center justify-between gap-2 text-[11px] sm:text-[12px] min-w-0">
          {hint && <span className="text-muted truncate">{hint}</span>}
          {delta && (
            <span className={cn('font-medium shrink-0', delta.positive ? 'text-[color:var(--c-success-strong)]' : 'text-[color:var(--c-danger-strong)]')}>
              {delta.value}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
