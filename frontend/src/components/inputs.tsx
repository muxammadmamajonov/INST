import { useState } from "react";

// Money input: no spinner arrows, thousands grouped with spaces (1 000 000).
// Emits a plain number via onChange.
export function MoneyInput({ value, onChange, placeholder = "0", className = "" }: {
  value: number;
  onChange: (n: number) => void;
  placeholder?: string;
  className?: string;
}) {
  const display = value ? new Intl.NumberFormat("en-US").format(value).replace(/,/g, " ") : "";
  return (
    <input
      type="text"
      inputMode="numeric"
      className={`input tabular-nums ${className}`}
      placeholder={placeholder}
      value={display}
      onChange={(e) => {
        const digits = e.target.value.replace(/[^\d]/g, "");
        onChange(digits ? parseInt(digits, 10) : 0);
      }}
    />
  );
}

// Plain number input: no spinner arrows, no negatives, optional max + decimals.
// Empty allowed (null) so the field can be cleared.
export function NumberInput({ value, onChange, min = 0, max, decimal = false, placeholder, className = "" }: {
  value: number | null;
  onChange: (n: number | null) => void;
  min?: number;
  max?: number;
  decimal?: boolean;
  placeholder?: string;
  className?: string;
}) {
  return (
    <input
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      className={`input tabular-nums ${className}`}
      placeholder={placeholder ?? "0"}
      value={value === null || value === undefined ? "" : String(value)}
      onChange={(e) => {
        const raw = e.target.value.replace(decimal ? /[^\d.]/g : /[^\d]/g, "");
        if (raw === "") return onChange(null);
        let n = decimal ? parseFloat(raw) : parseInt(raw, 10);
        if (isNaN(n)) return onChange(null);
        if (n < min) n = min;
        if (max !== undefined && n > max) n = max;
        onChange(n);
      }}
    />
  );
}

// Uzbek phone input: fixed +998 prefix, auto-spacing +998 94 116 28 13,
// capped at 9 national digits.
export function PhoneInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  // store canonical "+998XXXXXXXXX"; display formatted.
  const national = (value || "").replace(/\D/g, "").replace(/^998/, "").slice(0, 9);
  const fmt = (d: string) => {
    const p = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
    return p.length ? "+998 " + p.join(" ") : "+998 ";
  };
  const [focused, setFocused] = useState(false);
  return (
    <input
      type="tel"
      inputMode="numeric"
      className="input tabular-nums"
      placeholder="+998 90 123 45 67"
      value={focused || national ? fmt(national) : ""}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        const d = e.target.value.replace(/\D/g, "").replace(/^998/, "").slice(0, 9);
        onChange(d ? "+998" + d : "");
      }}
    />
  );
}
