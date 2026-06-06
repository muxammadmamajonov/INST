/** Number / money / date formatters tuned for the Muddato UI. */
import i18n from '@/i18n';

const groupSpace = (n: number): string =>
  Math.trunc(n).toLocaleString('ru-RU').replace(/\u00A0/g, ' ');

/** "1 240 000" — what the design uses everywhere for UZS sums. */
export function money(n: number | string | null | undefined): string {
  if (n === null || n === undefined) return '—';
  const v = typeof n === 'string' ? Number(n) : n;
  if (!Number.isFinite(v)) return '—';
  return groupSpace(v);
}

/** "1 240 000 UZS" / "1 240 000 сум" */
export function moneyWithCurrency(n: number | string | null | undefined): string {
  const cur = i18n.t('billing.currency');
  return `${money(n)} ${cur}`;
}

export function shortMoney(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

export function pct(value: number, fractionDigits = 1): string {
  return `${value.toFixed(fractionDigits)}%`;
}

/** "15-noyabr" or "15 ноября" depending on locale. */
const MONTHS_UZ = ['yanvar','fevral','mart','aprel','may','iyun','iyul','avgust','sentabr','oktabr','noyabr','dekabr'];
const MONTHS_UZ_SHORT = ['yan','fev','mar','apr','may','iyn','iyl','avg','sen','okt','noy','dek'];

export function shortDate(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  const locale = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  if (locale === 'uz') return `${date.getDate()}-${MONTHS_UZ_SHORT[date.getMonth()]}`;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

/** Today's date as a `YYYY-MM-DD` string in the LOCAL timezone.
 *  Mirrors `DatePicker`'s `toISO` (which parses/formats in local time), so a
 *  birthdate `max={localToday()}` matches the local "today" even in the evening
 *  in UZT (UTC+5), where `new Date().toISOString().slice(0,10)` would still
 *  report yesterday until midnight UTC. */
export function localToday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function longDate(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  const locale = i18n.language?.startsWith('ru') ? 'ru' : 'uz';
  if (locale === 'uz') return `${date.getDate()}-${MONTHS_UZ[date.getMonth()]}`;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

export function relativeFromNow(d: Date | string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const diff = Math.round((Date.now() - date.getTime()) / 1000);
  // Locale-aware + pluralized via i18next ({{count}}). uz has one/other,
  // ru declines (one/few/many) — both keyed in the `time` namespace.
  if (diff < 60) return i18n.t('time.justNow', 'hozir');
  if (diff < 3600) return i18n.t('time.minutes', { count: Math.floor(diff / 60), defaultValue: '{{count}} min' });
  if (diff < 86_400) return i18n.t('time.hours', { count: Math.floor(diff / 3600), defaultValue: '{{count}} soat' });
  return shortDate(date);
}

export function initials(name: string | null | undefined, max = 2): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).slice(0, max);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('');
}
