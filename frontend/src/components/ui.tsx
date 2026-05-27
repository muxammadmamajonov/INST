import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "./icons";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card p-5 ${className}`}>{children}</div>;
}

export function Stat({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "hero" | "warn" | "success";
}) {
  if (tone === "hero") {
    return (
      <div
        className="rounded-xl2 p-5 text-white shadow-soft"
        style={{ background: "var(--ink-900)" }}
      >
        <div className="text-[11px] font-semibold uppercase tracking-[0.08em] opacity-60">
          {label}
        </div>
        <div className="mono mt-1 text-3xl font-medium tracking-tighter">{value}</div>
        {sub && (
          <div
            className="mt-1.5 text-xs font-medium"
            style={{ color: "var(--primary-light)" }}
          >
            {sub}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="card p-5">
      <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
        {label}
      </div>
      <div className="mono mt-1 text-2xl font-semibold tracking-tighter text-ink">
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-ink-muted">{sub}</div>}
    </div>
  );
}

const STATUS_TONES: Record<string, string> = {
  active: "bg-green-50 text-green-700 ring-green-600/20",
  demo_active: "bg-blue-50 text-accent ring-blue-600/20",
  approved: "bg-green-50 text-green-700 ring-green-600/20",
  pending: "bg-amber-50 text-amber-700 ring-amber-600/20",
  suspended: "bg-amber-50 text-amber-700 ring-amber-600/20",
  overdue: "bg-red-50 text-red-700 ring-red-600/20",
  rejected: "bg-red-50 text-red-700 ring-red-600/20",
  blocked: "bg-red-50 text-red-700 ring-red-600/20",
  closed: "bg-gray-100 text-ink-soft ring-black/10",
  unlimited: "bg-purple-50 text-purple-700 ring-purple-600/20",
};

export function Badge({ value }: { value: string }) {
  const tone = STATUS_TONES[value] ?? "bg-gray-100 text-ink-soft ring-black/10";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}>
      {value.replace(/_/g, " ")}
    </span>
  );
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center py-16">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-ink-muted/30 border-t-accent" />
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="card p-10 text-center text-sm text-ink-muted">{text}</div>;
}

export function PageHeader({ title, action, back }: { title: string; action?: ReactNode; back?: boolean }) {
  const navigate = useNavigate();
  return (
    <div className="mb-5 flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1">
        {back && (
          <button onClick={() => navigate(-1)} className="-ml-2 mr-1 flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-surface-subtle" aria-label="Back">
            <Icon.back className="h-5 w-5" />
          </button>
        )}
        <h1 className="truncate text-xl font-semibold tracking-tight text-ink">{title}</h1>
      </div>
      {action}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

// iOS-style on/off switch. Replaces checkboxes for settings/flags.
export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label?: string; hint?: string }) {
  const sw = (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-accent" : "bg-black/15"}`}>
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
    </button>
  );
  if (!label) return sw;
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">{label}</div>
        {hint && <div className="text-xs text-ink-muted">{hint}</div>}
      </div>
      {sw}
    </div>
  );
}

// Friendly error/empty state so pages never hang on a spinner.
export function ErrorState({ message = "Something went wrong.", onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="card p-10 text-center">
      <div className="mb-2 text-3xl">⚠️</div>
      <div className="text-sm text-ink-muted">{message}</div>
      {onRetry && <button className="btn-ghost mx-auto mt-4" onClick={onRetry}>Retry</button>}
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-xl2 bg-surface p-5 shadow-card sm:rounded-xl2 safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="text-ink-muted hover:text-ink">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
