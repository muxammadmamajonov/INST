/**
 * Muddato brand mark — a progress dial advancing through its term.
 * Outer ring = the full term. Inner arc = the share completed. The dot is "now".
 *
 * Three pieces:
 *  - <Mark/>      just the dial
 *  - <Wordmark/>  just the typographic "muddato"
 *  - <Lockup/>    mark + wordmark side-by-side
 */
import type { CSSProperties } from "react";

type MarkProps = {
  size?: number;
  color?: string;
  track?: string;
  className?: string;
};

export function Mark({
  size = 32,
  color = "var(--primary)",
  track = "var(--primary-soft)",
  className,
}: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={className}
      style={{ display: "block" }}
      aria-hidden="true"
    >
      <circle cx="24" cy="24" r="15" fill="none" stroke={track} strokeWidth="3" />
      <path
        d="M 24 9 A 15 15 0 1 1 11.36 32.16"
        fill="none"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="11.36" cy="32.16" r="3.2" fill={color} />
    </svg>
  );
}

type WordmarkProps = {
  size?: number;
  color?: string;
  weight?: number;
  className?: string;
};

export function Wordmark({
  size = 22,
  color = "var(--ink-900)",
  weight = 600,
  className,
}: WordmarkProps) {
  const style: CSSProperties = {
    fontFamily: '"Inter Tight", system-ui, sans-serif',
    fontWeight: weight,
    fontSize: size,
    letterSpacing: "-0.045em",
    color,
    lineHeight: 1,
  };
  return (
    <span className={className} style={style}>
      muddato
    </span>
  );
}

type LockupProps = {
  size?: number;
  color?: string;
  markColor?: string;
  track?: string;
  className?: string;
};

export function Lockup({
  size = 22,
  color = "var(--ink-900)",
  markColor = "var(--primary)",
  track = "var(--primary-soft)",
  className,
}: LockupProps) {
  return (
    <div
      className={className}
      style={{ display: "inline-flex", alignItems: "center", gap: size * 0.32 }}
    >
      <Mark size={size * 1.18} color={markColor} track={track} />
      <Wordmark size={size} color={color} />
    </div>
  );
}
