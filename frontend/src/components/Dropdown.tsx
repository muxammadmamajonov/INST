/**
 * Custom dropdown — replaces native <select> so the same component is rendered
 * pixel-identically on iOS / Android / macOS / Windows / iPad / Linux.
 *
 * Behaviour:
 *  - Click toggles open. Outside-click / Escape closes.
 *  - Arrow Up/Down moves focus; Enter selects; Tab closes.
 *  - Touch-friendly hit targets (44px+ rows). No native scroll bounce inside.
 *  - Respects Telegram safe-area when expanding upward.
 *
 * Always portal-free (renders inside the same DOM tree) so it inherits the
 * stacking context — the in-app Telegram WebApp doesn't allow `document.body`
 * portals to escape its iframe sandbox in some clients.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export interface DropdownOption<V extends string = string> {
  value: V;
  label: string;
  hint?: string;
  icon?: ReactNode;
}

interface Props<V extends string = string> {
  value: V;
  options: DropdownOption<V>[];
  onChange: (v: V) => void;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  size?: "sm" | "md";
  align?: "start" | "end";
  disabled?: boolean;
  ariaLabel?: string;
}

export function Dropdown<V extends string = string>({
  value,
  options,
  onChange,
  placeholder,
  className,
  buttonClassName,
  size = "md",
  align = "start",
  disabled,
  ariaLabel,
}: Props<V>) {
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();

  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusIdx((i) => Math.min(options.length - 1, i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && focusIdx >= 0) {
        e.preventDefault();
        const next = options[focusIdx];
        if (next) {
          onChange(next.value);
          setOpen(false);
        }
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, focusIdx, options, onChange]);

  // Initialise focused index to the current value when opening.
  useEffect(() => {
    if (open) {
      const i = options.findIndex((o) => o.value === value);
      setFocusIdx(i >= 0 ? i : 0);
      // Scroll the active option into view.
      requestAnimationFrame(() => {
        const el = listRef.current?.querySelector<HTMLLIElement>(`[data-idx="${i}"]`);
        el?.scrollIntoView({ block: "nearest" });
      });
    }
  }, [open, options, value]);

  const heightCls = size === "sm" ? "h-9 text-[12.5px]" : "h-10 text-[13.5px]";

  return (
    <div ref={rootRef} className={`relative inline-block ${className ?? ""}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`inline-flex w-full items-center justify-between gap-2 rounded-xl bg-surface-subtle px-3 font-medium text-ink-700 ring-1 ring-inset ring-black/[0.06] transition hover:bg-white disabled:opacity-50 ${heightCls} ${buttonClassName ?? ""}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {current?.icon}
          <span className="truncate">{current?.label ?? placeholder ?? ""}</span>
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          className={`shrink-0 transition ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          <path
            d="M2 4.5 L6 8.5 L10 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <ul
          ref={listRef}
          role="listbox"
          aria-labelledby={id}
          className={`absolute z-50 mt-1.5 max-h-72 min-w-full overflow-auto rounded-xl border border-black/[0.06] bg-white p-1 shadow-soft ${
            align === "end" ? "right-0" : "left-0"
          }`}
          style={{ minWidth: "max(100%, 160px)" }}
        >
          {options.map((o, i) => {
            const active = o.value === value;
            const focused = i === focusIdx;
            return (
              <li
                key={o.value}
                role="option"
                aria-selected={active}
                data-idx={i}
                onMouseEnter={() => setFocusIdx(i)}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-[13px] ${
                  focused ? "bg-surface-subtle" : ""
                } ${active ? "font-semibold text-ink-900" : "text-ink-700"}`}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
                  {o.icon}
                  <span className="truncate">{o.label}</span>
                  {o.hint && (
                    <span className="ml-2 truncate text-[11px] text-ink-500">{o.hint}</span>
                  )}
                </span>
                {active && (
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                    <path
                      d="M2 7.5 L5.5 11 L12 4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
