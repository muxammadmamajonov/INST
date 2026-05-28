import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Bell, Calculator, Check, ChevronDown, CreditCard, MessageSquare, Play, ShieldCheck, Smartphone, Wallet, } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { LocaleToggle } from '@/components/layout/LocaleToggle';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { KpiCard } from '@/components/ui/KpiCard';
import { BOT_USERNAME } from '@/lib/telegram';
import { cn } from '@/lib/cn';
// Order must mirror scroll order: product → audience (stats) → pricing → faq → contact
const NAV = [
    { href: '#product', key: 'product' },
    { href: '#audience', key: 'audience' },
    { href: '#pricing', key: 'pricing' },
    { href: '#faq', key: 'faq' },
    { href: '#contact', key: 'contact' },
];
export default function LandingPage() {
    const { i18n } = useTranslation();
    const { locale } = useParams();
    const lng = (locale ?? i18n.language ?? 'uz');
    return (_jsxs("div", { className: "min-h-screen bg-cream text-ink", children: [_jsx(SiteHeader, { lng: lng }), _jsx(Hero, { lng: lng }), _jsx(TrustBar, { lng: lng }), _jsx(HowItWorks, { lng: lng }), _jsx(Features, { lng: lng }), _jsx(ProductTour, { lng: lng }), _jsx(Stats, { lng: lng }), _jsx(Pricing, { lng: lng }), _jsx(Testimonials, { lng: lng }), _jsx(Faq, { lng: lng }), _jsx(FinalCta, { lng: lng }), _jsx(SiteFooter, { lng: lng })] }));
}
// ── Header ──────────────────────────────────────────────────────────────────
function SiteHeader({ lng }) {
    return (_jsx("header", { className: "sticky top-0 z-40 border-b border-line bg-cream/90 backdrop-blur", children: _jsxs(Container, { className: "flex h-16 items-center gap-3 sm:gap-6", children: [_jsx(Link, { to: `/${lng}`, className: "shrink-0", children: _jsx(Logo, {}) }), _jsx("nav", { className: "hidden lg:flex items-center gap-6 text-sm text-ink-soft", children: NAV.map((n) => (_jsx("a", { href: n.href, className: "hover:text-ink transition", children: tCopy(lng, `nav.${n.key}`) }, n.key))) }), _jsxs("div", { className: "ml-auto flex items-center gap-1.5 sm:gap-2", children: [_jsx(LocaleToggle, {}), _jsx(Link, { to: "/auth/login", className: "hidden md:inline-flex h-10 items-center px-3 text-sm text-ink-soft hover:text-ink", children: tCopy(lng, 'cta.signIn') }), _jsx(Link, { to: `/${lng}/demo`, children: _jsxs(Button, { variant: "dark", size: "md", className: "px-3 sm:px-4", children: [_jsx("span", { className: "hidden sm:inline", children: tCopy(lng, 'cta.startDemo') }), _jsx("span", { className: "sm:hidden", children: "Demo" }), _jsx(ArrowRight, { size: 16 })] }) })] })] }) }));
}
// ── Hero ────────────────────────────────────────────────────────────────────
function Hero({ lng }) {
    return (_jsx("section", { className: "border-b border-line", children: _jsxs(Container, { className: "grid grid-cols-1 gap-12 py-16 lg:grid-cols-2 lg:py-24", children: [_jsxs("div", { children: [_jsxs("span", { className: "inline-flex items-center gap-2 rounded-pill border border-line bg-surface px-3 py-1 text-[12px] text-ink-soft", children: [_jsx("span", { className: "h-1.5 w-1.5 rounded-full bg-success" }), tCopy(lng, 'hero.tag')] }), _jsxs("h1", { className: "mt-6 text-[36px] sm:text-[52px] lg:text-[68px] font-semibold leading-[1.05] sm:leading-[1.02] tracking-tight break-words", children: [tCopy(lng, 'hero.title.l1'), ' ', _jsx("span", { className: "text-accent", children: tCopy(lng, 'hero.title.accent') }), ' ', tCopy(lng, 'hero.title.l2')] }), _jsx("p", { className: "mt-6 max-w-[560px] text-ink-soft text-[17px] leading-relaxed", children: tCopy(lng, 'hero.sub') }), _jsxs("div", { className: "mt-8 flex flex-wrap items-center gap-3", children: [_jsx(Link, { to: `/${lng}/demo`, children: _jsxs(Button, { variant: "dark", size: "lg", children: [tCopy(lng, 'cta.startDemo'), " ", _jsx(ArrowRight, { size: 18 })] }) }), _jsxs("button", { className: "inline-flex h-12 items-center gap-2 px-3 text-sm font-medium text-ink-soft hover:text-ink", children: [_jsx(Play, { size: 16, className: "text-accent" }), " ", tCopy(lng, 'cta.watchVideo')] })] }), _jsxs("div", { className: "mt-10 flex items-center gap-4", children: [_jsx("div", { className: "flex -space-x-2", children: ['#1c1f29', '#e07347', '#2f8a5b', '#c98b2e'].map((c, i) => (_jsx("span", { className: "h-8 w-8 rounded-full ring-2 ring-cream", style: { background: c } }, i))) }), _jsx("p", { className: "text-[13px] text-muted", children: tCopy(lng, 'hero.socialProof') })] })] }), _jsx(HeroIllustration, {})] }) }));
}
function HeroIllustration() {
    const slices = [
        { key: 'a', label: 'Active', value: 184, color: '#2f8a5b' },
        { key: 'o', label: 'Overdue', value: 12, color: '#e07347' },
        { key: 'd', label: 'Done', value: 14, color: '#1c1f29' },
    ];
    const series = [
        { x: 'may', y: 4 }, { x: 'iyn', y: 6 }, { x: 'iyl', y: 5 },
        { x: 'avg', y: 8 }, { x: 'sen', y: 9 }, { x: 'okt', y: 11 }, { x: 'noy', y: 13 },
    ];
    return (_jsxs("div", { className: "relative isolate pb-20 sm:pb-20 lg:pb-0", children: [_jsxs("div", { className: "card relative overflow-hidden p-4 sm:p-5 lg:translate-y-3 lg:-rotate-1", children: [_jsxs("div", { className: "grid grid-cols-2 gap-3 sm:gap-4", children: [_jsx(KpiCard, { label: "MRR", value: '12 480', unit: "K UZS", delta: { value: '+9.4%', positive: true }, tone: "success" }), _jsx(KpiCard, { label: "Approved", value: '48 720', unit: "K UZS", delta: { value: '+17.9%', positive: true }, tone: "success" })] }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 sm:mt-4 sm:gap-4 md:grid-cols-2", children: [_jsx("div", { className: "card p-4", children: _jsx(Spark, { data: series }) }), _jsx("div", { className: "card p-4", children: _jsx(Donut, { slices: slices, total: 210, totalLabel: "total" }) })] })] }), _jsx(PhonePreview, {})] }));
}
function PhonePreview() {
    return (_jsx("div", { className: "pointer-events-none absolute -bottom-4 right-2 w-[180px] sm:-bottom-8 sm:-right-6 sm:w-[260px] lg:-bottom-4 lg:-right-2", children: _jsx("div", { className: "rounded-[24px] border-[7px] border-ink bg-cream p-2 shadow-pop sm:rounded-[36px] sm:border-[10px] sm:p-3", children: _jsxs("div", { className: "rounded-xl bg-accent p-3 text-accent-ink sm:rounded-2xl sm:p-4", children: [_jsx("div", { className: "text-[10px] font-medium uppercase tracking-kicker text-white/70 sm:text-[11px]", children: "KEYINGI TO'LOV" }), _jsx("div", { className: "mt-1 text-2xl font-semibold tabular-nums leading-none sm:mt-2 sm:text-3xl", children: "520 000" }), _jsx("div", { className: "mt-1 text-[10px] text-white/80 sm:text-[11px]", children: "3 kun qoldi" }), _jsx("div", { className: "mt-3 rounded-pill bg-white px-3 py-1.5 text-center text-[11px] font-semibold text-accent sm:py-2 sm:text-[12px]", children: "Chek yuborish" })] }) }) }));
}
// ── Trust bar ───────────────────────────────────────────────────────────────
function TrustBar({ lng }) {
    const brands = ['BISMILLAH', 'OLMA', 'TEXNO BOZOR', 'TOSHKENT MOBILE', 'ANDIJON TELECOM'];
    return (_jsx("section", { className: "border-b border-line py-10", children: _jsxs(Container, { children: [_jsx("div", { className: "kicker text-muted", children: tCopy(lng, 'trust.kicker') }), _jsx("div", { className: "mt-4 flex flex-wrap items-center gap-x-10 gap-y-4 text-sm font-semibold tracking-wider text-ink-soft", children: brands.map((b) => _jsx("span", { children: b }, b)) })] }) }));
}
// ── How it works ────────────────────────────────────────────────────────────
function HowItWorks({ lng }) {
    const steps = [1, 2, 3];
    return (_jsx("section", { id: "how", className: "border-b border-line py-20", children: _jsxs(Container, { children: [_jsx("div", { className: "kicker text-accent", children: tCopy(lng, 'how.kicker') }), _jsx("h2", { className: "mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight", children: tCopy(lng, 'how.title') }), _jsx("div", { className: "mt-12 grid grid-cols-1 gap-6 md:grid-cols-3", children: steps.map((n) => (_jsxs("article", { className: "card p-7", children: [_jsx("div", { className: "font-mono text-sm text-muted", children: String(n).padStart(2, '0') }), _jsx("h3", { className: "mt-3 text-xl font-semibold tracking-tight", children: tCopy(lng, `how.step${n}.title`) }), _jsx("p", { className: "mt-3 text-sm text-ink-soft leading-relaxed", children: tCopy(lng, `how.step${n}.body`) })] }, n))) })] }) }));
}
// ── Features grid ───────────────────────────────────────────────────────────
function Features({ lng }) {
    const items = [
        { key: 'calc', icon: Calculator },
        { key: 'payment', icon: Wallet },
        { key: 'reminder', icon: Bell },
        { key: 'roles', icon: ShieldCheck },
        { key: 'reports', icon: CreditCard },
        { key: 'bot', icon: MessageSquare },
    ];
    return (_jsx("section", { className: "border-b border-line py-20", children: _jsxs(Container, { children: [_jsx("div", { className: "kicker text-accent", children: tCopy(lng, 'features.kicker') }), _jsx("h2", { className: "mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight", children: tCopy(lng, 'features.title') }), _jsx("p", { className: "mt-4 max-w-2xl text-ink-soft", children: tCopy(lng, 'features.sub') }), _jsx("div", { className: "mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 lg:grid-cols-3", children: items.map(({ key, icon: Icon }) => (_jsxs("div", { className: "bg-surface p-6", children: [_jsx("div", { className: "grid h-10 w-10 place-items-center rounded-xl bg-[color:var(--c-accent-soft)] text-accent", children: _jsx(Icon, { size: 18 }) }), _jsx("h3", { className: "mt-4 font-semibold tracking-tight", children: tCopy(lng, `features.${key}.title`) }), _jsx("p", { className: "mt-2 text-sm text-ink-soft", children: tCopy(lng, `features.${key}.body`) })] }, key))) })] }) }));
}
// ── Product tour ────────────────────────────────────────────────────────────
function ProductTour({ lng }) {
    const tabs = ['overview', 'customers', 'installments', 'payments', 'broadcasts'];
    const [active, setActive] = useState('overview');
    return (_jsx("section", { id: "product", className: "border-b border-line bg-surface py-20", children: _jsxs(Container, { children: [_jsx("div", { className: "kicker text-accent", children: tCopy(lng, 'tour.kicker') }), _jsx("h2", { className: "mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight", children: tCopy(lng, 'tour.title') }), _jsx("div", { className: "mt-8 flex flex-wrap gap-2", children: tabs.map((tab) => (_jsx("button", { onClick: () => setActive(tab), className: cn('h-9 rounded-pill border px-4 text-sm font-medium transition', active === tab
                            ? 'border-ink bg-ink text-white'
                            : 'border-line bg-cream text-ink-soft hover:text-ink'), children: tCopy(lng, `tour.tabs.${tab}`) }, tab))) }), _jsx("div", { className: "mt-8 card overflow-hidden p-0", children: _jsxs("div", { className: "grid grid-cols-1 gap-0 md:grid-cols-[260px_1fr]", children: [_jsxs("div", { className: "hidden border-r border-line bg-cream p-5 md:block", children: [_jsx(Logo, {}), _jsxs("div", { className: "mt-4 rounded-card border border-line bg-surface p-3 text-sm", children: [_jsx("div", { className: "font-semibold", children: "Bismillah Electronics" }), _jsx("div", { className: "text-[11px] text-muted", children: "Business" })] }), _jsx("ul", { className: "mt-4 space-y-1 text-sm text-ink-soft", children: tabs.map((tab) => (_jsx("li", { className: cn('rounded-lg px-3 py-2', active === tab && 'bg-ink text-white'), children: tCopy(lng, `tour.tabs.${tab}`) }, tab))) })] }), _jsxs("div", { className: "p-6 md:p-8", children: [_jsxs("div", { className: "kicker", children: ["BUSINESS \u00B7 ", tCopy(lng, `tour.tabs.${active}`).toUpperCase()] }), _jsx("h3", { className: "mt-2 text-[28px] font-semibold tracking-tight", children: tCopy(lng, `tour.${active}.title`) }), _jsx("p", { className: "mt-2 text-sm text-ink-soft", children: tCopy(lng, `tour.${active}.body`) }), _jsxs("div", { className: "mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2", children: [_jsx(KpiCard, { label: tCopy(lng, 'tour.kpi.debt'), value: '48 720 000', unit: "UZS", hint: tCopy(lng, 'tour.kpi.debtHint') }), _jsx(KpiCard, { label: tCopy(lng, 'tour.kpi.overdue'), value: '3 280 000', unit: "UZS", tone: "danger", delta: { value: '-4.1%', positive: false } })] })] })] }) })] }) }));
}
// ── Stats ──────────────────────────────────────────────────────────────────
function Stats({ lng }) {
    const items = [
        { val: '42', key: 'businesses' },
        { val: '2 416', key: 'customers' },
        { val: '3.2B', key: 'turnover' },
        { val: '99.7%', key: 'uptime' },
    ];
    return (_jsx("section", { id: "audience", className: "border-b border-line py-20", children: _jsx(Container, { children: _jsx("div", { className: "grid grid-cols-2 gap-8 lg:grid-cols-4", children: items.map(({ val, key }) => (_jsxs("div", { children: [_jsx("div", { className: "text-[40px] sm:text-[56px] font-semibold tracking-tight leading-none", children: val }), _jsx("div", { className: "mt-2 text-sm text-ink-soft", children: tCopy(lng, `stats.${key}`) })] }, key))) }) }) }));
}
// ── Pricing ────────────────────────────────────────────────────────────────
function Pricing({ lng }) {
    const tiers = [
        { code: 'lite', price: '240 000', highlight: false },
        { code: 'pro', price: '480 000', highlight: true },
        { code: 'scale', price: tCopy(lng, 'pricing.scale.priceCustom'), highlight: false },
    ];
    return (_jsx("section", { id: "pricing", className: "border-b border-line bg-surface py-20", children: _jsxs(Container, { children: [_jsx("div", { className: "kicker text-accent", children: tCopy(lng, 'pricing.kicker') }), _jsx("h2", { className: "mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight", children: tCopy(lng, 'pricing.title') }), _jsx("p", { className: "mt-4 max-w-2xl text-ink-soft", children: tCopy(lng, 'pricing.sub') }), _jsx("div", { className: "mt-12 grid grid-cols-1 gap-6 md:grid-cols-3", children: tiers.map(({ code, price, highlight }) => (_jsxs("article", { className: cn('flex flex-col rounded-card border p-7 shadow-card', highlight
                            ? 'border-ink bg-ink text-white'
                            : 'border-line bg-surface text-ink'), children: [_jsx("div", { className: cn('text-[11px] font-medium uppercase tracking-kicker', highlight ? 'text-white/70' : 'text-accent'), children: tCopy(lng, `pricing.${code}.kicker`) }), _jsxs("div", { className: "mt-4 flex items-baseline gap-2", children: [_jsx("span", { className: "text-[40px] font-semibold tracking-tight", children: price }), _jsx("span", { className: cn('text-sm', highlight ? 'text-white/70' : 'text-muted'), children: tCopy(lng, code === 'scale' ? 'pricing.contactLabel' : 'pricing.perMonth') })] }), _jsx("p", { className: cn('mt-3 text-sm', highlight ? 'text-white/85' : 'text-ink-soft'), children: tCopy(lng, `pricing.${code}.tagline`) }), _jsx("ul", { className: cn('mt-6 space-y-3 text-sm', highlight ? 'text-white' : 'text-ink-soft'), children: [1, 2, 3, 4].map((i) => (_jsxs("li", { className: "flex items-start gap-2.5", children: [_jsx(Check, { size: 14, className: cn('mt-0.5 shrink-0', highlight ? 'text-accent' : 'text-success') }), _jsx("span", { children: tCopy(lng, `pricing.${code}.feat${i}`) })] }, i))) }), _jsx("div", { className: "mt-auto pt-7", children: _jsx(Link, { to: `/${lng}/demo?plan=${code}`, className: "block", children: _jsx(Button, { variant: highlight ? 'primary' : 'dark', block: true, size: "md", children: tCopy(lng, code === 'scale' ? 'pricing.contactCta' : 'pricing.demoCta') }) }) })] }, code))) })] }) }));
}
// ── Testimonials ───────────────────────────────────────────────────────────
function Testimonials({ lng }) {
    const items = [
        { name: 'Sardor M.', org: 'Bismillah Electronics', initial: 'S' },
        { name: 'Aziza N.', org: 'Olma Store', initial: 'A' },
    ];
    return (_jsx("section", { className: "border-b border-line py-20", children: _jsxs(Container, { children: [_jsx("div", { className: "kicker text-accent", children: tCopy(lng, 'voices.kicker') }), _jsx("h2", { className: "mt-2 max-w-2xl text-[36px] sm:text-[44px] font-semibold tracking-tight", children: tCopy(lng, 'voices.title') }), _jsx("div", { className: "mt-12 grid grid-cols-1 gap-6 md:grid-cols-2", children: items.map((it, i) => (_jsxs("figure", { className: "card flex flex-col gap-6 p-7", children: [_jsxs("blockquote", { className: "text-lg text-ink leading-snug", children: [_jsx("span", { className: "mr-1 text-3xl text-accent leading-none", children: "\"" }), tCopy(lng, `voices.q${i + 1}`)] }), _jsxs("figcaption", { className: "flex items-center gap-3", children: [_jsx("span", { className: "grid h-10 w-10 place-items-center rounded-xl bg-ink text-sm font-semibold text-white", children: it.initial }), _jsxs("span", { children: [_jsx("div", { className: "text-sm font-semibold", children: it.name }), _jsx("div", { className: "text-[12px] text-muted", children: it.org })] })] })] }, it.name))) })] }) }));
}
// ── FAQ ────────────────────────────────────────────────────────────────────
function Faq({ lng }) {
    const qs = [1, 2, 3, 4, 5, 6];
    const [open, setOpen] = useState(0);
    return (_jsx("section", { id: "faq", className: "border-b border-line bg-surface py-20", children: _jsxs(Container, { className: "max-w-3xl", children: [_jsx("div", { className: "kicker text-accent", children: tCopy(lng, 'faq.kicker') }), _jsx("h2", { className: "mt-2 text-[36px] sm:text-[44px] font-semibold tracking-tight", children: tCopy(lng, 'faq.title') }), _jsx("p", { className: "mt-3 text-ink-soft", children: tCopy(lng, 'faq.sub') }), _jsx("ul", { className: "mt-10 divide-y divide-line border-y border-line", children: qs.map((i) => {
                        const isOpen = open === i;
                        return (_jsxs("li", { children: [_jsxs("button", { onClick: () => setOpen(isOpen ? null : i), className: "flex w-full items-center justify-between gap-6 py-5 text-left text-base font-medium", children: [_jsx("span", { children: tCopy(lng, `faq.q${i}.q`) }), _jsx(ChevronDown, { size: 18, className: cn('shrink-0 transition', isOpen && 'rotate-180') })] }), isOpen && (_jsx("p", { className: "pb-6 pr-8 text-sm text-ink-soft leading-relaxed", children: tCopy(lng, `faq.q${i}.a`) }))] }, i));
                    }) })] }) }));
}
// ── Final CTA ──────────────────────────────────────────────────────────────
function FinalCta({ lng }) {
    return (_jsx("section", { id: "contact", className: "bg-ink py-20 text-white", children: _jsxs(Container, { className: "text-center", children: [_jsx("h2", { className: "mx-auto max-w-3xl text-[36px] sm:text-[52px] font-semibold tracking-tight", children: tCopy(lng, 'finalCta.title') }), _jsx("p", { className: "mx-auto mt-4 max-w-xl text-white/70", children: tCopy(lng, 'finalCta.sub') }), _jsxs("div", { className: "mt-8 flex flex-wrap items-center justify-center gap-3", children: [_jsx(Link, { to: `/${lng}/demo`, children: _jsxs(Button, { variant: "primary", size: "lg", children: [tCopy(lng, 'cta.startDemo'), " ", _jsx(ArrowRight, { size: 18 })] }) }), _jsx(Link, { to: "/auth/login", children: _jsxs(Button, { variant: "outline", size: "lg", className: "border-white/20 bg-transparent text-white hover:bg-white/5", children: [_jsx(Smartphone, { size: 16 }), " ", tCopy(lng, 'cta.signIn')] }) })] })] }) }));
}
// ── Footer ─────────────────────────────────────────────────────────────────
function SiteFooter({ lng }) {
    return (_jsx("footer", { className: "bg-cream pt-16 pb-10", children: _jsxs(Container, { children: [_jsxs("div", { className: "grid grid-cols-2 gap-10 md:grid-cols-4", children: [_jsxs("div", { className: "col-span-2", children: [_jsx(Logo, {}), _jsx("p", { className: "mt-4 max-w-xs text-sm text-ink-soft", children: tCopy(lng, 'footer.tagline') }), _jsxs("a", { className: "mt-3 inline-block text-sm text-accent", href: `https://t.me/${BOT_USERNAME}`, target: "_blank", rel: "noreferrer", children: ["@", BOT_USERNAME] })] }), ['product', 'company'].map((col) => (_jsxs("div", { children: [_jsx("div", { className: "kicker mb-3", children: tCopy(lng, `footer.${col}.title`) }), _jsx("ul", { className: "space-y-2 text-sm text-ink-soft", children: [1, 2, 3, 4].map((i) => (_jsx("li", { children: _jsx("a", { className: "hover:text-ink", href: "#", children: tCopy(lng, `footer.${col}.item${i}`) }) }, i))) })] }, col)))] }), _jsxs("div", { className: "mt-12 flex flex-col justify-between gap-3 border-t border-line pt-6 text-[12px] text-muted sm:flex-row", children: [_jsxs("span", { children: ["\u00A9 Muddato ", new Date().getFullYear(), " \u00B7 ", tCopy(lng, 'footer.legal')] }), _jsx("span", { children: "Toshkent, O'zbekiston" })] })] }) }));
}
// ── Local copy table ───────────────────────────────────────────────────────
// Kept inline so the landing ships independently of the rest of i18n. Real
// translations stay in src/i18n/locales/* for the app shell.
const COPY = {
    uz: {
        'nav.product': 'Mahsulot',
        'nav.pricing': 'Tariflar',
        'nav.audience': 'Kim foydalanadi',
        'nav.faq': 'FAQ',
        'nav.contact': "Bog'lanish",
        'cta.startDemo': 'Demo botni ishga tushiring',
        'cta.signIn': 'Kirish',
        'cta.watchVideo': "Video ko'rish (1:42)",
        'hero.tag': 'v0.4 chiqdi · Demo bot 14 kun bepul',
        'hero.title.l1': "Bo'lib to'lashni",
        'hero.title.accent': "Telegram'da",
        'hero.title.l2': 'boshqaring.',
        'hero.sub': "Mijoz, mahsulot, to'lov, eslatma — bitta botda. O'z brendingiz, o'z shartlaringiz. 3 daqiqada o'rnatasiz, 14 kun bepul sinab ko'rasiz.",
        'hero.socialProof': "42 ta biznes · 2 416 ta mijoz · 3.2B UZS aylanma / oy",
        'trust.kicker': "O'ZBEKISTONDAGI 42+ BIZNES ISHONADI",
        'how.kicker': 'QANDAY ISHLAYDI',
        'how.title': '3 daqiqada ishga tushadi',
        'how.step1.title': 'Demo botingizni yarating',
        'how.step1.body': "BotFather'dan token oling, @MuddatoBot'ga yuboring. O'z brendingiz bilan bo'lib to'lash boti tayyor — 14 kun bepul.",
        'how.step2.title': "Mahsulot va mijozlarni qo'shing",
        'how.step2.body': "Apple, Samsung, Xiaomi — platforma katalogidan tanlang. Mijozni Telegram orqali taklif qiling. Shartni siz belgilaysiz.",
        'how.step3.title': "Sotuvni boshlang",
        'how.step3.body': "Birinchi savdo — bir necha tugmada. Telegram'da chek, panel'da hisobot. Eslatmalar avtomatik ishlaydi.",
        'features.kicker': 'IMKONIYATLAR',
        'features.title': "Bir CRM, butun bo'lib to'lash biznesi.",
        'features.sub': "1C, Excel, qog'oz daftarlar — hammasi bitta panelda. Mijoz Telegram'dan chiqmaydi, siz panel'dan chiqmaysiz.",
        'features.calc.title': "Bo'lib to'lash kalkulyatori",
        'features.calc.body': "Boshlang'ich, oylik, ustama — bir necha variant chiqaring va mijozga yuboring.",
        'features.payment.title': "Telegram'da to'lov",
        'features.payment.body': 'Chek yuborsin, siz tasdiqlaysiz. UzCard, Humo, Click, Payme yoki naqd.',
        'features.reminder.title': 'Avto-eslatma',
        'features.reminder.body': "Telegram'da yumshoq turtki: 3 kun oldin, 1 kun oldin, kun bo'yi. Sizning matningiz.",
        'features.roles.title': 'Xodim rollari',
        'features.roles.body': "Sotuvchi faqat sotadi, ega esa hammasini ko'radi. Audit jurnali — har bir o'zgarish.",
        'features.reports.title': 'Hisobot va eksport',
        'features.reports.body': "Tushum, qarzdorlik, mijoz LTV. PDF/CSV eksporti — 1C bilan do'st.",
        'features.bot.title': 'Brendlangan bot',
        'features.bot.body': "Bot avatari, nomi, javoblari — sizning brendingiz. Mijoz Muddato'ni ko'rmaydi.",
        'tour.kicker': 'MAHSULOT',
        'tour.title': 'Hamma narsa bitta panelda',
        'tour.tabs.overview': 'Bosh sahifa',
        'tour.tabs.customers': 'Mijozlar',
        'tour.tabs.installments': "Bo'lib to'lash",
        'tour.tabs.payments': "To'lovlar",
        'tour.tabs.broadcasts': 'Xabarnomalar',
        'tour.overview.title': "Bugun nima sodir bo'lyapti — bir qarashda",
        'tour.overview.body': "Bugungi reja, tushum va kutilayotgan to'lovlar. Tasdiqlash kerak bo'lganlar — yuqorida.",
        'tour.customers.title': "Mijozlar — passport, telefon, tarix",
        'tour.customers.body': "Har bir mijoz uchun to'liq tarix: passport, to'lovlar, eslatmalar, izohlar.",
        'tour.installments.title': "Bo'lib to'lash jadvallari, 1 daqiqada",
        'tour.installments.body': "Mahsulot, mijoz, oy soni, ustama — va jadval tayyor. PDF chek darhol.",
        'tour.payments.title': "Tasdiqlash navbati — tezkor",
        'tour.payments.body': "Chek yuborildi → siz tasdiqlaysiz. To'lov metodi (Click/Payme/naqd) avto belgilanadi.",
        'tour.broadcasts.title': "Mijozlarga maqsadli xabar yuboring",
        'tour.broadcasts.body': "Aksiya, eslatma, yangi mahsulot — istalgan segmentga. Statistika real vaqtda.",
        'tour.kpi.debt': 'Qarzdorlik (jami)',
        'tour.kpi.debtHint': '184 mijozda',
        'tour.kpi.overdue': "Muddati o'tgan",
        'stats.businesses': "Biznes Muddato'da",
        'stats.customers': 'Faol oxirgi mijozlar',
        'stats.turnover': 'UZS aylanma / oy',
        'stats.uptime': 'Up-time, oxirgi 90 kun',
        'pricing.kicker': 'TARIFLAR',
        'pricing.title': 'Oddiy va halol narx',
        'pricing.sub': "Demo 14 kun bepul. Yashirin to'lovlar yo'q. Istalgan vaqtda bekor qilasiz.",
        'pricing.perMonth': 'UZS / oy',
        'pricing.contactLabel': "Bog'laning",
        'pricing.demoCta': 'Demo boshlash',
        'pricing.contactCta': "Bog'lanish",
        'pricing.lite.kicker': 'LITE',
        'pricing.lite.tagline': "Kichik do'konlar uchun — 50 tagacha faol bo'lib to'lash",
        'pricing.lite.feat1': "1 ta filial · 2 ta xodim",
        'pricing.lite.feat2': "Telegram bot + WebApp",
        'pricing.lite.feat3': "Avto eslatma · 3 ta yo'l",
        'pricing.lite.feat4': "Click + Payme + naqd",
        'pricing.pro.kicker': 'PRO',
        'pricing.pro.tagline': "Tezroq o'sayotgan biznes uchun — 500 tagacha faol",
        'pricing.pro.feat1': "5 ta filial · 20 ta xodim",
        'pricing.pro.feat2': "Brendlangan bot va WebApp",
        'pricing.pro.feat3': "Hisobotlar, eksport, audit jurnali",
        'pricing.pro.feat4': "Ad campaigns + Referrals",
        'pricing.scale.priceCustom': 'Custom',
        'pricing.scale.kicker': 'SCALE',
        'pricing.scale.tagline': "Tarmoq do'konlar va banklar uchun",
        'pricing.scale.feat1': 'Cheksiz filial · cheksiz xodim',
        'pricing.scale.feat2': 'SSO, audit, SOC 2',
        'pricing.scale.feat3': 'Dedicated SLA + onboarding',
        'pricing.scale.feat4': "API, webhooks, white-label",
        'voices.kicker': 'MIJOZLAR FIKRI',
        'voices.title': "Bo'lib to'lashni soddalashtirdik",
        'voices.q1': "Birinchi oydan keyin qog'oz daftardan voz kechdik. Eslatma avtomatik ketadi, mijoz ham, men ham eslab yurmaymiz.",
        'voices.q2': "Bizda 3 ta filial, har birida boshqa admin. Muddato'da hammasi bitta panelda. Hisobotni 1C'dan ko'ra tezroq olamiz.",
        'faq.kicker': 'SAVOL-JAVOB',
        'faq.title': 'Hali ham savollar bormi?',
        'faq.sub': "Tushunmagan joyingiz bo'lsa @MuddatoSupport'ga yozing.",
        'faq.q1.q': 'Demo qancha vaqt davom etadi?',
        'faq.q1.a': '14 kun, hech qanday cheklovsiz. Karta talab qilinmaydi.',
        'faq.q2.q': 'Boshqa banklar bilan ishlaydimi?',
        'faq.q2.a': "Ha. UzCard, Humo, Click, Payme va naqd to'lov — hammasi qo'llab-quvvatlanadi.",
        'faq.q3.q': "Mijozning ma'lumotlari kimning qo'lida?",
        'faq.q3.a': "Sizning. Biz ma'lumotni faqat saqlaymiz. Eksport — istalgan vaqtda CSV/PDF.",
        'faq.q4.q': 'Botni o\'z brendim ostida ishlatishim mumkinmi?',
        'faq.q4.a': "Ha. Pro va Scale tariflarida bot avatari, nomi va matnlari to'liq sizniki.",
        'faq.q5.q': "Internet yo'q paytda ham ishlaydimi?",
        'faq.q5.a': "Telegram qaytsa darhol sinxronlanadi. Panel — onlayn, lekin chek yuborish offline navbatga tushadi.",
        'faq.q6.q': "Narx oshib ketsa nima bo'ladi?",
        'faq.q6.a': "Oldindan 30 kun ogohlantiramiz. Eski narx siz uchun joriy davr oxirigacha amal qiladi.",
        'finalCta.title': "Bugundan boshlab aqlli sotuv qiling.",
        'finalCta.sub': "14 kun bepul demo · karta talab qilinmaydi · 3 daqiqada o'rnatasiz",
        'footer.tagline': "Telegram orqali ishlaydigan bo'lib to'lash CRM platformasi. Toshkent, 2026.",
        'footer.product.title': 'MAHSULOT',
        'footer.product.item1': 'Imkoniyatlar',
        'footer.product.item2': 'Tariflar',
        'footer.product.item3': 'Yangiliklar',
        'footer.product.item4': "Yo'l xaritasi",
        'footer.company.title': 'KOMPANIYA',
        'footer.company.item1': 'Biz haqimizda',
        'footer.company.item2': "Bog'lanish",
        'footer.company.item3': 'Maxfiylik',
        'footer.company.item4': 'Foydalanish shartlari',
        'footer.legal': 'Barcha huquqlar himoyalangan',
    },
    ru: {
        'nav.product': 'Продукт',
        'nav.pricing': 'Тарифы',
        'nav.audience': 'Кому подходит',
        'nav.faq': 'FAQ',
        'nav.contact': 'Контакты',
        'cta.startDemo': 'Запустить демо-бота',
        'cta.signIn': 'Войти',
        'cta.watchVideo': 'Видео (1:42)',
        'hero.tag': 'v0.4 · демо-бот бесплатно 14 дней',
        'hero.title.l1': 'Управляйте',
        'hero.title.accent': 'рассрочкой',
        'hero.title.l2': 'через Telegram.',
        'hero.sub': "Клиент, товар, оплата, напоминание — в одном боте. Под вашим брендом и на ваших условиях. Настройка за 3 минуты, 14 дней бесплатно.",
        'hero.socialProof': "42 бизнеса · 2 416 клиентов · 3.2B UZS оборот / мес",
        'trust.kicker': "42+ БИЗНЕСА УЗБЕКИСТАНА ДОВЕРЯЮТ",
        'how.kicker': 'КАК ЭТО РАБОТАЕТ',
        'how.title': 'Запуск за 3 минуты',
        'how.step1.title': 'Создайте демо-бот',
        'how.step1.body': "Получите токен у BotFather, отправьте в @MuddatoBot. Готовый CRM-бот под вашим брендом — 14 дней бесплатно.",
        'how.step2.title': 'Добавьте товары и клиентов',
        'how.step2.body': "Apple, Samsung, Xiaomi — из каталога платформы. Пригласите клиента через Telegram. Условия задаёте вы.",
        'how.step3.title': 'Начните продавать',
        'how.step3.body': "Первая продажа — в пару кликов. Чек в Telegram, отчёт в панели. Напоминания работают автоматически.",
        'features.kicker': 'ВОЗМОЖНОСТИ',
        'features.title': 'Одна CRM для всего бизнеса рассрочки.',
        'features.sub': "1C, Excel, тетради — всё в одной панели. Клиент не выходит из Telegram, вы — из панели.",
        'features.calc.title': 'Калькулятор рассрочки',
        'features.calc.body': 'Первый взнос, ежемесячный, наценка — несколько вариантов одной кнопкой.',
        'features.payment.title': 'Оплата в Telegram',
        'features.payment.body': 'Клиент отправляет чек, вы подтверждаете. UzCard, Humo, Click, Payme или наличные.',
        'features.reminder.title': 'Авто-напоминания',
        'features.reminder.body': "Мягкие пуши в Telegram: за 3 дня, за 1 день, в день оплаты. Ваш текст.",
        'features.roles.title': 'Роли сотрудников',
        'features.roles.body': "Продавец только продаёт, владелец видит всё. Аудит-журнал каждого изменения.",
        'features.reports.title': 'Отчёты и экспорт',
        'features.reports.body': "Оборот, задолженности, LTV. Экспорт в PDF/CSV — дружит с 1С.",
        'features.bot.title': 'Бот под вашим брендом',
        'features.bot.body': "Аватар, имя, тексты — всё ваше. Клиент не видит Muddato.",
        'tour.kicker': 'ПРОДУКТ',
        'tour.title': 'Всё в одной панели',
        'tour.tabs.overview': 'Главная',
        'tour.tabs.customers': 'Клиенты',
        'tour.tabs.installments': 'Рассрочки',
        'tour.tabs.payments': 'Платежи',
        'tour.tabs.broadcasts': 'Рассылки',
        'tour.overview.title': 'Что происходит сегодня — в одном взгляде',
        'tour.overview.body': 'План на день, выручка, ожидаемые платежи. Подтверждения — наверху.',
        'tour.customers.title': 'Клиенты — паспорт, телефон, история',
        'tour.customers.body': 'Полная карточка: документы, платежи, напоминания, заметки.',
        'tour.installments.title': 'Графики рассрочки за минуту',
        'tour.installments.body': 'Товар, клиент, срок, наценка — и график готов. PDF-чек сразу.',
        'tour.payments.title': 'Очередь подтверждений — быстро',
        'tour.payments.body': 'Чек отправлен → вы подтверждаете. Метод (Click/Payme/наличные) определяется автоматически.',
        'tour.broadcasts.title': 'Целевые рассылки клиентам',
        'tour.broadcasts.body': 'Акции, напоминания, новинки — нужному сегменту. Статистика в реальном времени.',
        'tour.kpi.debt': 'Задолженность (всего)',
        'tour.kpi.debtHint': 'у 184 клиентов',
        'tour.kpi.overdue': 'Просрочено',
        'stats.businesses': 'Бизнесов в Muddato',
        'stats.customers': 'Активных клиентов',
        'stats.turnover': 'UZS оборот / мес',
        'stats.uptime': 'Аптайм за 90 дней',
        'pricing.kicker': 'ТАРИФЫ',
        'pricing.title': 'Простая и честная цена',
        'pricing.sub': 'Демо 14 дней бесплатно. Без скрытых платежей. Отмена в любой момент.',
        'pricing.perMonth': 'UZS / мес',
        'pricing.contactLabel': 'Свяжитесь с нами',
        'pricing.demoCta': 'Запустить демо',
        'pricing.contactCta': 'Связаться',
        'pricing.lite.kicker': 'LITE',
        'pricing.lite.tagline': 'Для небольших магазинов — до 50 активных рассрочек',
        'pricing.lite.feat1': '1 филиал · 2 сотрудника',
        'pricing.lite.feat2': 'Telegram-бот + WebApp',
        'pricing.lite.feat3': 'Автоматические напоминания',
        'pricing.lite.feat4': 'Click + Payme + наличные',
        'pricing.pro.kicker': 'PRO',
        'pricing.pro.tagline': 'Для растущего бизнеса — до 500 активных рассрочек',
        'pricing.pro.feat1': '5 филиалов · 20 сотрудников',
        'pricing.pro.feat2': 'Бот и WebApp под вашим брендом',
        'pricing.pro.feat3': 'Отчёты, экспорт, аудит',
        'pricing.pro.feat4': 'Рекламные кампании + Рефералы',
        'pricing.scale.priceCustom': 'Custom',
        'pricing.scale.kicker': 'SCALE',
        'pricing.scale.tagline': 'Сетевые магазины и банки',
        'pricing.scale.feat1': 'Без лимитов на филиалы и сотрудников',
        'pricing.scale.feat2': 'SSO, аудит, SOC 2',
        'pricing.scale.feat3': 'Выделенный SLA и онбординг',
        'pricing.scale.feat4': 'API, вебхуки, white-label',
        'voices.kicker': 'ОТЗЫВЫ',
        'voices.title': 'Мы упростили рассрочку',
        'voices.q1': "С первого месяца отказались от бумажных тетрадей. Напоминания идут сами — клиент и я больше ничего не помним.",
        'voices.q2': "У нас 3 филиала, в каждом свой админ. В Muddato всё в одной панели. Отчёт собираем быстрее, чем в 1С.",
        'faq.kicker': 'ВОПРОСЫ И ОТВЕТЫ',
        'faq.title': 'Остались вопросы?',
        'faq.sub': 'Если что-то непонятно — напишите @MuddatoSupport.',
        'faq.q1.q': 'Сколько длится демо?',
        'faq.q1.a': '14 дней без ограничений. Карта не нужна.',
        'faq.q2.q': 'С какими банками работает?',
        'faq.q2.a': 'UzCard, Humo, Click, Payme и наличные — всё поддерживается.',
        'faq.q3.q': 'Чьи данные клиентов?',
        'faq.q3.a': 'Ваши. Мы только храним. Экспорт в CSV/PDF в любой момент.',
        'faq.q4.q': 'Можно ли использовать бот под своим брендом?',
        'faq.q4.a': 'Да, в Pro и Scale — аватар, имя и тексты полностью ваши.',
        'faq.q5.q': 'Работает ли без интернета?',
        'faq.q5.a': 'Когда Telegram вернётся — синхронизация автоматическая. Панель онлайн, чеки уйдут в очередь.',
        'faq.q6.q': 'Что если цена поднимется?',
        'faq.q6.a': 'Предупредим за 30 дней. Старая цена действует до конца вашего текущего периода.',
        'finalCta.title': 'Начните продавать умнее с сегодняшнего дня.',
        'finalCta.sub': '14 дней бесплатно · без карты · настройка за 3 минуты',
        'footer.tagline': 'CRM-платформа рассрочки через Telegram. Ташкент, 2026.',
        'footer.product.title': 'ПРОДУКТ',
        'footer.product.item1': 'Возможности',
        'footer.product.item2': 'Тарифы',
        'footer.product.item3': 'Новости',
        'footer.product.item4': 'Roadmap',
        'footer.company.title': 'КОМПАНИЯ',
        'footer.company.item1': 'О нас',
        'footer.company.item2': 'Контакты',
        'footer.company.item3': 'Конфиденциальность',
        'footer.company.item4': 'Условия использования',
        'footer.legal': 'Все права защищены',
    },
};
function tCopy(lng, key) {
    return COPY[lng]?.[key] ?? COPY.uz[key] ?? key;
}
