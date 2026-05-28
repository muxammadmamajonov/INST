import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from '@/lib/cn';
/** Inline SVG of the muddato wordmark + spinning ring glyph. */
export function Logo({ size = 28, className }) {
    return (_jsxs("span", { className: cn('inline-flex items-center gap-2 text-ink', className), children: [_jsxs("svg", { width: size, height: size, viewBox: "0 0 32 32", "aria-hidden": true, children: [_jsx("circle", { cx: "16", cy: "16", r: "11", fill: "none", stroke: "currentColor", strokeWidth: "3", opacity: "0.18" }), _jsx("path", { d: "M 16 5 A 11 11 0 1 1 6.74 21.6", fill: "none", stroke: "#e07347", strokeWidth: "3", strokeLinecap: "round" }), _jsx("circle", { cx: "6.74", cy: "21.6", r: "2.6", fill: "#e07347" })] }), _jsx("span", { className: "text-[19px] font-semibold tracking-tight", children: "muddato" })] }));
}
