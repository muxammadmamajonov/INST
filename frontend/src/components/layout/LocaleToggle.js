import { jsx as _jsx } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { SUPPORTED_LOCALES } from '@/i18n';
/** "O'Z / RU" pill toggle in the topbar — also rewrites the URL prefix. */
export function LocaleToggle({ className }) {
    const { i18n } = useTranslation();
    const nav = useNavigate();
    const { locale: pathLocale } = useParams();
    const current = (pathLocale ?? i18n.language);
    const setLocale = (next) => {
        if (next === current)
            return;
        i18n.changeLanguage(next);
        const here = location.pathname;
        const rewritten = here.replace(/^\/(uz|ru)(?=\/|$)/, `/${next}`);
        nav(rewritten === here ? `/${next}` : rewritten);
    };
    return (_jsx("div", { className: cn('flex items-center rounded-xl border border-line bg-surface p-1 text-[12px] font-medium', className), children: SUPPORTED_LOCALES.map((l) => (_jsx("button", { onClick: () => setLocale(l), className: cn('h-7 rounded-lg px-2.5 transition', current === l ? 'bg-ink text-white' : 'text-ink-soft hover:bg-ink/5'), children: l === 'uz' ? "O'Z" : 'RU' }, l))) }));
}
