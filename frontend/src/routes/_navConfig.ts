/** Sidebar + bottom-nav definitions per persona. */
import {
  Activity, BarChart3, BookText, Boxes, Building2, CircleUser, ClipboardList,
  CreditCard, Gift, Home, LayoutGrid, Megaphone, Receipt, Send, Settings, ShieldCheck,
  Upload, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import type { SidebarItem } from '@/components/layout/Sidebar';
import type { BottomNavItem } from '@/components/layout/MobileBottomNav';

type Item = { key: string; label: string; icon: LucideIcon; slug: string; locked?: boolean; section?: string; shortLabel?: string;
  /** (#424) Sibling slug that should also highlight this tab (resolved-redirect target). */
  activeAliasSlug?: string };

// Grouped into sections (rendered as headers in the sidebar). Order is kept
// contiguous per section; the mobile bottom-nav picks items by key, so this
// ordering is free to change without breaking the tabs.
const PLATFORM: Item[] = [
  { key: 'overview',  label: 'nav.overview',  icon: LayoutGrid,    slug: 'overview',  section: 'nav.secOperate' },
  { key: 'tenants',   label: 'nav.tenants',   icon: Building2,     slug: 'tenants',   section: 'nav.secOperate' },
  { key: 'users',     label: 'nav.users',     icon: Users,         slug: 'users',     section: 'nav.secOperate' },
  { key: 'payments',  label: 'nav.payments',  icon: Wallet,        slug: 'payments',  section: 'nav.secOperate' },
  { key: 'broadcasts', label: 'nav.broadcasts', icon: Send,        slug: 'broadcasts', section: 'nav.secGrow'   },
  { key: 'ads',       label: 'nav.ads',       icon: Megaphone,     slug: 'ads',       section: 'nav.secGrow'    },
  { key: 'referrals', label: 'nav.referrals', icon: Gift,          slug: 'referrals', section: 'nav.secGrow'    },
  { key: 'catalog',   label: 'nav.catalog',   icon: Boxes,         slug: 'catalog',   section: 'nav.secManage'  },
  { key: 'plans',     label: 'nav.plans',     icon: CreditCard,    slug: 'plans',     section: 'nav.secManage'  },
  { key: 'admins',    label: 'nav.admins',    icon: ShieldCheck,   slug: 'admins',    section: 'nav.secManage'  },
  { key: 'audit',     label: 'nav.audit',     icon: ClipboardList, slug: 'audit',     section: 'nav.secManage'  },
  { key: 'settings',  label: 'nav.settings',  icon: Settings,      slug: 'settings',  section: 'nav.secManage'  },
  { key: 'profile',   label: 'nav.profile',   icon: CircleUser,    slug: 'profile',   section: 'nav.secManage'  },
];

// Payments & Broadcasts are not built yet (route to a "coming soon" placeholder),
// so they're intentionally omitted from the nav — no dead clicks. Re-add when shipped.
// Products page intentionally removed (products are created via the catalog
// picker during a sale). Grouped: Operatsiya / O'sish / Boshqaruv.
const TENANT: Item[] = [
  { key: 'overview',     label: 'nav.overview',         icon: LayoutGrid, slug: 'overview',     section: 'nav.secOperate' },
  { key: 'customers',    label: 'nav.customers',        icon: Users,      slug: 'customers',    section: 'nav.secOperate' },
  { key: 'installments', label: 'nav.installments',     icon: CreditCard, slug: 'installments', section: 'nav.secOperate', shortLabel: 'nav.installmentsShort' },
  { key: 'payments',     label: 'nav.payments',         icon: Wallet,     slug: 'payments',     section: 'nav.secOperate' },
  { key: 'broadcasts',   label: 'nav.broadcasts',       icon: Megaphone,  slug: 'broadcasts',   section: 'nav.secGrow'    },
  { key: 'reports',      label: 'nav.reports',          icon: BarChart3,  slug: 'reports',      section: 'nav.secGrow'    },
  { key: 'staff',        label: 'nav.staff',            icon: Users,      slug: 'staff',        section: 'nav.secManage'  },
  { key: 'billing',      label: 'nav.billing',          icon: Receipt,    slug: 'billing',      section: 'nav.secManage'  },
  { key: 'import',       label: 'nav.import',           icon: Upload,     slug: 'import',       section: 'nav.secManage'  },
  { key: 'settings',     label: 'nav.businessSettings', icon: Settings,   slug: 'settings',     section: 'nav.secManage'  },
  { key: 'profile',      label: 'nav.profile',          icon: CircleUser, slug: 'profile',      section: 'nav.secManage'  },
];

const STAFF_OPEN: Item[] = [
  { key: 'today',        label: 'nav.overview',     icon: Home,        slug: 'today'        },
  { key: 'customers',    label: 'nav.customers',    icon: Users,       slug: 'customers'    },
  { key: 'installments', label: 'nav.installments', icon: CreditCard,  slug: 'installments' },
  { key: 'payments',     label: 'nav.payments',     icon: Wallet,      slug: 'payments'     },
];
const STAFF_LOCKED: Item[] = [
  { key: 'broadcasts', label: 'nav.broadcasts',       icon: Megaphone,   slug: 'broadcasts', locked: true },
  { key: 'settings',   label: 'nav.businessSettings', icon: Settings,    slug: 'settings',   locked: true },
];

// Products/Plans browsing isn't part of the customer model (the shop creates
// sales) — so the customer app is just their installments + profile.
const CLIENT: Item[] = [
  // (#424) /me/home (Welcome) redirects returning customers to /me/my — alias
  // it so the Home tab stays highlighted on the screen they actually land on.
  { key: 'home',     label: 'nav.overview', icon: Home,       slug: 'home', activeAliasSlug: 'my' },
  { key: 'profile',  label: 'nav.profile',  icon: CircleUser, slug: 'profile' },
];

function buildSidebar(locale: string, persona: string, items: Item[], t: (k: string) => string): SidebarItem[] {
  return items.map((it) => ({
    key: it.key,
    label: t(it.label),
    icon: it.icon,
    to: `/${locale}/${persona}/${it.slug}`,
    locked: it.locked,
    section: it.section ? t(it.section) : undefined,
  }));
}

function buildBottom(locale: string, persona: string, items: Item[], t: (k: string) => string): BottomNavItem[] {
  return items
    .filter((it) => !it.locked)
    .slice(0, 4)
    .map((it) => ({
      key: it.key,
      label: t(it.shortLabel ?? it.label),   // (#33) short bottom-nav label to avoid overflow
      icon: it.icon,
      to: `/${locale}/${persona}/${it.slug}`,
      activeAlias: it.activeAliasSlug ? `/${locale}/${persona}/${it.activeAliasSlug}` : undefined,
    }));
}

export function sidebarFor(persona: 'platform' | 'tenant' | 'staff' | 'client', locale: string, t: (k: string) => string): SidebarItem[] {
  if (persona === 'platform') return buildSidebar(locale, 'platform', PLATFORM, t);
  if (persona === 'tenant')   return buildSidebar(locale, 'tenant',   TENANT,   t);
  if (persona === 'staff')    return buildSidebar(locale, 'staff',    [...STAFF_OPEN, ...STAFF_LOCKED], t);
  return buildSidebar(locale, 'me', CLIENT, t);
}

/** Pick items by key (in the given order), tolerant of missing keys — lets the
 *  nav arrays be reordered for sectioning without shifting the bottom-nav tabs. */
const pickByKey = (items: Item[], keys: string[]): Item[] =>
  keys.map((k) => items.find((i) => i.key === k)).filter((i): i is Item => !!i);

export function bottomNavFor(persona: 'platform' | 'tenant' | 'staff' | 'client', locale: string, t: (k: string) => string): BottomNavItem[] {
  if (persona === 'platform') {
    // Daily quick tabs: overview, tenants, catalog, payments.
    return buildBottom(locale, 'platform', pickByKey(PLATFORM, ['overview', 'tenants', 'catalog', 'payments']), t);
  }
  if (persona === 'tenant') {
    // Daily operational pages: overview, customers, installments, payments.
    return buildBottom(locale, 'tenant', pickByKey(TENANT, ['overview', 'customers', 'installments', 'payments']), t);
  }
  if (persona === 'staff') return buildBottom(locale, 'staff', STAFF_OPEN, t);
  return buildBottom(locale, 'me', CLIENT, t);
}

// Activity icon kept for the ad campaigns icon if someone wants a swap later.
export const _unused: LucideIcon[] = [Activity, BookText];
