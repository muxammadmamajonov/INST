// Card payment helpers: Uzbekistan banks + formatting. Card-system detection
// lives in lib/bin.ts (accurate, BIN-based) and is re-exported here.
import { SYSTEMS, detectSystem } from "./bin";

export const CARD_TYPES = Object.values(SYSTEMS);

export function cardTypeMeta(code?: string | null) {
  return code && code in SYSTEMS ? SYSTEMS[code as keyof typeof SYSTEMS] : null;
}

// Backwards-compatible alias used by the card form.
export const detectCardType = (raw: string) => detectSystem(raw);

// Major banks operating in Uzbekistan.
export const UZ_BANKS: string[] = [
  "Milliy bank (NBU)",
  "Kapitalbank",
  "Ipoteka Bank",
  "Xalq banki",
  "Agrobank",
  "SQB (Uzsanoatqurilishbank)",
  "Asaka bank",
  "Aloqabank",
  "Mikrokreditbank",
  "Qishloq qurilish bank",
  "Turonbank",
  "Hamkorbank",
  "Ipak Yo‘li bank",
  "Trastbank",
  "Davrbank",
  "InFinBank",
  "Orient Finans Bank (OFB)",
  "Universalbank",
  "Ravnaq bank",
  "Tenge Bank",
  "TBC Bank",
  "Anorbank",
  "Uzum Bank",
  "Octobank",
  "Hi-Tech Bank (Apelsin)",
  "Ziraat Bank Uzbekistan",
  "KDB Bank Uzbekistan",
  "Garant Bank",
  "Poytaxt Bank",
  "Smartbank",
  "Yangi bank",
  "Madad Invest Bank",
];

// Cards in our system are exactly 16 digits.
export const CARD_LEN = 16;

export function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, CARD_LEN);
  return digits.replace(/(.{4})/g, "$1 ").trim();
}

// Bank "logo" = a branded monogram (initials in a deterministic color).
// (Real bank logo images would require licensed asset files; monograms are a
// clean, asset-free stand-in that you can later swap for real SVGs.)
export function bankInitials(name: string): string {
  const clean = name.replace(/\(.*?\)/g, " ").trim();
  const words = clean.split(/\s+/).filter((w) => !/^(bank|banki)$/i.test(w) && w.length > 1);
  const src = words.length ? words : clean.split(/\s+/);
  return src.slice(0, 2).map((w) => w[0]).join("").toUpperCase().slice(0, 2) || "B";
}

const BANK_PALETTE = [
  "bg-blue-600", "bg-emerald-600", "bg-rose-600", "bg-amber-600", "bg-indigo-600",
  "bg-teal-600", "bg-purple-600", "bg-cyan-600", "bg-orange-600", "bg-fuchsia-600", "bg-sky-600",
];

export function bankColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return BANK_PALETTE[h % BANK_PALETTE.length];
}
