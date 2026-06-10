import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { MobileHeader } from '@/components/mobile/primitives';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { cn } from '@/lib/cn';

export interface SettingsTab {
  key: string;
  label: string;
  sub: string;
  icon: LucideIcon;
  /** (#448) Section header this tab clusters under (consecutive tabs sharing a
   *  group render below one header). Omit for a flat list. */
  group?: string;
  /** (#448) Marks a not-yet-functional stub — renders a "Tez orada" badge so
   *  operators don't open a dead end expecting configuration. */
  soon?: boolean;
}

interface Props {
  /** Root page title — shown in the header and as the breadcrumb root. */
  title: string;
  tabs: SettingsTab[];
  /** Render the body for the active tab. Only called once a tab is resolved. */
  children: (activeKey: string) => ReactNode;
  /** Show a loading card in the detail pane (the rail/list stay visible). */
  loading?: boolean;
  /** Show an error+retry card in the detail pane instead of the body — so a
   *  failed settings load isn't mistaken for a still-loading or blank form. */
  error?: boolean;
  /** Retry callback for the error card. */
  onRetry?: () => void;
  /** Optional block above the rail (desktop) / above the menu list (mobile) —
   *  e.g. a profile summary card. */
  railTop?: ReactNode;
  /** Optional block below the rail (desktop) / below the menu list (mobile) —
   *  e.g. a logout button. */
  footer?: ReactNode;
}

/**
 * Shared Settings chrome — URL-addressable master/detail.
 *
 * The selected sub-page lives in the `?tab=` query param, so it survives a
 * refresh, is deep-linkable, and the browser Back button steps out of a
 * sub-page (mobile) / between sub-pages (desktop) for free.
 *
 *   ≥ md  → persistent two-pane: a tab rail (left) beside the detail (right),
 *           with a "Title / Sub-page" breadcrumb above the detail. The rail
 *           always shows a selection, so the page is never a blank pane.
 *   < md  → drill-in: tap a row to open it; the header Back chevron returns to
 *           the list.
 *
 * The rail and the mobile list render regardless of data state, so the page is
 * never blank even while the settings bundle is still loading or errored — only
 * the detail pane shows the loading card.
 */
export function SettingsShell({ title, tabs, children, loading, error, onRetry, railTop, footer }: Props) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();

  const raw = params.get('tab');
  // Ignore an unknown ?tab= value (stale link, typo) — fall back to the list.
  const selected = tabs.some((tt) => tt.key === raw) ? raw! : null;

  const open = (key: string | null) => {
    const next = new URLSearchParams(params);
    if (key) next.set('tab', key);
    else next.delete('tab');
    setParams(next); // push a history entry → Back button works
  };

  // Desktop always shows a detail pane (master-detail), so default to the
  // first tab when nothing is selected yet.
  const desktopKey = selected ?? tabs[0]?.key ?? '';
  const desktopLeaf = tabs.find((tt) => tt.key === desktopKey)?.label;
  const current = tabs.find((tt) => tt.key === selected);

  const detail = (key: string) =>
    loading
      ? <div className="card p-12 text-center text-sm text-muted">{t('common.loading')}</div>
      : error
        ? <ErrorCard onRetry={onRetry} />
        : children(key);

  // (#448) Cluster tabs in declaration order: consecutive tabs sharing a group
  // sit under one header; ungrouped tabs form unlabeled clusters, so pages
  // that pass no `group` metadata render exactly as before.
  const clusters: { group?: string; items: SettingsTab[] }[] = [];
  for (const tab of tabs) {
    const last = clusters[clusters.length - 1];
    if (last && last.group === tab.group) last.items.push(tab);
    else clusters.push({ group: tab.group, items: [tab] });
  }

  const soonBadge = (tt: SettingsTab) => tt.soon && (
    <span className="shrink-0 rounded-pill bg-line px-1.5 py-0.5 text-[10px] font-medium text-ink-soft">
      {t('common.soon', 'Tez orada')}
    </span>
  );

  return (
    <>
      {/* Desktop header — root title only; the rail + breadcrumb carry the
          sub-page context, so the H1 stays stable. */}
      <div className="hidden md:block">
        <PageHeader title={title} actions={<DesktopActionBar />} />
      </div>
      {/* Mobile header — sub-page title with a Back chevron; root when listing. */}
      <div className="md:hidden">
        <MobileHeader
          title={current ? current.label : title}
          onBack={current ? () => open(null) : undefined}
        />
      </div>

      {/* ── Desktop: persistent two-pane master-detail ─────────────────── */}
      <div className="hidden gap-6 md:grid md:grid-cols-[264px_minmax(0,1fr)]">
        <div className="sticky top-6 flex h-max flex-col gap-4">
        {railTop}
        <nav aria-label={title} className="card overflow-hidden p-0">
          {clusters.map((c, ci) => (
            <div key={ci} className={ci > 0 ? 'border-t border-line' : undefined}>
              {c.group && (
                <div className="bg-cream/60 px-4 pb-1.5 pt-2.5 text-[11px] font-medium uppercase tracking-wider text-muted">{c.group}</div>
              )}
              <ul className="divide-y divide-line">
                {c.items.map((tt) => {
                  const active = tt.key === desktopKey;
                  return (
                    <li key={tt.key}>
                      <button
                        onClick={() => open(tt.key)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex w-full items-center gap-3 px-4 py-3 text-left transition',
                          active ? 'bg-[color:var(--c-accent-soft)]' : 'hover:bg-ink/5',
                        )}
                      >
                        <span className={cn(
                          'grid h-9 w-9 shrink-0 place-items-center rounded-xl',
                          active ? 'bg-accent text-white' : 'bg-[color:var(--c-accent-soft)] text-accent',
                        )}>
                          <tt.icon size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className={cn('truncate text-sm', active ? 'font-semibold text-ink' : 'font-medium')}>{tt.label}</span>
                            {soonBadge(tt)}
                          </span>
                          <span className="block truncate text-[12px] text-muted">{tt.sub}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        {footer}
        </div>

        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-[13px] text-muted">
            <button onClick={() => open(null)} className="hover:text-ink">{title}</button>
            {desktopLeaf && (
              <>
                <ChevronRight size={14} className="text-muted/60" />
                <span className="font-medium text-ink">{desktopLeaf}</span>
              </>
            )}
          </nav>
          {detail(desktopKey)}
        </div>
      </div>

      {/* ── Mobile: drill-in list → detail ─────────────────────────────── */}
      <div className="md:hidden">
        {!selected && (
          <div className="space-y-4">
            {railTop}
            <section className="card overflow-hidden p-0">
              {clusters.map((c, ci) => (
                <div key={ci} className={ci > 0 ? 'border-t border-line' : undefined}>
                  {c.group && (
                    <div className="bg-cream/60 px-5 pb-1.5 pt-2.5 text-[11px] font-medium uppercase tracking-wider text-muted">{c.group}</div>
                  )}
                  <ul className="divide-y divide-line">
                    {c.items.map((tt) => (
                      <li key={tt.key}>
                        <button onClick={() => open(tt.key)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-ink/5">
                          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color:var(--c-accent-soft)] text-accent"><tt.icon size={17} /></span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-medium">{tt.label}</span>
                              {soonBadge(tt)}
                            </span>
                            <span className="block truncate text-[12px] text-muted">{tt.sub}</span>
                          </span>
                          <ChevronRight size={16} className="text-muted" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
            {footer}
          </div>
        )}
        {selected && detail(selected)}
      </div>
    </>
  );
}
