import { cn } from '@/lib/cn';

interface Props {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  /** Accessible label (falls back to aria only). */
  label?: string;
  className?: string;
  /** Compact size for dense rows. */
  size?: 'sm' | 'md';
}

/**
 * On/off toggle switch — the premium replacement for setting checkboxes.
 * It's a real <button role="switch"> so it's keyboard- and SR-accessible.
 * Use for boolean *settings* (enable/disable). Keep plain checkboxes for
 * consent and multi-select.
 */
export function Switch({ checked, onChange, disabled, label, className, size = 'md' }: Props) {
  const track = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11';
  const knob = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const on = size === 'sm' ? 'translate-x-[18px]' : 'translate-x-[22px]';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex shrink-0 items-center rounded-full transition disabled:opacity-50',
        track,
        checked ? 'bg-accent' : 'bg-line',
        className,
      )}
    >
      <span className={cn('inline-block transform rounded-full bg-white shadow transition',
                          knob, checked ? on : 'translate-x-0.5')} />
    </button>
  );
}
