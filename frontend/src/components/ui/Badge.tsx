import { cn } from '@/lib/cn';

export type BadgeTone =
  | 'neutral' | 'accent' | 'success' | 'warn' | 'danger' | 'dark';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-line text-ink-soft',
  accent:  'bg-[color:var(--c-accent-soft)] text-accent',
  success: 'bg-[color:var(--c-success-soft)] text-success',
  warn:    'bg-[color:var(--c-warn-soft)]    text-warn',
  danger:  'bg-[color:var(--c-danger-soft)]  text-danger',
  dark:    'bg-ink text-white',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span className={cn('pill', tones[tone], className)}>{children}</span>
  );
}

/** Three-letter capsule like the design uses (ACT / DEM / SUS / BLK). */
const STATUS_LABEL: Record<string, { label: string; tone: BadgeTone }> = {
  active:    { label: 'ACT',  tone: 'success' },
  demo:      { label: 'DEM',  tone: 'accent'  },
  suspended: { label: 'SUS',  tone: 'warn'    },
  blocked:   { label: 'BLK',  tone: 'danger'  },
  pending:   { label: 'PND',  tone: 'warn'    },
  approved:  { label: 'OK',   tone: 'success' },
  rejected:  { label: 'REJ',  tone: 'danger'  },
  overdue:   { label: 'OVD',  tone: 'danger'  },
  completed: { label: 'DONE', tone: 'neutral' },
  draft:     { label: 'DRF',  tone: 'neutral' },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const entry = STATUS_LABEL[status] ?? { label: status.slice(0, 3).toUpperCase(), tone: 'neutral' as BadgeTone };
  return <Badge tone={entry.tone} className={cn('font-mono tracking-wider', className)}>{entry.label}</Badge>;
}
