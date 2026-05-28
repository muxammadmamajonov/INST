import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Loader2, Send } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { api } from '@/lib/api';
import { BOT_USERNAME } from '@/lib/telegram';
import { cn } from '@/lib/cn';
export default function DemoPage() {
    const { i18n } = useTranslation();
    const { locale } = useParams();
    const lng = (locale ?? i18n.language ?? 'uz');
    const [params] = useSearchParams();
    const [form, setForm] = useState({
        businessName: '',
        ownerName: '',
        phone: '+998 ',
        plan: (params.get('plan') ?? 'lite'),
        consent: false,
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [result, setResult] = useState(null);
    const update = (k, v) => setForm((s) => ({ ...s, [k]: v }));
    const submit = async (e) => {
        e.preventDefault();
        if (busy)
            return;
        if (!form.consent) {
            setError(t.consentRequired);
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const { data } = await api.post('/demo/intent', {
                business_name: form.businessName,
                owner_name: form.ownerName,
                phone: form.phone,
                plan_code: form.plan,
                locale: lng,
                referrer: document.referrer || null,
            });
            setResult(data);
            // Open the Telegram deep link in a new tab so the user keeps the redeem
            // instructions visible if they navigate back.
            window.open(data.telegram_url, '_blank', 'noopener,noreferrer');
        }
        catch (err) {
            const e = err;
            setError(e.response?.data?.detail ?? e.message ?? 'Xatolik yuz berdi');
        }
        finally {
            setBusy(false);
        }
    };
    const t = COPY[lng];
    return (_jsxs("div", { className: "min-h-screen bg-cream", children: [_jsx("header", { className: "border-b border-line bg-cream/90 backdrop-blur", children: _jsxs(Container, { className: "flex h-16 items-center", children: [_jsx(Link, { to: `/${lng}`, "aria-label": "Home", children: _jsx(Logo, {}) }), _jsxs(Link, { to: `/${lng}`, className: "ml-auto text-sm text-ink-soft hover:text-ink", children: ["\u2190 ", t.back] })] }) }), _jsx("main", { className: "py-16", children: _jsx(Container, { className: "max-w-2xl", children: result ? (_jsx(SuccessPanel, { data: result, lng: lng })) : (_jsxs(_Fragment, { children: [_jsx("div", { className: "kicker text-accent", children: t.kicker }), _jsx("h1", { className: "mt-2 text-[36px] sm:text-[44px] font-semibold tracking-tight leading-[1.05]", children: t.title }), _jsx("p", { className: "mt-3 max-w-prose text-ink-soft", children: t.sub }), _jsxs("form", { onSubmit: submit, className: "card mt-10 grid grid-cols-1 gap-5 p-6 sm:p-8", children: [_jsx(Field, { label: t.fields.businessName, required: true, children: _jsx("input", { required: true, minLength: 2, maxLength: 120, value: form.businessName, onChange: (e) => update('businessName', e.target.value), className: inputClass, placeholder: "Bismillah Electronics" }) }), _jsxs("div", { className: "grid grid-cols-1 gap-5 sm:grid-cols-2", children: [_jsx(Field, { label: t.fields.ownerName, required: true, children: _jsx("input", { required: true, minLength: 2, maxLength: 80, value: form.ownerName, onChange: (e) => update('ownerName', e.target.value), className: inputClass, placeholder: "Sardor Mamatov" }) }), _jsx(Field, { label: t.fields.phone, required: true, children: _jsx("input", { required: true, minLength: 4, maxLength: 32, type: "tel", value: form.phone, onChange: (e) => update('phone', e.target.value), className: inputClass, placeholder: "+998 90 123 45 67" }) })] }), _jsx(Field, { label: t.fields.plan, children: _jsx("div", { className: "grid grid-cols-3 gap-2", children: ['lite', 'pro', 'scale'].map((code) => (_jsx("button", { type: "button", onClick: () => update('plan', code), className: cn('h-10 rounded-xl border text-sm font-medium transition', form.plan === code
                                                    ? 'border-ink bg-ink text-white'
                                                    : 'border-line bg-cream text-ink-soft hover:border-ink/30'), children: code.toUpperCase() }, code))) }) }), _jsxs("label", { className: "mt-2 flex items-start gap-3 text-sm text-ink-soft", children: [_jsx("input", { type: "checkbox", checked: form.consent, onChange: (e) => update('consent', e.target.checked), className: "mt-1 h-4 w-4 rounded border-line text-accent focus:ring-accent" }), _jsx("span", { children: t.consent })] }), error && (_jsx("div", { className: "rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger", children: error })), _jsx(Button, { type: "submit", variant: "primary", size: "lg", disabled: busy || !form.consent, children: busy ? (_jsxs(_Fragment, { children: [_jsx(Loader2, { size: 18, className: "animate-spin" }), " ", t.submitting] })) : (_jsxs(_Fragment, { children: [_jsx(Send, { size: 18 }), " ", t.submit, " ", _jsx(ArrowRight, { size: 16 })] })) }), _jsx("div", { className: "text-[12px] text-muted", children: t.disclaimer.replace('{{days}}', '7') })] })] })) }) })] }));
}
function SuccessPanel({ data, lng }) {
    const t = COPY[lng];
    return (_jsxs("div", { className: "card p-8 sm:p-10 text-center", children: [_jsx("div", { className: "mx-auto grid h-14 w-14 place-items-center rounded-full bg-[color:var(--c-success-soft)] text-success", children: _jsx(Check, { size: 28 }) }), _jsx("h2", { className: "mt-5 text-3xl font-semibold tracking-tight", children: t.success.title }), _jsx("p", { className: "mt-3 text-ink-soft", children: t.success.body.replace('{{days}}', String(data.trial_days)) }), _jsxs("div", { className: "my-7 inline-flex items-baseline gap-2 rounded-xl border border-line bg-cream px-5 py-3 font-mono text-sm", children: [_jsx("span", { className: "text-muted", children: "demo:" }), _jsx("span", { className: "text-base font-semibold tracking-wider", children: data.slug })] }), _jsx("a", { href: data.telegram_url, target: "_blank", rel: "noopener noreferrer", className: "block", children: _jsxs(Button, { variant: "primary", size: "lg", block: true, children: [_jsx(Send, { size: 18 }), " @", BOT_USERNAME, " \u00B7 ", t.success.openCta, " ", _jsx(ArrowRight, { size: 16 })] }) }), _jsx("p", { className: "mt-4 text-[12px] text-muted", children: t.success.hint })] }));
}
// ── Small bits ─────────────────────────────────────────────────────────────
function Field({ label, required, children, }) {
    return (_jsxs("label", { className: "flex flex-col gap-1.5 text-sm font-medium", children: [_jsxs("span", { children: [label, " ", required && _jsx("span", { className: "text-accent", children: "*" })] }), children] }));
}
const inputClass = 'h-11 w-full rounded-xl border border-line bg-cream px-3 text-base placeholder:text-muted focus:border-ink/30 focus:outline-none focus:bg-white';
const COPY = {
    uz: {
        back: 'Asosiy sahifa',
        kicker: 'DEMO',
        title: '7 kunlik bepul demo',
        sub: "Bu formani to'ldiring — sizning brendingiz ostida ishlaydigan demo bot va panel ochiladi. Karta talab qilinmaydi.",
        fields: {
            businessName: 'Biznes nomi',
            ownerName: 'Sizning ismingiz',
            phone: 'Telefon raqami',
            plan: 'Tarif',
        },
        consent: "Demo davomida ma'lumotlarim sinov uchun ishlatilishiga roziman.",
        consentRequired: "Roziligingizni belgilang.",
        submit: 'Demoni ishga tushirish',
        submitting: 'Yaratilmoqda…',
        disclaimer: '{{days}} kun bepul · karta talab qilinmaydi · istalgan vaqtda bekor qilasiz',
        success: {
            title: 'Demo havola tayyor',
            body: "@MuddatoBot'da bu havolani oching — biznesingiz {{days}} kunlik demo bilan avtomatik tayyor bo'ladi.",
            openCta: 'Ochish',
            hint: "Agar yangi oyna ochilmagan bo'lsa, yuqoridagi tugmani bosing.",
        },
    },
    ru: {
        back: 'На главную',
        kicker: 'ДЕМО',
        title: '7-дневное бесплатное демо',
        sub: 'Заполните форму — мы создадим демо-бот и панель под вашим брендом. Карта не нужна.',
        fields: {
            businessName: 'Название бизнеса',
            ownerName: 'Ваше имя',
            phone: 'Номер телефона',
            plan: 'Тариф',
        },
        consent: 'Согласен на обработку данных в рамках демо-периода.',
        consentRequired: 'Подтвердите согласие.',
        submit: 'Запустить демо',
        submitting: 'Создаём…',
        disclaimer: '{{days}} дней бесплатно · без карты · отмена в любой момент',
        success: {
            title: 'Демо-ссылка готова',
            body: 'Откройте эту ссылку в @MuddatoBot — ваш бизнес автоматически активируется с {{days}}-дневным демо.',
            openCta: 'Открыть',
            hint: 'Если новое окно не открылось, нажмите на кнопку выше.',
        },
    },
};
