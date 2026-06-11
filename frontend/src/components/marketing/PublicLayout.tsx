import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { ChevronDown, Menu, X } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { LocaleToggle } from '@/components/layout/LocaleToggle';
import { Container } from '@/components/ui/Container';
import { SkipLink } from '@/components/a11y/SkipLink';
import { BOT_USERNAME, CHANNEL_USERNAME, SUPPORT_USERNAME } from '@/lib/telegram';
import { cn } from '@/lib/cn';

type FooterGroup = { title: string; items: Array<{ label: string; href: string; external?: boolean }> };

/** Header nav dropdown mirroring a footer link group (#62): Mahsulot / Kompaniya
 *  / Yuridik. Click to toggle; closes on outside-click or item selection. */
function NavDropdown({ group }: { group: FooterGroup }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);
  const itemCls = 'block rounded-lg px-3 py-2 text-sm text-ink-soft transition hover:bg-ink/5 hover:text-ink';
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-sm text-ink-soft transition hover:text-ink"
      >
        {group.title}
        <ChevronDown size={14} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 min-w-[210px] rounded-card border border-line bg-surface p-1.5 shadow-pop">
          {group.items.map((it) => (
            it.external ? (
              <a key={it.label} href={it.href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)} className={itemCls}>{it.label}</a>
            ) : (
              <Link key={it.label} to={it.href} onClick={() => setOpen(false)} className={itemCls}>{it.label}</Link>
            )
          ))}
        </div>
      )}
    </div>
  );
}

export function PublicHeader({ lng }: { lng: 'uz' | 'ru' }) {
  const [open, setOpen] = useState(false);
  // The landing is cream-on-cream, so a faint bar reads as "no background".
  // Give it a frosted surface + shadow that deepens once the page scrolls.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b bg-surface transition-shadow duration-200',
        scrolled
          ? 'border-line shadow-[0_1px_0_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)]'
          : 'border-line/70',
      )}
    >
      <Container className="flex h-16 items-center gap-3 sm:gap-6">
        <Link to={`/${lng}`} className="shrink-0" aria-label="Asosiy sahifa"><Logo /></Link>
        <nav className="hidden lg:flex items-center gap-7">
          {FOOTER_GROUPS[lng].map((group) => (
            <NavDropdown key={group.title} group={group} />
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <LocaleToggle />
          <Link to="/auth/login" className="hidden sm:inline-flex h-10 items-center px-3 text-sm font-medium text-ink-soft hover:text-ink">
            {lng === 'ru' ? 'Войти' : 'Kirish'}
          </Link>
          {/* Persistent primary CTA — keeps the convert action visible on scroll. */}
          <Link
            to={`/${lng}/signup`}
            className="hidden sm:inline-flex h-10 items-center rounded-pill bg-ink px-4 text-sm font-semibold text-white hover:brightness-110"
          >
            {lng === 'ru' ? 'Запустить демо' : 'Demo boshlash'}
          </Link>
          <button
            onClick={() => setOpen(true)}
            className="lg:hidden grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface text-ink"
            aria-label="Menu"
          >
            <Menu size={18} />
          </button>
        </div>
      </Container>
      {open && <MobileDrawer lng={lng} onClose={() => setOpen(false)} />}
    </header>
  );
}

function MobileDrawer({ lng, onClose }: { lng: 'uz' | 'ru'; onClose: () => void }) {
  // Lock body scroll while the drawer is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Portaled to <body> so the panel/backdrop are positioned against the
  // viewport — the header's backdrop-blur establishes a containing block for
  // fixed descendants, which would otherwise trap this drawer inside the bar.
  return createPortal(
    <div className="fixed inset-0 z-[60] lg:hidden">
      {/* Backdrop: solid 75% ink with backdrop-blur so the landing content
          behind it stops competing for attention. */}
      <button
        type="button"
        aria-label="Close menu"
        onClick={onClose}
        className="absolute inset-0 bg-ink/75 backdrop-blur-sm"
      />
      <div className="absolute right-0 top-0 flex h-full w-[84%] max-w-[360px] flex-col bg-surface shadow-pop animate-in slide-in-from-right">
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5">
          <Logo />
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl text-ink-soft hover:bg-ink/5"><X size={18} /></button>
        </div>
        <nav className="flex-1 overflow-y-auto p-4">
          {FOOTER_GROUPS[lng].map((group) => (
            <div key={group.title} className="mb-4">
              <div className="kicker mb-1.5 px-3">{group.title}</div>
              {group.items.map((it) => (
                it.external ? (
                  <a key={it.label} href={it.href} target="_blank" rel="noreferrer" onClick={onClose}
                     className="block rounded-xl px-3 py-2.5 text-[15px] text-ink hover:bg-ink/5">{it.label}</a>
                ) : (
                  <Link key={it.label} to={it.href} onClick={onClose}
                        className="block rounded-xl px-3 py-2.5 text-[15px] text-ink hover:bg-ink/5">{it.label}</Link>
                )
              ))}
            </div>
          ))}
          <div className="border-t border-line pt-3">
            <Link to="/auth/login" onClick={onClose}
                  className="block rounded-xl px-3 py-3 text-base font-medium text-ink-soft hover:bg-ink/5">
              {lng === 'ru' ? 'Войти' : 'Kirish'}
            </Link>
            <Link to={`/${lng}/signup`} onClick={onClose}
                  className="mt-2 flex items-center justify-center rounded-pill bg-ink px-4 py-3 text-base font-semibold text-white">
              {lng === 'ru' ? 'Запустить демо' : 'Demo boshlash'}
            </Link>
          </div>
        </nav>
      </div>
    </div>,
    document.body,
  );
}

const FOOTER_GROUPS: Record<'uz' | 'ru', FooterGroup[]> = {
  uz: [
    {
      title: 'MAHSULOT',
      items: [
        { label: 'Imkoniyatlar', href: '/uz/features' },
        { label: 'Tariflar',     href: '/uz/pricing' },
        { label: 'Yangiliklar',  href: `https://t.me/${CHANNEL_USERNAME}`, external: true },
        { label: 'Roadmap',      href: '/uz/roadmap' },
      ],
    },
    {
      title: 'KOMPANIYA',
      items: [
        { label: 'Biz haqimizda', href: '/uz' },
        { label: "Bog'lanish",    href: '/uz/contact' },
        { label: 'Hamkorlar',     href: `https://t.me/${SUPPORT_USERNAME}`, external: true },
        { label: 'Vakansiyalar',  href: '/uz/careers' },
      ],
    },
    {
      title: 'YURIDIK',
      items: [
        { label: 'Foydalanish shartlari', href: '/uz/terms' },
        { label: 'Maxfiylik',             href: '/uz/privacy' },
        { label: 'Pul qaytarish',         href: '/uz/refund' },
        { label: 'Cookies',               href: '/uz/cookies' },
      ],
    },
  ],
  ru: [
    {
      title: 'ПРОДУКТ',
      items: [
        { label: 'Возможности', href: '/ru/features' },
        { label: 'Тарифы',     href: '/ru/pricing' },
        { label: 'Новости',    href: `https://t.me/${CHANNEL_USERNAME}`, external: true },
        { label: 'Roadmap',    href: '/ru/roadmap' },
      ],
    },
    {
      title: 'КОМПАНИЯ',
      items: [
        { label: 'О нас',       href: '/ru' },
        { label: 'Контакты',    href: '/ru/contact' },
        { label: 'Партнёры',    href: `https://t.me/${SUPPORT_USERNAME}`, external: true },
        { label: 'Вакансии',    href: '/ru/careers' },
      ],
    },
    {
      title: 'ЮРИДИКА',
      items: [
        { label: 'Условия использования', href: '/ru/terms' },
        { label: 'Конфиденциальность',    href: '/ru/privacy' },
        { label: 'Возврат средств',       href: '/ru/refund' },
        { label: 'Cookies',               href: '/ru/cookies' },
      ],
    },
  ],
};

export function PublicFooter({ lng }: { lng: 'uz' | 'ru' }) {
  return (
    <footer className="bg-cream pt-16 pb-10">
      <Container>
        {/* logo (2 cols on tablet, 2 cols on desktop) + 3 link groups (1 each) */}
        <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
          <div className="col-span-2">
            <Logo />
            <p className="mt-4 max-w-xs text-sm text-ink-soft">
              {lng === 'ru'
                ? 'CRM-платформа для рассрочки через Telegram. Ташкент, 2026.'
                : "Telegram orqali ishlaydigan bo'lib to'lash CRM platformasi. Toshkent, 2026."}
            </p>
            <a
              className="mt-3 inline-block text-sm text-accent hover:underline"
              href={`https://t.me/${BOT_USERNAME}`}
              target="_blank" rel="noreferrer"
            >@{BOT_USERNAME}</a>
          </div>
          {FOOTER_GROUPS[lng].map((group) => (
            <div key={group.title}>
              <div className="kicker mb-3">{group.title}</div>
              <ul className="space-y-2 text-sm text-ink-soft">
                {group.items.map((it) => (
                  <li key={it.label}>
                    {it.external ? (
                      <a className="hover:text-ink" href={it.href} target="_blank" rel="noreferrer">{it.label}</a>
                    ) : (
                      <Link className="hover:text-ink" to={it.href}>{it.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col justify-between gap-3 border-t border-line pt-6 text-[12px] text-muted sm:flex-row">
          <span>© Muddato {new Date().getFullYear()} · {lng === 'ru' ? 'Все права защищены' : 'Barcha huquqlar himoyalangan'}</span>
          <span>{lng === 'ru' ? 'Ташкент, Узбекистан' : "Toshkent, O'zbekiston"}</span>
        </div>
      </Container>
    </footer>
  );
}

/** Wraps a marketing/standalone page with the shared header + footer. */
export function PublicShell({ children }: { children: ReactNode }) {
  const { locale } = useParams<{ locale?: string }>();
  const lng = (locale ?? 'uz') as 'uz' | 'ru';
  return (
    <div className={cn('min-h-screen bg-cream text-ink')}>
      <SkipLink />
      <PublicHeader lng={lng} />
      <main id="main" tabIndex={-1} className="focus:outline-none">{children}</main>
      <PublicFooter lng={lng} />
    </div>
  );
}
