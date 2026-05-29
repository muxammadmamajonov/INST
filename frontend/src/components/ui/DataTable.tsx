import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface Column<T> {
  key: string;
  label: string;
  width?: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  isLoading?: boolean;
  isError?: boolean;
  emptyTitle?: string;
  emptyBody?: string;
  rowKey?: (row: T) => string;
}

/** Compact, mobile-friendly admin list. Headers collapse on phones; rows
 *  become cards stacking column label + value. */
export function DataTable<T>({
  columns, rows, isLoading, isError, emptyTitle = "Hozircha bo'sh",
  emptyBody = "Birinchi yozuv kelganda shu yerda paydo bo'ladi.", rowKey,
}: Props<T>) {
  const gridTemplate = columns.map((c) => c.width ?? '1fr').join(' ');

  if (isLoading) {
    return <div className="card p-10 text-center text-sm text-muted">Yuklanmoqda…</div>;
  }
  if (isError) {
    return (
      <div className="card p-10 text-center text-sm text-danger">
        Ma'lumot olinmadi.
      </div>
    );
  }
  if (!rows || rows.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-2 px-6 py-16 text-center">
        <h3 className="text-lg font-semibold">{emptyTitle}</h3>
        <p className="max-w-md text-sm text-muted">{emptyBody}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 p-0 md:card md:space-y-0 md:overflow-hidden">
      <div
        className="hidden gap-4 border-b border-line px-5 py-3 text-[11px] uppercase tracking-wider text-muted md:grid"
        style={{ gridTemplateColumns: gridTemplate }}
      >
        {columns.map((c) => (
          <span key={c.key} className={cn(c.align === 'right' && 'text-right')}>{c.label}</span>
        ))}
      </div>
      <ul className="space-y-2.5 md:space-y-0">
        {rows.map((r, i) => (
          <li
            key={rowKey?.(r) ?? i}
            className="grid grid-cols-1 gap-2 rounded-card border border-line bg-surface px-4 py-4 last:md:border-0 md:gap-4 md:rounded-none md:border-x-0 md:border-b md:border-t-0 md:bg-transparent md:px-5"
            style={{ gridTemplateColumns: undefined } as React.CSSProperties}
          >
            <div
              className="contents md:!grid md:items-center"
              style={{ gridTemplateColumns: gridTemplate }}
            >
              {columns.map((c) => (
                <div
                  key={c.key}
                  className={cn(
                    'flex justify-between gap-2 text-sm md:block',
                    c.align === 'right' && 'md:text-right',
                  )}
                >
                  <span className="text-[11px] uppercase tracking-wider text-muted md:hidden">
                    {c.label}
                  </span>
                  <span className="min-w-0 truncate">{c.render(r)}</span>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
