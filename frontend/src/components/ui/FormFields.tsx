import { useMemo, useRef, useState } from 'react';
import { AtSign, Mail, Phone } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputCls } from './Modal';
import { formatUzPhone } from '@/lib/phone';

// ── PhoneInput ───────────────────────────────────────────────────────────────
// Hard-locked +998 prefix, numeric keyboard, auto-spaced `+998 94 116 28 13`.
// Letters / symbols are stripped; the prefix can never be deleted.

interface PhoneProps {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
  /** Show the leading phone glyph (default true). */
  icon?: boolean;
}

export function PhoneInput({ value, onChange, id = 'phone', disabled, className, icon = true }: PhoneProps) {
  const handle = (raw: string) => onChange(formatUzPhone(raw));
  return (
    <div className="relative">
      {icon && <Phone size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />}
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        disabled={disabled}
        value={value}
        onChange={(e) => handle(e.target.value)}
        onFocus={(e) => { if (!e.target.value) onChange('+998 '); }}
        onKeyDown={(e) => {
          // Block deleting into the +998 prefix.
          const prefixLen = '+998 '.length;
          const caret = (e.target as HTMLInputElement).selectionStart ?? 0;
          if ((e.key === 'Backspace' && caret <= prefixLen) ||
              (e.key === 'Delete' && caret < prefixLen)) {
            e.preventDefault();
          }
        }}
        placeholder="+998 94 116 28 13"
        className={cn(inputCls, icon && 'pl-9', className)}
      />
    </div>
  );
}

// ── EmailInput ───────────────────────────────────────────────────────────────
// Email keyboard + popular-domain autocompletion (matches the landing page set).

const EMAIL_DOMAINS = [
  'gmail.com', 'mail.ru', 'inbox.ru', 'icloud.com', 'yandex.ru',
  'outlook.com', 'yahoo.com', 'umail.uz',
];

interface EmailProps {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  icon?: boolean;
}

export function EmailInput({ value, onChange, id = 'email', disabled, className, placeholder = 'salom@gmail.com', icon = true }: EmailProps) {
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const suggestions = useMemo(() => {
    const at = value.indexOf('@');
    if (at < 0) return [] as string[];
    const local = value.slice(0, at);
    if (!local) return [] as string[];
    const domain = value.slice(at + 1).toLowerCase();
    if (!domain) return EMAIL_DOMAINS.map((d) => `${local}@${d}`);
    if (EMAIL_DOMAINS.includes(domain) || domain.includes('.')) return [];
    return EMAIL_DOMAINS.filter((d) => d.startsWith(domain)).map((d) => `${local}@${d}`);
  }, [value]);

  return (
    <div className="relative">
      {icon && <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />}
      <input
        ref={ref}
        id={id}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="off"
        spellCheck={false}
        disabled={disabled}
        value={value}
        onChange={(e) => { onChange(e.target.value.replace(/\s+/g, '')); setShow(true); }}
        onFocus={() => setShow(true)}
        onBlur={() => setTimeout(() => setShow(false), 150)}
        placeholder={placeholder}
        className={cn(inputCls, icon && 'pl-9', className)}
      />
      {show && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-line bg-surface shadow-pop">
          {suggestions.map((s) => (
            <li key={s}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); onChange(s); setShow(false); }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-ink/5"
              >{s}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── TelegramInput ─────────────────────────────────────────────────────────────
// Fixed, non-editable "@" prefix so users never type "@" twice or paste a full
// https://t.me/… link. We strip "@", URL noise and whitespace, keeping only the
// bare username. The stored value is the username WITHOUT the leading "@".

/** Normalise any pasted telegram reference to a bare username. */
export function normalizeTgUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(t\.me|telegram\.me|telegram\.dog)\//i, '')
    .replace(/^@+/, '')
    .replace(/[^A-Za-z0-9_]/g, '');
}

interface TgProps {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

export function TelegramInput({ value, onChange, id = 'telegram', disabled, className, placeholder = 'username' }: TgProps) {
  return (
    <div className={cn('flex items-stretch overflow-hidden rounded-xl border border-line bg-cream focus-within:border-ink/30 focus-within:bg-white', className)}>
      <span className="flex items-center gap-1 border-r border-line bg-ink/5 px-3 text-base font-medium text-ink-soft">
        <AtSign size={15} className="text-muted" />
      </span>
      <input
        id={id}
        type="text"
        inputMode="text"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(normalizeTgUsername(e.target.value))}
        placeholder={placeholder}
        className="h-11 min-w-0 flex-1 bg-transparent px-3 text-base placeholder:text-muted focus:outline-none"
      />
    </div>
  );
}
