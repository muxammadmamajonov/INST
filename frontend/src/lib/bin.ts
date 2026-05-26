// Card BIN (Bank Identification Number) detection.
//
// Two layers:
//  1) Payment SYSTEM detection — standard IIN/BIN ranges (accurate, ISO-based).
//  2) BANK detection — a maintained BIN→bank registry (extensible).
//
// IMPORTANT (accuracy): payment-system ranges below are standard and reliable.
// Bank-level BIN ownership in Uzbekistan is per-bank and changes over time, so
// it MUST come from a maintained table — `BANK_BINS` below — rather than guessed
// rules. Seed it from an authoritative source (CBU / your acquirer). Unknown
// BINs simply return bank=null (we never guess a bank).

export type CardSystem = "uzcard" | "humo" | "visa" | "mastercard" | "unionpay" | "mir" | "maestro" | "amex" | null;

export interface SystemMeta { code: Exclude<CardSystem, null>; label: string; cls: string }

export const SYSTEMS: Record<Exclude<CardSystem, null>, SystemMeta> = {
  uzcard: { code: "uzcard", label: "Uzcard", cls: "from-sky-500 to-blue-700" },
  humo: { code: "humo", label: "Humo", cls: "from-emerald-500 to-teal-700" },
  visa: { code: "visa", label: "Visa", cls: "from-indigo-500 to-blue-800" },
  mastercard: { code: "mastercard", label: "Mastercard", cls: "from-orange-500 to-red-600" },
  unionpay: { code: "unionpay", label: "UnionPay", cls: "from-rose-500 to-red-700" },
  mir: { code: "mir", label: "MIR", cls: "from-green-600 to-emerald-800" },
  maestro: { code: "maestro", label: "Maestro", cls: "from-blue-500 to-indigo-700" },
  amex: { code: "amex", label: "Amex", cls: "from-slate-500 to-slate-700" },
};

// Ordered system rules. First match wins; UZ systems checked before generic
// ranges so co-badged BINs resolve to the local system.
const SYSTEM_RULES: { code: Exclude<CardSystem, null>; test: (d: string) => boolean }[] = [
  { code: "humo", test: (d) => /^9860/.test(d) },
  { code: "uzcard", test: (d) => /^(8600|5614)/.test(d) }, // 8600 primary; 5614 co-badged Uzcard range
  { code: "mir", test: (d) => /^220[0-4]/.test(d) },
  { code: "amex", test: (d) => /^3[47]/.test(d) },
  { code: "maestro", test: (d) => /^(5018|5020|5038|5893|6304|6759|676[1-3]|50|56|57|58|67)/.test(d) },
  { code: "mastercard", test: (d) => /^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)/.test(d) },
  { code: "visa", test: (d) => /^4/.test(d) },
  { code: "unionpay", test: (d) => /^(62|60|65|81)/.test(d) },
];

export function detectSystem(raw: string): CardSystem {
  const d = raw.replace(/\D/g, "");
  if (d.length < 1) return null;
  for (const r of SYSTEM_RULES) if (r.test(d)) return r.code;
  return null;
}

// ---- Bank registry (extensible). Key = BIN prefix (6 or 8 digits). ----
// Seed with verified entries from your acquirer / CBU. Unknown -> null (no guess).
export interface BinEntry { bank: string; system: Exclude<CardSystem, null> }
export const BANK_BINS: Record<string, BinEntry> = {
  // Examples — verify & extend with an authoritative BIN list:
  // "860002": { bank: "Kapitalbank", system: "uzcard" },
  // "986001": { bank: "Milliy bank (NBU)", system: "humo" },
};

export function lookupBank(raw: string): BinEntry | null {
  const d = raw.replace(/\D/g, "");
  // Longest-prefix match (8 then 6 digits).
  for (const len of [8, 6]) {
    if (d.length >= len) {
      const hit = BANK_BINS[d.slice(0, len)];
      if (hit) return hit;
    }
  }
  return null;
}

export interface CardLookup { system: CardSystem; systemMeta: SystemMeta | null; bank: string | null; complete: boolean }

export function lookupCard(raw: string): CardLookup {
  const d = raw.replace(/\D/g, "");
  const binEntry = lookupBank(d);
  const system = binEntry?.system ?? detectSystem(d);
  return {
    system,
    systemMeta: system ? SYSTEMS[system] : null,
    bank: binEntry?.bank ?? null,
    complete: d.length === 16,
  };
}
