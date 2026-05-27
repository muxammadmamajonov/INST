import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "./icons";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card p-5 ${className}`}>{children}</div>;
}

/* ============== v4 design primitives ============== */

/**
 * Row card — replaces the legacy table row. Used on every list page
 * (Tenants, Clients, Installments, Payments, Plans, Ads, Promos, etc.)
 * to keep the visual rhythm identical across the app.
 *
 *  - `avatar`: 36×36 colored square with initials or icon
 *  - `title` / `subtitle`: primary identity (left)
 *  - `meta`: free-form right side (badges, money, dates)
 *  - `onClick`: makes the whole row tappable
 */
export function RowCard({
  avatar,
  title,
  subtitle,
  meta,
  onClick,
  className = "",
}: {
  avatar?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <div
      onClick={onClick}
      className={`flex items-center justify-between gap-3 rounded-xl2 bg-surface px-4 py-3 shadow-card ring-1 ring-black/[0.04] transition ${
        onClick ? "cursor-pointer hover:bg-surface-subtle" : ""
      } ${className}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {avatar}
        <div className="min-w-0">
          <div className="truncate text-[14px] font-semibold tracking-tight text-ink-900">
            {title}
          </div>
          {subtitle && (
            <div className="truncate text-[12px] text-ink-500">{subtitle}</div>
          )}
        </div>
      </div>
      {meta && <div className="flex shrink-0 items-center gap-2">{meta}</div>}
    </div>
  );
}

/**
 * Colored initial avatar in the design's house style — small rounded square
 * with bold initials over a coral/ink background.
 */
export function InitialAvatar({
  text,
  tone = "ink",
  size = 36,
}: {
  text: string;
  tone?: "ink" | "primary" | "success" | "warn" | "danger";
  size?: number;
}) {
  const tones: Record<string, string> = {
    ink: "var(--ink-900)",
    primary: "var(--primary)",
    success: "var(--success)",
    warn: "var(--warn)",
    danger: "var(--danger)",
  };
  const initials = text
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-xl font-bold text-white"
      style={{
        width: size,
        height: size,
        background: tones[tone],
        fontSize: size * 0.36,
        letterSpacing: "-0.02em",
      }}
    >
      {initials || "?"}
    </div>
  );
}

/** Small uppercase section heading used between content blocks. */
export function SectionLabel({
  children,
  action,
  className = "",
}: {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-2.5 flex items-baseline justify-between ${className}`}>
      <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">
        {children}
      </div>
      {action}
    </div>
  );
}

/** Money display per v4 — JetBrains Mono number + small ink-muted currency. */
export function Money({
  value,
  currency = "UZS",
  size = 14,
  className = "",
}: {
  value: number | string;
  currency?: string;
  size?: number;
  className?: string;
}) {
  const fmt =
    typeof value === "number"
      ? Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")
      : value;
  return (
    <span
      className={`mono font-medium ${className}`}
      style={{ fontSize: size, letterSpacing: "-0.018em" }}
    >
      {fmt}
      <span
        className="ml-1 text-ink-muted"
        style={{ fontSize: size * 0.72, fontWeight: 500 }}
      >
        {currency}
      </span>
    </span>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = "default",
  toneColor,
  trend,
  currency,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "hero" | "warn" | "success";
  /** Small color dot before the label — matches v4 StatCard `tone` prop. */
  toneColor?: string;
  /** Right-aligned percent change. Positive = success, negative = danger. */
  trend?: string;
  /** Small currency suffix beside the value (e.g. "UZS"). */
  currency?: string;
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
        <div className="mono mt-1 flex items-baseline gap-1.5 text-3xl font-medium tracking-tighter">
          {value}
          {currency && <span className="text-sm opacity-50">{currency}</span>}
        </div>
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
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
        {toneColor && (
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ background: toneColor }}
          />
        )}
        {label}
      </div>
      <div className="mono mt-1.5 flex items-baseline gap-1.5 text-2xl font-semibold tracking-tighter text-ink">
        {value}
        {currency && <span className="text-xs text-ink-muted">{currency}</span>}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-muted">
        <span>{sub}</span>
        {trend && (
          <span
            className="font-semibold"
            style={{ color: trend.startsWith("+") ? "var(--success)" : "var(--danger)" }}
          >
            {trend}
          </span>
        )}
      </div>
    </div>
  );
}

// Brand-consistent status chips per v4 design. Same JetBrains Mono uppercase
// styling everywhere so the eye learns the meaning quickly.
const STATUS_TONES: Record<string, { bg: string; color: string }> = {
  active:      { bg: "rgba(74,154,114,0.12)",  color: "var(--success)" },
  approved:    { bg: "rgba(74,154,114,0.12)",  color: "var(--success)" },
  completed:   { bg: "rgba(74,154,114,0.12)",  color: "var(--success)" },
  demo_active: { bg: "rgba(224,115,71,0.14)",  color: "var(--primary)" },
  pending:     { bg: "rgba(212,162,58,0.18)",  color: "#9c7416" },
  suspended:   { bg: "rgba(212,162,58,0.18)",  color: "#9c7416" },
  overdue:     { bg: "rgba(220,70,55,0.12)",   color: "var(--danger)" },
  rejected:    { bg: "rgba(220,70,55,0.12)",   color: "var(--danger)" },
  blocked:     { bg: "rgba(220,70,55,0.12)",   color: "var(--danger)" },
  closed:      { bg: "rgba(0,0,0,0.06)",       color: "var(--ink-700)" },
  unlimited:   { bg: "var(--ink-900)",         color: "#fff" },
};

export function Badge({ value }: { value: string }) {
  const tone = STATUS_TONES[value] ?? { bg: "rgba(0,0,0,0.06)", color: "var(--ink-700)" };
  return (
    <span
      className="m-chip"
      style={{ background: tone.bg, color: tone.color }}
    >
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

/**
 * Page header per the v4 design — small uppercase kicker label + bigger
 * tracking-tight title + optional one-liner subtitle + right-side action
 * slot. Used at the top of every routed page so the visual rhythm is
 * identical everywhere.
 */
export function PageHeader({
  title,
  subtitle,
  kicker,
  action,
  back,
}: {
  title: string;
  subtitle?: string;
  kicker?: string;
  action?: ReactNode;
  back?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-1.5">
        {back && (
          <button
            onClick={() => navigate(-1)}
            className="-ml-2 mr-1 mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface-subtle"
            aria-label="Back"
          >
            <Icon.back className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0">
          {kicker && (
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">
              {kicker}
            </div>
          )}
          <h1 className="truncate text-[22px] font-semibold tracking-tighter text-ink">
            {title}
          </h1>
          {subtitle && (
            <div className="mt-0.5 truncate text-[12.5px] text-ink-500">{subtitle}</div>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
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
