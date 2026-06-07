import { describe, it, expect, vi } from 'vitest';

// format.ts imports @/i18n at module load. Stub it so the real i18next init
// (browser LanguageDetector) doesn't run under vitest's node environment, and so
// currency/locale-dependent output is deterministic. (#174)
vi.mock('@/i18n', () => ({
  default: {
    t: (key: string) => (key === 'billing.currency' ? "so'm" : key),
    language: 'uz',
  },
}));

import { money, moneyWithCurrency, shortMoney, pct, localToday, initials } from './format';

describe('money', () => {
  it('groups thousands with spaces', () => {
    expect(money(1240000)).toBe('1 240 000');
    expect(money('1240000')).toBe('1 240 000');
    expect(money(0)).toBe('0');
  });
  it('truncates fractional UZS (no minor units)', () => {
    expect(money(1000.99)).toBe('1 000');
  });
  it('returns the em-dash for null / undefined / non-finite', () => {
    expect(money(null)).toBe('—');
    expect(money(undefined)).toBe('—');
    expect(money('abc')).toBe('—');
    expect(money(Number.NaN)).toBe('—');
  });
});

describe('moneyWithCurrency', () => {
  it('appends the localized currency', () => {
    expect(moneyWithCurrency(1240000)).toBe("1 240 000 so'm");
    expect(moneyWithCurrency(null)).toBe("— so'm");
  });
});

describe('shortMoney', () => {
  it('abbreviates millions and thousands', () => {
    expect(shortMoney(1_500_000)).toBe('1.5M');
    expect(shortMoney(1_000_000)).toBe('1M');
    expect(shortMoney(12_000)).toBe('12K');
    expect(shortMoney(999)).toBe('999');
  });
});

describe('pct', () => {
  it('formats a percentage with fixed digits', () => {
    expect(pct(12.345)).toBe('12.3%');
    expect(pct(50, 0)).toBe('50%');
  });
});

describe('localToday', () => {
  it('formats the LOCAL date as YYYY-MM-DD (zero-padded)', () => {
    expect(localToday(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localToday(new Date(2026, 10, 9))).toBe('2026-11-09');
  });
});

describe('initials', () => {
  it('takes up to `max` uppercased initials', () => {
    expect(initials('Ali Valiyev')).toBe('AV');
    expect(initials('madonna')).toBe('M');
    expect(initials('a b c', 2)).toBe('AB');
  });
  it('returns ? for empty / null', () => {
    expect(initials('')).toBe('?');
    expect(initials(null)).toBe('?');
  });
});
