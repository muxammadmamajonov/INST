import { useState } from "react";
import { UZ_BANKS, bankColor, bankInitials } from "../lib/cards";

export function BankLogo({ name, className = "h-7 w-7 text-[10px]" }: { name: string; className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${bankColor(name)} ${className}`}>
      {bankInitials(name)}
    </span>
  );
}

// Searchable dropdown showing each bank's branded monogram "logo".
export default function BankSelect({ value, onChange }: { value: string; onChange: (b: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const filtered = UZ_BANKS.filter((b) => b.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="relative">
      <button type="button" className="input flex items-center gap-2 text-left" onClick={() => setOpen((o) => !o)}>
        {value ? <BankLogo name={value} /> : null}
        <span className={`flex-1 truncate ${value ? "" : "text-ink-muted"}`}>{value || "— select bank —"}</span>
        <span className="text-ink-muted">▾</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute z-50 mt-1 max-h-72 w-full overflow-auto rounded-xl bg-surface p-2 shadow-card ring-1 ring-black/10">
            <input autoFocus className="input mb-2 py-1.5" placeholder="Search bank…" value={q} onChange={(e) => setQ(e.target.value)} />
            {filtered.map((b) => (
              <button key={b} type="button"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-subtle"
                onClick={() => { onChange(b); setOpen(false); setQ(""); }}>
                <BankLogo name={b} /><span className="truncate">{b}</span>
              </button>
            ))}
            {!filtered.length && <div className="px-2 py-3 text-center text-sm text-ink-muted">No match</div>}
          </div>
        </>
      )}
    </div>
  );
}
