import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from '@/lib/cn';
/** Top of every page — kicker / huge title / subtitle / right-side actions. */
export function PageHeader({ kicker, title, subtitle, actions, className }) {
    return (_jsxs("header", { className: cn('mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className), children: [_jsxs("div", { className: "min-w-0", children: [kicker && _jsx("div", { className: "kicker mb-2", children: kicker }), _jsx("h1", { className: "text-[28px] md:text-[34px] font-semibold tracking-tight leading-none", children: title }), subtitle && _jsx("p", { className: "mt-2 text-sm text-ink-soft max-w-[60ch]", children: subtitle })] }), actions && _jsx("div", { className: "flex items-center gap-2 shrink-0 flex-wrap", children: actions })] }));
}
