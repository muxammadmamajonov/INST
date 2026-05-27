export function compact(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "0";
  const n = typeof value === "string" ? parseFloat(value) : value;
  if (!isFinite(n)) return "0";
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1).replace(/\.0$/, "") + "B";
  if (abs >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (abs >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(Math.round(n));
}

export function money(value: number | string | null | undefined, currency = "UZS"): string {
  if (value === null || value === undefined) return "—";
  const n = typeof value === "string" ? parseFloat(value) : value;
  return `${moneyNum(n)} ${currency}`;
}

/**
 * Number-only money formatting — "12 480 000" with thin-space groups,
 * no currency suffix. Used by <Stat currency="UZS"> so we don't end up
 * with "0 UZS UZS" duplicate suffixes.
 */
export function moneyNum(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "0";
  const n = typeof value === "string" ? parseFloat(value) : value;
  if (!isFinite(n)) return "0";
  // ru-RU uses non-breaking space as thousands separator — matches the v4
  // design ("12 480 000") and reads cleanly in both UZ and RU.
  return new Intl.NumberFormat("ru-RU").format(Math.round(n));
}

export function date(value?: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function datetime(value?: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
