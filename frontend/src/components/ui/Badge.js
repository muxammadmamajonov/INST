import { jsx as _jsx } from "react/jsx-runtime";
import { cn } from '@/lib/cn';
const tones = {
    neutral: 'bg-line text-ink-soft',
    accent: 'bg-[color:var(--c-accent-soft)] text-accent',
    success: 'bg-[color:var(--c-success-soft)] text-success',
    warn: 'bg-[color:var(--c-warn-soft)]    text-warn',
    danger: 'bg-[color:var(--c-danger-soft)]  text-danger',
    dark: 'bg-ink text-white',
};
export function Badge({ children, tone = 'neutral', className, }) {
    return (_jsx("span", { className: cn('pill', tones[tone], className), children: children }));
}
/** Three-letter capsule like the design uses (ACT / DEM / SUS / BLK). */
const STATUS_LABEL = {
    active: { label: 'ACT', tone: 'success' },
    demo: { label: 'DEM', tone: 'accent' },
    suspended: { label: 'SUS', tone: 'warn' },
    blocked: { label: 'BLK', tone: 'danger' },
    pending: { label: 'PND', tone: 'warn' },
    approved: { label: 'OK', tone: 'success' },
    rejected: { label: 'REJ', tone: 'danger' },
    overdue: { label: 'OVD', tone: 'danger' },
    completed: { label: 'DONE', tone: 'neutral' },
    draft: { label: 'DRF', tone: 'neutral' },
};
export function StatusBadge({ status, className }) {
    const entry = STATUS_LABEL[status] ?? { label: status.slice(0, 3).toUpperCase(), tone: 'neutral' };
    return _jsx(Badge, { tone: entry.tone, className: cn('font-mono tracking-wider', className), children: entry.label });
}
