import { useEffect, useRef } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';

export function SearchInput({
  placeholder, value, onChange, className,
  onDebouncedChange, debounceMs = 250, minLength = 2,
}: {
  placeholder?: string;
  value?: string;
  /** Fires immediately on every keystroke — wire this to the controlled value
   *  so the field stays responsive while typing. */
  onChange?: (v: string) => void;
  className?: string;
  /** Opt-in debounced callback: fires the trimmed query after `debounceMs` of
   *  idle, but only once it reaches `minLength` characters (a 1-char query is
   *  ignored). Clearing or dropping below `minLength` emits '' so results reset.
   *  Pages that pass this can drop their own setTimeout debounce; pages that
   *  don't are unaffected (no double-debounce). */
  onDebouncedChange?: (v: string) => void;
  /** Idle delay before `onDebouncedChange` fires. Default 250ms. */
  debounceMs?: number;
  /** Minimum trimmed length before `onDebouncedChange` emits a query. Default 2. */
  minLength?: number;
}) {
  // Track the last debounced value we emitted so we don't fire duplicate
  // callbacks (e.g. typing then deleting back to the same short query).
  const lastEmitted = useRef<string | null>(null);

  useEffect(() => {
    if (!onDebouncedChange) return;
    const trimmed = (value ?? '').trim();
    const next = trimmed.length >= minLength ? trimmed : '';
    const id = setTimeout(() => {
      if (lastEmitted.current !== next) {
        lastEmitted.current = next;
        onDebouncedChange(next);
      }
    }, debounceMs);
    return () => clearTimeout(id);
    // onDebouncedChange is assumed stable (or the caller accepts re-scheduling);
    // we intentionally key only on the inputs that change the query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, debounceMs, minLength]);

  return (
    <label className={cn(
      // text-base (16px) on the input prevents iOS Safari's focus-zoom; the
      // viewport (index.html) intentionally allows pinch-zoom, so we can't rely
      // on maximum-scale to suppress it.
      'flex h-10 w-full max-w-md items-center gap-2 rounded-xl border border-line bg-surface px-3 text-base',
      'focus-within:border-ink/25 focus-within:bg-white',
      className,
    )}>
      <Search size={16} className="text-muted shrink-0" />
      <input
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
        aria-label={placeholder ?? 'Search…'}
        placeholder={placeholder ?? 'Search…'}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </label>
  );
}
