import { describe, it, expect } from 'vitest';
import { safeInternalPath } from './url';

describe('safeInternalPath (#156 — open-redirect guard)', () => {
  it('keeps safe root-relative paths', () => {
    expect(safeInternalPath('/app')).toBe('/app');
    expect(safeInternalPath('/uz/tenant/overview?x=1')).toBe('/uz/tenant/overview?x=1');
  });

  it('blocks protocol-relative + backslash tricks', () => {
    expect(safeInternalPath('//evil.com')).toBe('/app');
    expect(safeInternalPath('/\\evil.com')).toBe('/app');
  });

  it('blocks absolute URLs + scheme injections', () => {
    expect(safeInternalPath('https://evil.com')).toBe('/app');
    expect(safeInternalPath('javascript:alert(1)')).toBe('/app');
  });

  it('falls back on empty / missing / relative / leading-space', () => {
    expect(safeInternalPath(null)).toBe('/app');
    expect(safeInternalPath('')).toBe('/app');
    expect(safeInternalPath('app/x')).toBe('/app');
    expect(safeInternalPath(' //evil')).toBe('/app');
  });

  it('honours a custom fallback', () => {
    expect(safeInternalPath(null, '/uz')).toBe('/uz');
  });
});
