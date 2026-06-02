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
    <header className={cn('mb-6 flex items-center justify-between gap-4', className)}>
      <h1 className="min-w-0 text-[28px] md:text-[34px] font-semibold tracking-tight leading-none">{title}</h1>
      {actions && (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
