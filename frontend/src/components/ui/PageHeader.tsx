import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  kicker?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** Top of every page — kicker / huge title / subtitle / right-side actions. */
export function PageHeader({ kicker, title, subtitle, actions, className }: Props) {
  return (
    <header className={cn('mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0">
        {kicker && <div className="kicker mb-2">{kicker}</div>}
        <h1 className="text-[28px] md:text-[34px] font-semibold tracking-tight leading-none">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-ink-soft max-w-[60ch]">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </header>
  );
}
