import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
/**
 * The KPI block from the dashboards: small status dot + kicker label,
 * giant tabular-figures value, optional unit, optional delta + hint.
 */
export function KpiCard({ label, value, unit, delta, hint, tone = 'default', formatNumber = true, className, }) {
    const dotTone = tone === 'success' ? 'bg-success' :
        tone === 'warn' ? 'bg-warn' :
            tone === 'danger' ? 'bg-danger' :
                tone === 'accent' ? 'bg-accent' : 'bg-success';
    const display = typeof value === 'number' && formatNumber ? money(value) : value;
    return (_jsxs("div", { className: cn('card p-5 flex flex-col gap-3 min-h-[150px]', className), children: [_jsxs("div", { className: "flex items-center gap-2 text-[13px] text-ink-soft", children: [_jsx("span", { className: cn('h-1.5 w-1.5 rounded-full', dotTone) }), _jsx("span", { className: "font-medium", children: label })] }), _jsxs("div", { className: "flex items-end gap-2 leading-none", children: [_jsx("span", { className: "text-[40px] font-semibold tabular-nums tracking-tight", children: display }), unit && _jsx("span", { className: "mb-1 text-xs uppercase tracking-wider text-muted", children: unit })] }), (hint || delta) && (_jsxs("div", { className: "mt-auto flex items-center justify-between text-[12px]", children: [hint && _jsx("span", { className: "text-muted", children: hint }), delta && (_jsx("span", { className: cn('font-medium', delta.positive ? 'text-success' : 'text-danger'), children: delta.value }))] }))] }));
}
