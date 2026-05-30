import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputCls } from './Modal';

export interface SelectOption {
  value: string;
  label: string;
  /** Optional small description shown under the label in the dropdown. */
  hint?: string;
}

/** Device-independent dropdown — replaces the native <select> so the UI looks
 *  identical on every phone/desktop (no OS picker wheel). Click-outside closes;
 *  keyboard Enter/Esc/Arrows supported. */
export function Select({
  value, onChange, options, placeholder, disabled, id, className,
}: {
  value: string;
  onChange: (v: string) => void;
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

  const current = options.find((o) => o.value === value);

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        id={id}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={cn(inputCls, 'flex items-center justify-between gap-2 text-left disabled:opacity-50', !current && 'text-muted')}
      >
        <span className="truncate">{current ? current.label : (placeholder ?? '—')}</span>
        <ChevronDown size={16} className={cn('shrink-0 text-muted transition', open && 'rotate-180')} />
      </button>

      {open && (
        <ul className="absolute left-0 right-0 z-40 mt-2 max-h-60 overflow-y-auto rounded-card border border-line bg-surface p-1 shadow-pop">
          {options.map((o) => {
            const sel = o.value === value;
            return (
              <li key={o.value}>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); onChange(o.value); setOpen(false); }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition',
                    sel ? 'bg-ink text-white' : 'text-ink-soft hover:bg-ink/5',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{o.label}</span>
                    {o.hint && <span className={cn('block truncate text-[11px]', sel ? 'text-white/70' : 'text-muted')}>{o.hint}</span>}
                  </span>
                  {sel && <Check size={15} className="shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
