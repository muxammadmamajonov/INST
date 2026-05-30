/** Uzbek phone helpers — single source of truth for the +998 mask.
 *
 *  Canonical display format: `+998 94 116 28 13` (country code + 9 national
 *  digits grouped 2-3-2-2). The `+998 ` prefix is always present and cannot be
 *  deleted by the user; typing only ever edits the 9 national digits. */

const CC = '+998';

/** Extract the up-to-9 national digits from any input (drops +998 / 998). */
export function nationalDigits(raw: string): string {
  let d = (raw || '').replace(/\D/g, '');
  if (d.startsWith('998')) d = d.slice(3);
  return d.slice(0, 9);
}

/** Format any input as `+998 NN NNN NN NN`. Always keeps the +998 prefix. */
export function formatUzPhone(raw: string): string {
  const d = nationalDigits(raw);
  const parts = [CC, d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return parts.join(' ');
}

/** True once all 9 national digits are present. */
export function isValidUzPhone(v: string): boolean {
  return /^\+998 \d{2} \d{3} \d{2} \d{2}$/.test((v || '').trim());
}

/** Returns the formatted phone, or '' when no national digits were entered —
 *  so an untouched (prefix-only) field is treated as empty on save. */
export function phoneOrEmpty(v: string): string {
  return nationalDigits(v).length > 0 ? formatUzPhone(v) : '';
}
