/** Sidebar + bottom-nav definitions per persona. */
import {
  Activity, BarChart3, BookText, Boxes, Building2, CircleUser, ClipboardList,
  CreditCard, Gift, Home, LayoutGrid, Megaphone, Receipt, Settings, ShieldCheck,
  ShoppingBag, Tag, Upload, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import type { SidebarItem } from '@/components/layout/Sidebar';
import type { BottomNavItem } from '@/components/layout/MobileBottomNav';

type Item = { key: string; label: string; icon: LucideIcon; slug: string; locked?: boolean };

const PLATFORM: Item[] = [
  { key: 'overview',  label: 'nav.overview',  icon: LayoutGrid,    slug: 'overview'  },
  { key: 'tenants',   label: 'nav.tenants',   icon: Building2,     slug: 'tenants'   },
  { key: 'payments',  label: 'nav.payments',  icon: Wallet,        slug: 'payments'  },
  { key: 'catalog',   label: 'nav.catalog',   icon: Boxes,         slug: 'catalog'   },
  { key: 'plans',     label: 'nav.plans',     icon: CreditCard,    slug: 'plans'     },
  { key: 'ads',       label: 'nav.ads',       icon: Megaphone,     slug: 'ads'       },
  { key: 'promos',    label: 'nav.promos',    icon: Tag,           slug: 'promos'    },
  { key: 'referrals', label: 'nav.referrals', icon: Gift,          slug: 'referrals' },
  { key: 'admins',    label: 'nav.admins',    icon: ShieldCheck,   slug: 'admins'    },
  { key: 'audit',     label: 'nav.audit',     icon: ClipboardList, slug: 'audit'     },
  { key: 'settings',  label: 'nav.settings',  icon: Settings,      slug: 'settings'  },
  { key: 'profile',   label: 'nav.profile',   icon: CircleUser,    slug: 'profile'   },
];

// Payments & Broadcasts are not built yet (route to a "coming soon" placeholder),
// so they're intentionally omitted from the nav — no dead clicks. Re-add when shipped.
const TENANT: Item[] = [
  { key: 'overview',     label: 'nav.overview',         icon: LayoutGrid, slug: 'overview'     },
  { key: 'customers',    label: 'nav.customers',        icon: Users,      slug: 'customers'    },
  { key: 'products',     label: 'nav.products',         icon: ShoppingBag, slug: 'products'    },
  { key: 'installments', label: 'nav.installments',     icon: CreditCard, slug: 'installments' },
  { key: 'payments',     label: 'nav.payments',         icon: Wallet,     slug: 'payments'     },
  { key: 'staff',        label: 'nav.staff',            icon: Users,      slug: 'staff'        },
  { key: 'broadcasts',   label: 'nav.broadcasts',       icon: Megaphone,  slug: 'broadcasts'   },
  { key: 'reports',      label: 'nav.reports',          icon: BarChart3,  slug: 'reports'      },
  { key: 'billing',      label: 'nav.billing',          icon: Receipt,    slug: 'billing'      },
  { key: 'import',       label: 'nav.import',           icon: Upload,     slug: 'import'       },
  { key: 'settings',     label: 'nav.businessSettings', icon: Settings,   slug: 'settings'     },
  { key: 'profile',      label: 'nav.profile',          icon: CircleUser, slug: 'profile'      },
];

const STAFF_OPEN: Item[] = [
  { key: 'today',        label: 'nav.overview',     icon: Home,        slug: 'today'        },
  { key: 'customers',    label: 'nav.customers',    icon: Users,       slug: 'customers'    },
  { key: 'installments', label: 'nav.installments', icon: CreditCard,  slug: 'installments' },
  { key: 'payments',     label: 'nav.payments',     icon: Wallet,      slug: 'payments'     },
];
const STAFF_LOCKED: Item[] = [
  { key: 'products',   label: 'nav.products',         icon: ShoppingBag, slug: 'products',   locked: true },
  { key: 'broadcasts', label: 'nav.broadcasts',       icon: Megaphone,   slug: 'broadcasts', locked: true },
  { key: 'settings',   label: 'nav.businessSettings', icon: Settings,    slug: 'settings',   locked: true },
];

// Products/Plans browsing isn't part of the customer model (the shop creates
// sales) — so the customer app is just their installments + profile.
const CLIENT: Item[] = [
  { key: 'home',     label: 'nav.overview', icon: Home,       slug: 'home'    },
  { key: 'profile',  label: 'nav.profile',  icon: CircleUser, slug: 'profile' },
];

function buildSidebar(locale: string, persona: string, items: Item[], t: (k: string) => string): SidebarItem[] {
  return items.map((it) => ({
    key: it.key,
    label: t(it.label),
    icon: it.icon,
    to: `/${locale}/${persona}/${it.slug}`,
    locked: it.locked,
  }));
}

function buildBottom(locale: string, persona: string, items: Item[], t: (k: string) => string): BottomNavItem[] {
  return items
    .filter((it) => !it.locked)
    .slice(0, 4)
    .map((it) => ({
      key: it.key,
      label: t(it.label),
      icon: it.icon,
      to: `/${locale}/${persona}/${it.slug}`,
    }));
}

export function sidebarFor(persona: 'platform' | 'tenant' | 'staff' | 'client', locale: string, t: (k: string) => string): SidebarItem[] {
  if (persona === 'platform') return buildSidebar(locale, 'platform', PLATFORM, t);
  if (persona === 'tenant')   return buildSidebar(locale, 'tenant',   TENANT,   t);
  if (persona === 'staff')    return buildSidebar(locale, 'staff',    [...STAFF_OPEN, ...STAFF_LOCKED], t);
  return buildSidebar(locale, 'me', CLIENT, t);
}

export function bottomNavFor(persona: 'platform' | 'tenant' | 'staff' | 'client', locale: string, t: (k: string) => string): BottomNavItem[] {
  if (persona === 'platform') {
    // Mobile quick tabs = the owner's daily monitoring needs. Payments is more
    // operationally important than Audit, so it takes the 4th slot; Audit and
    // everything else stay reachable via "More". → overview, tenants, admins, payments
    return buildBottom(locale, 'platform', [PLATFORM[0]!, PLATFORM[1]!, PLATFORM[8]!, PLATFORM[2]!], t);
  }
  if (persona === 'tenant') {
    // overview, customers, products, installments — the daily operational pages
    return buildBottom(locale, 'tenant', [TENANT[0]!, TENANT[1]!, TENANT[2]!, TENANT[3]!], t);
  }
  if (persona === 'staff') return buildBottom(locale, 'staff', STAFF_OPEN, t);
  return buildBottom(locale, 'me', CLIENT, t);
}

// Activity icon kept for the ad campaigns icon if someone wants a swap later.
export const _unused: LucideIcon[] = [Activity, BookText];
