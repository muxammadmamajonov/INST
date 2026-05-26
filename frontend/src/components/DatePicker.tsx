import { useEffect, useMemo, useRef, useState } from "react";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function iso(d: Date) { return d.toISOString().slice(0, 10); }
function pretty(s: string) {
  if (!s) return "";
  const d = new Date(s + "T00:00:00");
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

// Custom calendar — clean, comfortable, consistent on all devices.
export default function DatePicker({ value, onChange, min }: { value: string; onChange: (v: string) => void; min?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const base = value ? new Date(value + "T00:00:00") : new Date();
  const [view, setView] = useState({ y: base.getFullYear(), m: base.getMonth() });

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const startDow = (first.getDay() + 6) % 7; // Monday-first
    const days = new Date(view.y, view.m + 1, 0).getDate();
    const out: (string | null)[] = Array(startDow).fill(null);
    for (let d = 1; d <= days; d++) out.push(iso(new Date(view.y, view.m, d)));
    return out;
  }, [view]);

  const minDate = min || "";
  const today = iso(new Date());

  return (
    <div className="relative" ref={ref}>
      <button type="button" className="input flex w-full items-center gap-2 text-left" onClick={() => setOpen((o) => !o)}>
        <svg className="h-4 w-4 text-ink-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3.5" y="4.5" width="17" height="16" rx="2.5" /><path d="M3.5 9h17M8 3v3M16 3v3" strokeLinecap="round" /></svg>
        <span className={`flex-1 ${value ? "" : "text-ink-muted"}`}>{value ? pretty(value) : "Select date"}</span>
      </button>
      {open && (
        <div className="absolute z-50 mt-1.5 w-[19rem] rounded-2xl bg-surface p-3 shadow-card ring-1 ring-black/10">
          <div className="mb-2 flex items-center justify-between">
            <button className="rounded-lg p-1.5 hover:bg-surface-subtle" onClick={() => setView((v) => ({ y: v.m === 0 ? v.y - 1 : v.y, m: v.m === 0 ? 11 : v.m - 1 }))}>
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="m12 5-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <div className="text-sm font-semibold">{MONTHS[view.m]} {view.y}</div>
            <button className="rounded-lg p-1.5 hover:bg-surface-subtle" onClick={() => setView((v) => ({ y: v.m === 11 ? v.y + 1 : v.y, m: v.m === 11 ? 0 : v.m + 1 }))}>
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="m8 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-ink-muted">
            {DOW.map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((c, i) => c === null ? <div key={i} /> : (
              <button key={i} disabled={!!minDate && c < minDate}
                className={`flex h-9 items-center justify-center rounded-lg text-sm transition disabled:opacity-30
                  ${c === value ? "bg-accent text-white font-semibold" : c === today ? "ring-1 ring-accent text-accent" : "hover:bg-surface-subtle"}`}
                onClick={() => { onChange(c); setOpen(false); }}>
                {parseInt(c.slice(8), 10)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
