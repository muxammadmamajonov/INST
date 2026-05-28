import { jsx as _jsx } from "react/jsx-runtime";
import { cn } from '@/lib/cn';
/** Segment-style progress (filled cells vs hollow), matches the customer detail mockup. */
export function SegmentProgress({ paid, total, className, }) {
    const cells = Math.max(1, Math.min(total, 36));
    return (_jsx("div", { className: cn('flex gap-1', className), children: Array.from({ length: cells }, (_, i) => (_jsx("span", { className: cn('h-1.5 flex-1 rounded-full', i < paid ? 'bg-ink' : 'bg-ink/10') }, i))) }));
}
/** Thin horizontal track for completion percentages. */
export function LinearProgress({ pct, tone = 'accent', className, }) {
    const fill = tone === 'success' ? 'bg-success' :
        tone === 'warn' ? 'bg-warn' : 'bg-accent';
    return (_jsx("div", { className: cn('h-1.5 w-full overflow-hidden rounded-full bg-ink/8', className), children: _jsx("span", { className: cn('block h-full rounded-full', fill), style: { width: `${Math.min(100, Math.max(0, pct))}%` } }) }));
}
