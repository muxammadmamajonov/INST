import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Send, ArrowRight } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/Button';
import { BOT_USERNAME, isInsideTelegram, openInTelegramUrl } from '@/lib/telegram';
import { bootstrapTelegramAutoLogin } from '@/hooks/useMe';
import { getSessionToken } from '@/lib/api';
/**
 * Two-column login:
 *   • If we're already inside Telegram → boot initData → push to /app
 *   • Else → primary CTA = "Open in @MuddatoBot" deep link
 *            secondary  = Telegram Login Widget (legacy, requires /setdomain)
 */
export default function LoginPage() {
    const { t } = useTranslation();
    const nav = useNavigate();
    const [params] = useSearchParams();
    const next = params.get('next') ?? '/app';
    // Inside Telegram → finish login automatically and bounce.
    useEffect(() => {
        if (!isInsideTelegram())
            return;
        (async () => {
            const ok = await bootstrapTelegramAutoLogin();
            if (ok || getSessionToken())
                nav(next, { replace: true });
        })();
    }, [nav, next]);
    return (_jsxs("main", { className: "grid min-h-screen lg:grid-cols-2", children: [_jsxs("section", { className: "relative hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-12", children: [_jsx(Logo, { className: "text-white" }), _jsxs("div", { children: [_jsx("div", { className: "kicker text-white/60 mb-3", children: "MUDDATO \u00B7 CRM" }), _jsx("h2", { className: "text-[44px] font-semibold leading-[1.05] tracking-tight max-w-[480px]", children: "Bo'lib to'lashlarni Telegram orqali boshqaring." }), _jsx("p", { className: "mt-4 text-white/70 max-w-[440px]", children: "Mijoz, mahsulot va to'lov jadvali \u2014 bir joyda. Eslatmalar avtomatik, hisobotlar tayyor." })] }), _jsxs("div", { className: "text-[12px] text-white/40", children: ["\u00A9 Muddato ", new Date().getFullYear()] })] }), _jsx("section", { className: "flex flex-col items-center justify-center bg-cream px-6 py-10", children: _jsxs("div", { className: "w-full max-w-[420px]", children: [_jsx(Logo, { className: "lg:hidden mb-10" }), _jsx("div", { className: "kicker mb-2", children: t('common.appKicker') }), _jsx("h1", { className: "text-[34px] font-semibold tracking-tight", children: t('auth.loginTitle') }), _jsx("p", { className: "mt-3 text-ink-soft", children: t('auth.loginDescription') }), _jsx("a", { href: openInTelegramUrl('login'), target: "_blank", rel: "noreferrer", className: "mt-8 block", children: _jsxs(Button, { variant: "primary", size: "lg", block: true, children: [_jsx(Send, { size: 18 }), " @", BOT_USERNAME, " \u00B7 ", t('auth.openInTelegram', "Telegram'da ochish"), _jsx(ArrowRight, { size: 16 })] }) }), _jsx("p", { className: "mt-4 text-[12px] text-muted leading-relaxed", children: t('auth.openInTelegramHint', "Tugma sizni botga olib boradi. Bot'da \"Muddato'ni ochish\" tugmasini bossangiz — avtomatik kirasiz.") }), _jsxs("div", { className: "my-7 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted", children: [_jsx("span", { className: "h-px flex-1 bg-line" }), t('auth.or', 'yoki'), _jsx("span", { className: "h-px flex-1 bg-line" })] }), _jsxs(Link, { to: "/uz", className: "block text-center text-sm text-ink-soft hover:text-ink", children: ["\u2190 ", t('auth.backHome', 'Asosiy sahifaga qaytish')] })] }) })] }));
}
