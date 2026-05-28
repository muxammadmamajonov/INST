import { Link, NavLink, useLocation, useParams } from 'react-router-dom';
import { ChevronRight, Lock, type LucideIcon } from 'lucide-react';
import { Logo } from './Logo';
import { Avatar } from '@/components/ui/Avatar';
import { cn } from '@/lib/cn';
import { useSession } from '@/store/session';
import { useTranslation } from 'react-i18next';

export interface SidebarItem {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  locked?: boolean;
}

interface Props {
  items: SidebarItem[];
  /** Card just under the logo — typically the tenant switcher or role badge. */
  contextCard?: React.ReactNode;
}

/** Desktop / tablet sidebar. Hidden on `< md`; pair with `<MobileBottomNav>` for phones. */
export function Sidebar({ items, contextCard }: Props) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { pathname } = useLocation();
  const me = useSession((s) => s.me);

  // The logo inside a dashboard shell points to the persona's home (first nav
  // item). On the active page it's a no-op so it never bumps to the landing.
  const homeHref = items[0]?.to ?? `/${locale ?? 'uz'}`;
  const onHome = pathname === homeHref;

  return (
    <aside className="hidden md:flex h-full w-[280px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="px-6 pt-6 pb-4">
        {onHome ? (
          <Logo />
        ) : (
          <Link to={homeHref} aria-label="Home"><Logo /></Link>
        )}
      </div>

      {contextCard && <div className="px-3 pb-3">{contextCard}</div>}

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        <ul className="space-y-0.5">
          {items.map(({ key, to, label, icon: Icon, locked }) => (
            <li key={key}>
              {locked ? (
                <div className="flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] text-muted">
                  <Icon size={18} />
                  <span className="flex-1">{label}</span>
                  <Lock size={14} />
                </div>
              ) : (
                <NavLink
                  to={to}
                  end
                  className={({ isActive }) => cn(
                    'flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition',
                    isActive
                      ? 'bg-ink text-white'
                      : 'text-ink-soft hover:bg-ink/5 hover:text-ink',
                  )}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </NavLink>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {me && (
        <Link
          to={items.find((it) => it.key === 'profile')?.to ?? `/${locale ?? 'uz'}/me/profile`}
          className="m-3 flex items-center gap-3 rounded-card border border-line bg-cream px-3 py-2.5 transition hover:border-ink/15"
          title={t('nav.profile')}
        >
          <Avatar name={me.firstName ?? me.telegramUsername ?? '?'} photoUrl={me.photoUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">
              {me.firstName ?? me.telegramUsername ?? t('nav.profile')}
            </div>
            <div className="truncate text-[11px] text-muted">
              {me.telegramUsername ? `@${me.telegramUsername}` : `id ${me.telegramId}`}
            </div>
          </div>
          <ChevronRight size={16} className="text-muted" />
        </Link>
      )}
    </aside>
  );
}

/** "Active tenant" card the dashboards put above the nav. */
export function TenantContextCard({
  title, subtitle, tone = 'dark',
}: { title: string; subtitle: string; tone?: 'dark' | 'accent' | 'plain' }) {
  return (
    <div className={cn(
      'flex items-center gap-3 rounded-card border px-3 py-2.5 transition',
      tone === 'dark'   && 'border-line bg-cream',
      tone === 'accent' && 'border-line bg-[color:var(--c-accent-soft)]',
      tone === 'plain'  && 'border-line bg-surface',
    )}>
      <Avatar name={title} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{title}</div>
        <div className="truncate text-[11px] text-muted">{subtitle}</div>
      </div>
      <ChevronRight size={16} className="text-muted" />
    </div>
  );
}
