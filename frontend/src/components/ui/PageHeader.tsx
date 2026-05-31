import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface Props {
  kicker?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/**
 * Top of every page — a clean title with the page actions in a single row
 * directly below it. `kicker` and `subtitle` are accepted for backwards
 * compatibility but intentionally NOT rendered: per-page kickers ("BUSINESS ·
 * …") and count subtitles were noise — analytics/context belong on the
 * dashboard, so feature pages keep just the title + actions.
 */
export function PageHeader({ title, actions, className }: Props) {
  return (
    <header className={cn('mb-6', className)}>
      <h1 className="text-[28px] md:text-[34px] font-semibold tracking-tight leading-none">{title}</h1>
      {actions && (
        <div className="mt-4 flex items-center gap-2 overflow-x-auto whitespace-nowrap">{actions}</div>
      )}
    </header>
  );
}
