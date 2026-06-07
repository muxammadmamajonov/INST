import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { cn } from '@/lib/cn';

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** Donut chart used for "Tenants by status" / "Installment status" panels. */
export function Donut({
  slices, total, totalLabel, className,
}: { slices: DonutSlice[]; total?: number; totalLabel?: string; className?: string }) {
  const sum = total ?? slices.reduce((a, s) => a + s.value, 0);
  return (
    <div className={cn('flex flex-col items-center gap-4 sm:flex-row sm:gap-6', className)}>
      <div className="relative h-36 w-36 shrink-0 sm:h-44 sm:w-44">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius="68%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              stroke="none"
              isAnimationActive={false}
            >
              {slices.map((s) => <Cell key={s.key} fill={s.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-2xl font-semibold tabular-nums leading-none">{sum.toLocaleString('ru-RU').replace(/\u00A0/g, ' ')}</div>
            {totalLabel && <div className="mt-1 text-[11px] uppercase tracking-wider text-muted">{totalLabel}</div>}
          </div>
        </div>
      </div>

      <ul className="flex flex-col gap-2 text-sm">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center gap-3">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            <span className="min-w-[88px] truncate text-ink-soft">{s.label}</span>
            <span className="ml-auto font-medium tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
