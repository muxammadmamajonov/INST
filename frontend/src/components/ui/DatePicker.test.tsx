// @vitest-environment jsdom
/** (#266) The month-nav chevrons are icon-only; they must expose an accessible
 *  name so a screen reader can distinguish prev from next. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// Echo the t() default so aria-labels are deterministic without booting real
// i18next (which would pull in the browser LanguageDetector under jsdom).
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, def?: string) => def ?? _key,
    i18n: { language: 'uz' },
  }),
}));

import { DatePicker } from './DatePicker';

afterEach(cleanup);

describe('DatePicker month-nav accessibility (#266)', () => {
  it('exposes accessible names on the prev/next month buttons once open', () => {
    render(<DatePicker value="" onChange={() => {}} placeholder="Sanani tanlang" />);
    // Only the trigger exists until opened.
    fireEvent.click(screen.getByRole('button', { name: /sanani tanlang/i }));
    expect(screen.getByRole('button', { name: 'Oldingi oy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keyingi oy' })).toBeInTheDocument();
  });
});
