import { describe, it, expect } from 'vitest';
import { isSubpagePath } from './nav';

// Realistic client roots, incl. the home which the others nest under.
const roots = ['/uz/me', '/uz/me/installments', '/uz/me/profile'];

describe('isSubpagePath (#33 — hide bottom bar on subpages)', () => {
  it('a known root tab is NOT a subpage (bar stays)', () => {
    expect(isSubpagePath('/uz/me', roots)).toBe(false);
    expect(isSubpagePath('/uz/me/installments', roots)).toBe(false);
    expect(isSubpagePath('/uz/me/installments/', roots)).toBe(false); // trailing slash
  });

  it('a drill-down deeper than a root IS a subpage (bar hides)', () => {
    expect(isSubpagePath('/uz/me/installments/abc123', roots)).toBe(true);
    expect(isSubpagePath('/uz/me/installments/abc123/pay', roots)).toBe(true);
  });

  it('the persona home is not flagged even though roots nest under it', () => {
    // /uz/me/installments starts with "/uz/me/" but is itself a root → not a subpage.
    expect(isSubpagePath('/uz/me/installments', roots)).toBe(false);
  });

  it('fail-safe: an unmatched path keeps the bar', () => {
    expect(isSubpagePath('/uz/tenant/overview', roots)).toBe(false);
  });
});
