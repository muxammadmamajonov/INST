/* eslint-disable react-refresh/only-export-components -- UI-kit module: the
   SmartContact input is colocated with its phone/email validators. The rule
   only guards dev-time Fast Refresh. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { inputCls, inputErrCls } from './Modal';

const EMAIL_DOMAINS = [
  'gmail.com', 'icloud.com', 'mail.ru', 'yandex.ru', 'outlook.com',
  'yahoo.com', 'proton.me', 'inbox.ru',
];

interface Props {
  value: string;
  onChange: (v: string) => void;
  onMetaChange?: (m: { kind: 'phone' | 'email' | 'empty'; valid: boolean }) => void;
  required?: boolean;
  id?: string;
  label?: string;
  className?: string;
  /** (#284) Render the shared error state (red border + aria-invalid). */
  error?: boolean;
}

/**
 * Auto-detects whether the user is typing a phone or an email.
 *
 *  - Starts with a digit / "+"      → phone mode. Forces +998 prefix and the
 *    classic UZ mask (max 9 digits after country code).
 *  - Starts with a letter           → email mode. Suggests popular domains in
 *    a dropdown once the user enters "@" or one is implied.
 *
 *  Pasting / re-typing flips the mode automatically.
 */
export function SmartContact({
  value, onChange, onMetaChange, required, id = 'contact', label, className, error,
}: Props) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'phone' | 'email' | 'empty'>(detectMode(value));
  const [showSuggest, setShowSuggest] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const m = detectMode(value);
    setMode(m);
    onMetaChange?.({
      kind: m,
      valid: m === 'phone' ? isValidPhone(value) : m === 'email' ? isValidEmail(value) : false,
    });
  }, [value, onMetaChange]);

  const suggestions = useMemo(() => {
    if (mode !== 'email') return [] as string[];
    const at = value.indexOf('@');
    if (at < 0) return [] as string[];
    const localPart = value.slice(0, at);
    const domainPart = value.slice(at + 1).toLowerCase();
    if (!domainPart) {
      return EMAIL_DOMAINS.map((d) => `${localPart}@${d}`);
    }
    // If user already typed a complete recognised domain, hide.
    if (EMAIL_DOMAINS.includes(domainPart)) return [];
    // If user typed a TLD-ish domain (has dot), assume custom — hide suggestions.
    if (domainPart.includes('.')) return [];
    return EMAIL_DOMAINS
      .filter((d) => d.startsWith(domainPart))
      .map((d) => `${localPart}@${d}`);
  }, [mode, value]);

  const handleChange = (raw: string) => {
    let next = raw;
    const detected = detectMode(next);
    if (detected === 'phone') {
      next = formatPhoneInput(next);
    } else if (detected === 'email') {
      next = next.replace(/\s+/g, '');
    }
    setMode(detected);
    onChange(next);
    setShowSuggest(detected === 'email');
  };

  return (
    <label htmlFor={id} className={cn('flex flex-col gap-1.5 text-sm font-medium', className)}>
      {label && (
        <span>
          {label} {required && <span className="text-accent">*</span>}
        </span>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          required={required}
          inputMode={mode === 'phone' ? 'tel' : 'email'}
          autoComplete={mode === 'phone' ? 'tel' : 'email'}
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => setShowSuggest(mode === 'email')}
          onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
          placeholder={t('smartContact.placeholder', '+998 90 123 45 67 yoki you@example.com')}
          aria-invalid={error ? 'true' : undefined}
          className={cn(inputCls, error && inputErrCls)}
        />
        {showSuggest && suggestions.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-line bg-surface shadow-pop">
            {suggestions.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); onChange(s); setShowSuggest(false); }}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-ink/5"
                >{s}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <span className="text-[11px] text-muted">
        {mode === 'phone' && (isValidPhone(value) ? t('smartContact.phoneValid', 'Telefon raqami ✓') : t('smartContact.phoneHint', "+998 bilan boshlanadi · 9 ta raqam"))}
        {mode === 'email' && (isValidEmail(value) ? t('smartContact.emailValid', 'E-pochta ✓') : t('smartContact.emailHint', 'E-pochta manzili'))}
        {mode === 'empty' && t('smartContact.emptyHint', 'Telefon raqami yoki e-pochta manzili')}
      </span>
    </label>
  );
}

// ── helpers ─────────────────────────────────────────────────────────────────

function detectMode(value: string): 'phone' | 'email' | 'empty' {
  const v = value.trim();
  if (!v) return 'empty';
  if (/^[+\d]/.test(v)) return 'phone';
  return 'email';
}

/** Format any phone input as ``+998 NN NNN NN NN``. Discards anything beyond 9
 *  digits after the country code, and strips non-digits other than the leading "+". */
function formatPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  // If the user types a leading 0 or 9, treat the whole thing as local.
  if (digits.startsWith('998')) digits = digits.slice(3);
  digits = digits.slice(0, 9);                              // cap at 9 digits
  const parts = [
    '+998',
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ].filter(Boolean);
  return parts.join(' ').replace(/\s+$/, '');
}

export function isValidPhone(v: string): boolean {
  return /^\+998 \d{2} \d{3} \d{2} \d{2}$/.test(v.trim());
}
export function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}
