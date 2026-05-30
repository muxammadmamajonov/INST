import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputCls } from './Modal';
import type { SelectOption } from './Select';

/** Device-independent multi-select — a dropdown of checkable options. Selecting
 *  toggles values in/out; the trigger shows a summary ("3 tanlangan"). Used for
 *  every list filter (audit, payments, products, …). */
export function MultiSelect({
  value, onChange, options, placeholder, disabled, id, className,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const toggle = (v: string) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  const summary = value.length === 0
    ? (placeholder ?? '—')
    : value.length === 1
      ? (options.find((o) => o.value === value[0])?.label ?? value[0])
      : `${value.length} tanlangan`;

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={cn(inputCls, 'flex items-center justify-between gap-2 text-left disabled:opacity-50', value.length === 0 && 'text-muted')}
      >
        <span className="truncate">{summary}</span>
        <ChevronDown size={16} className={cn('shrink-0 text-muted transition', open && 'rotate-180')} />
      </button>

      {open && (
        <ul className="absolute left-0 right-0 z-40 mt-2 max-h-60 overflow-y-auto rounded-card border border-line bg-surface p-1 shadow-pop">
          {options.map((o) => {
            const sel = value.includes(o.value);
            return (
              <li key={o.value}>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); toggle(o.value); }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition',
                    sel ? 'bg-ink/5 text-ink' : 'text-ink-soft hover:bg-ink/5',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{o.label}</span>
                    {o.hint && <span className="block truncate text-[11px] text-muted">{o.hint}</span>}
                  </span>
                  <span className={cn(
                    'grid h-4 w-4 shrink-0 place-items-center rounded border',
                    sel ? 'border-ink bg-ink text-white' : 'border-line',
                  )}>
                    {sel && <Check size={12} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
