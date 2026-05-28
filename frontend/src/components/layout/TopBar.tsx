import { Bell, HelpCircle, LogOut, Search } from 'lucide-react';
import { Logo } from './Logo';
import { LocaleToggle } from './LocaleToggle';
import { SearchInput } from '@/components/ui/SearchInput';
import { IconBtn } from '@/components/ui/IconBtn';
import { setSessionToken } from '@/lib/api';

/** Mobile topbar — desktop sidebar already shows the logo & search. */
export function TopBar() {
  return (
    <header
      className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-cream/95 px-4 backdrop-blur md:hidden"
      style={{
        paddingTop: 'max(0.25rem, env(safe-area-inset-top))',
        minHeight: 'calc(3.5rem + env(safe-area-inset-top))',
      }}
    >
      <Logo size={24} />
      <div className="ml-auto flex items-center gap-1.5">
        <LocaleToggle />
        <IconBtn aria-label="Search"><Search size={16} /></IconBtn>
        <IconBtn dot aria-label="Notifications"><Bell size={16} /></IconBtn>
      </div>
    </header>
  );
}

function handleLogout() {
  setSessionToken(null);
  location.assign('/auth/login');
}

/** Right-side action cluster used on every desktop page (search + bell + help + logout). */
export function DesktopActionBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput className="w-[280px] lg:w-[360px]" placeholder="Search…" />
      <IconBtn dot aria-label="Notifications"><Bell size={16} /></IconBtn>
      <IconBtn aria-label="Help"><HelpCircle size={16} /></IconBtn>
      <LocaleToggle />
      {children}
      <button
        onClick={handleLogout}
        className="flex h-10 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-[13px] font-medium text-ink-soft hover:bg-ink/5"
      >
        <span>Chiqish</span>
        <LogOut size={14} />
      </button>
    </div>
  );
}
