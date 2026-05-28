import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';

type Size = 'xs' | 'sm' | 'md' | 'lg';

const sizes: Record<Size, string> = {
  xs: 'h-6  w-6  text-[10px]',
  sm: 'h-8  w-8  text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
};

const tones = [
  'bg-[#1c1f29] text-white',
  'bg-[#e07347] text-white',
  'bg-[#2f8a5b] text-white',
  'bg-[#c98b2e] text-white',
  'bg-[#4f6e9d] text-white',
  'bg-[#7a4f9d] text-white',
];

/** Stable colour from the name — same name always gets the same swatch. */
function hueFromName(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return tones[h % tones.length]!;
}

export function Avatar({
  name,
  photoUrl,
  size = 'md',
  className,
}: {
  name: string | null | undefined;
  photoUrl?: string | null;
  size?: Size;
  className?: string;
}) {
  const label = initials(name);
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name ?? ''}
        className={cn('inline-block rounded-xl object-cover', sizes[size], className)}
        loading="lazy"
      />
    );
  }
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-xl font-semibold tracking-tight',
        hueFromName(name ?? '?'),
        sizes[size],
        className,
      )}
      aria-label={name ?? ''}
    >
      {label}
    </span>
  );
}
