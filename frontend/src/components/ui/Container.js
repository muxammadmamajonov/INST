import { jsx as _jsx } from "react/jsx-runtime";
import { cn } from '@/lib/cn';
export function Container({ children, className }) {
    return _jsx("div", { className: cn('mx-auto w-full max-w-content px-6 lg:px-10', className), children: children });
}
