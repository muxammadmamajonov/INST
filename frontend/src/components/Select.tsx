import { useEffect, useRef, useState, type ReactNode } from "react";

export interface Option {
  value: string;
  label: string;
  hint?: string;
  icon?: ReactNode;      // leading visual (logo/colored dot)
}

// Custom dropdown — replaces native <select> everywhere (consistent UI on every
// device, optional search, icons per option).
export default function Select({
  value, onChange, options, placeholder = "— select —", searchable = false, disabled = false,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  searchable?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);
  const filtered = searchable && q ? options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : options;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button type="button" disabled={disabled}
        className="input flex w-full items-center gap-2 text-left disabled:opacity-50"
        onClick={() => setOpen((o) => !o)}>
        {selected?.icon}
        <span className={`flex-1 truncate ${selected ? "" : "text-ink-muted"}`}>{selected?.label ?? placeholder}</span>
        <svg className={`h-4 w-4 shrink-0 text-ink-muted transition ${open ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <div className="absolute z-50 mt-1.5 max-h-72 w-full overflow-auto rounded-xl bg-surface p-1.5 shadow-card ring-1 ring-black/10">
          {searchable && (
            <input autoFocus className="input mb-1.5 py-1.5 text-sm" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          )}
          {filtered.map((o) => (
            <button key={o.value} type="button"
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition ${o.value === value ? "bg-accent/10 text-accent" : "hover:bg-surface-subtle"}`}
              onClick={() => { onChange(o.value); setOpen(false); setQ(""); }}>
              {o.icon}
              <span className="flex-1 truncate">{o.label}</span>
              {o.hint && <span className="text-xs text-ink-muted">{o.hint}</span>}
              {o.value === value && <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 10 3.5 3.5L15 7" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
          ))}
          {!filtered.length && <div className="px-2 py-3 text-center text-sm text-ink-muted">No match</div>}
        </div>
      )}
    </div>
  );
}

// Segmented control for small option sets (language, currency mode, months…).
export function Segmented({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-surface-subtle p-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${value === o.value ? "bg-surface text-ink shadow-sm ring-1 ring-black/5" : "text-ink-muted hover:text-ink"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
