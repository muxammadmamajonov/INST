import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';

export function SearchInput({
  placeholder, value, onChange, className,
}: {
  placeholder?: string;
  value?: string;
  onChange?: (v: string) => void;
  className?: string;
}) {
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
        placeholder={placeholder ?? 'Search…'}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
      />
    </label>
  );
}
