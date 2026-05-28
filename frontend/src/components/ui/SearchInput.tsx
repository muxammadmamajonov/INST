import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';

export function SearchInput({
  placeholder, value, onChange, shortcut = '⌘K', className,
}: {
  placeholder?: string;
  value?: string;
  onChange?: (v: string) => void;
  shortcut?: string;
  className?: string;
}) {
  return (
    <label className={cn(
      'flex h-10 w-full max-w-md items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm',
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
      <span className="hidden sm:inline rounded-md border border-line px-1.5 py-0.5 text-[10px] font-mono text-muted">
        {shortcut}
      </span>
    </label>
  );
}
