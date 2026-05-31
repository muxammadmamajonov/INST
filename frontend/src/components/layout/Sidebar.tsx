import { Link, NavLink, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Lock, LogOut, type LucideIcon } from 'lucide-react';
import { Logo } from './Logo';
import { Avatar } from '@/components/ui/Avatar';
import { cn } from '@/lib/cn';
import { logout } from '@/lib/auth';
import { isInsideTelegramClient } from '@/lib/telegram';

export interface SidebarItem {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  locked?: boolean;
  /** Section label — a header is rendered above the first item of each group. */
  section?: string;
}

interface Props {
  items: SidebarItem[];
  /** Card just under the logo — typically the tenant switcher or role badge. */
  contextCard?: React.ReactNode;
}

/** Desktop / tablet sidebar. Hidden on `< md`; pair with `<MobileBottomNav>` for phones. */
export function Sidebar({ items, contextCard }: Props) {
  const { locale } = useParams();
  const { pathname } = useLocation();
  const { t } = useTranslation();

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
          {items.map((it, i) => {
            const { key, to, label, icon: Icon, locked, section } = it;
            const showHeader = !!section && section !== items[i - 1]?.section;
            return (
            <li key={key}>
              {showHeader && <div className="kicker px-3 pb-1 pt-3 first:pt-0">{section}</div>}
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
            );
          })}
        </ul>
      </nav>

      {/* Logout — always reachable on desktop (outside Telegram, where initData
          would just re-log the user in). User identity itself lives on /profile. */}
      {!isInsideTelegramClient() && (
        <div className="border-t border-line px-3 py-3">
          <button
            type="button"
            onClick={() => logout()}
            className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-ink-soft transition hover:bg-ink/5 hover:text-ink"
          >
            <LogOut size={18} />
            <span>{t('common.logout')}</span>
          </button>
        </div>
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
