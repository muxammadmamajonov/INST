/** Sidebar + bottom-nav definitions per persona. */
import { Activity, BarChart3, BookText, Boxes, Building2, CircleUser, ClipboardList, CreditCard, Gift, Home, LayoutGrid, Megaphone, Settings, ShieldCheck, ShoppingBag, Tag, Users, Wallet, } from 'lucide-react';
const PLATFORM = [
    { key: 'overview', label: 'nav.overview', icon: LayoutGrid, slug: 'overview' },
    { key: 'tenants', label: 'nav.tenants', icon: Building2, slug: 'tenants' },
    { key: 'payments', label: 'nav.payments', icon: Wallet, slug: 'payments' },
    { key: 'catalog', label: 'nav.catalog', icon: Boxes, slug: 'catalog' },
    { key: 'plans', label: 'nav.plans', icon: CreditCard, slug: 'plans' },
    { key: 'ads', label: 'nav.ads', icon: Megaphone, slug: 'ads' },
    { key: 'promos', label: 'nav.promos', icon: Tag, slug: 'promos' },
    { key: 'referrals', label: 'nav.referrals', icon: Gift, slug: 'referrals' },
    { key: 'admins', label: 'nav.admins', icon: ShieldCheck, slug: 'admins' },
    { key: 'audit', label: 'nav.audit', icon: ClipboardList, slug: 'audit' },
    { key: 'settings', label: 'nav.settings', icon: Settings, slug: 'settings' },
    { key: 'profile', label: 'nav.profile', icon: CircleUser, slug: 'profile' },
];
const TENANT = [
    { key: 'overview', label: 'nav.overview', icon: LayoutGrid, slug: 'overview' },
    { key: 'customers', label: 'nav.customers', icon: Users, slug: 'customers' },
    { key: 'products', label: 'nav.products', icon: ShoppingBag, slug: 'products' },
    { key: 'installments', label: 'nav.installments', icon: CreditCard, slug: 'installments' },
    { key: 'payments', label: 'nav.payments', icon: Wallet, slug: 'payments' },
    { key: 'broadcasts', label: 'nav.broadcasts', icon: Megaphone, slug: 'broadcasts' },
    { key: 'staff', label: 'nav.staff', icon: Users, slug: 'staff' },
    { key: 'settings', label: 'nav.businessSettings', icon: Settings, slug: 'settings' },
    { key: 'profile', label: 'nav.profile', icon: CircleUser, slug: 'profile' },
];
const STAFF_OPEN = [
    { key: 'today', label: 'nav.overview', icon: Home, slug: 'today' },
    { key: 'customers', label: 'nav.customers', icon: Users, slug: 'customers' },
    { key: 'installments', label: 'nav.installments', icon: CreditCard, slug: 'installments' },
    { key: 'payments', label: 'nav.payments', icon: Wallet, slug: 'payments' },
];
const STAFF_LOCKED = [
    { key: 'products', label: 'nav.products', icon: ShoppingBag, slug: 'products', locked: true },
    { key: 'broadcasts', label: 'nav.broadcasts', icon: Megaphone, slug: 'broadcasts', locked: true },
    { key: 'settings', label: 'nav.businessSettings', icon: Settings, slug: 'settings', locked: true },
];
const CLIENT = [
    { key: 'home', label: 'nav.overview', icon: Home, slug: 'home' },
    { key: 'products', label: 'nav.products', icon: ShoppingBag, slug: 'products' },
    { key: 'plans', label: 'nav.installments', icon: CreditCard, slug: 'plans' },
    { key: 'profile', label: 'nav.profile', icon: CircleUser, slug: 'profile' },
];
function buildSidebar(locale, persona, items, t) {
    return items.map((it) => ({
        key: it.key,
        label: t(it.label),
        icon: it.icon,
        to: `/${locale}/${persona}/${it.slug}`,
        locked: it.locked,
    }));
}
function buildBottom(locale, persona, items, t) {
    return items
        .filter((it) => !it.locked)
        .slice(0, 5)
        .map((it) => ({
        key: it.key,
        label: t(it.label),
        icon: it.icon,
        to: `/${locale}/${persona}/${it.slug}`,
    }));
}
export function sidebarFor(persona, locale, t) {
    if (persona === 'platform')
        return buildSidebar(locale, 'platform', PLATFORM, t);
    if (persona === 'tenant')
        return buildSidebar(locale, 'tenant', TENANT, t);
    if (persona === 'staff')
        return buildSidebar(locale, 'staff', [...STAFF_OPEN, ...STAFF_LOCKED], t);
    return buildSidebar(locale, 'me', CLIENT, t);
}
export function bottomNavFor(persona, locale, t) {
    if (persona === 'platform') {
        return buildBottom(locale, 'platform', [PLATFORM[0], PLATFORM[1], PLATFORM[2], PLATFORM[3], PLATFORM[11]], t);
    }
    if (persona === 'tenant') {
        return buildBottom(locale, 'tenant', [TENANT[0], TENANT[1], TENANT[3], TENANT[4], TENANT[8]], t);
    }
    if (persona === 'staff')
        return buildBottom(locale, 'staff', STAFF_OPEN, t);
    return buildBottom(locale, 'me', CLIENT, t);
}
// Activity icon kept for the ad campaigns icon if someone wants a swap later.
export const _unused = [Activity, BarChart3, BookText];
