# Muddato — Enterprise Product-Design Due-Diligence Audit

> Acquisition-grade ($10B-buyer lens) design DDD of the **frontend** (React+Vite+Tailwind, oklch tokens, react-i18next uz/ru, TanStack Query). Multi-agent expert panel over every page, modal, component, state, and design token — **grounded in real source with file:line citations**. Tracking epic: **#279**. Each finding is also filed as a `design-ddd` GitHub issue.

**Total findings: 198** — critical: 2, high: 43, medium: 85, low: 68.

**By category:** UX 53 · Accessibility 36 · Copy 20 · IA/Navigation 16 · Design System 15 · Enterprise 13 · Mobile 11 · Microinteractions 10 · UI/Visual 10 · Performance 6 · Branding 4 · Conversion 4.


> Findings are code-grounded (Tailwind classes, tokens, ARIA, state coverage, copy). Pure-pixel/motion items are flagged for a screenshot pass on the running app.

---


## CRITICAL (2)


### 1. Make the Tenants 200-row server cap honest — client filters silently operate on a partial set

- **Severity:** critical · **Priority:** P0 · **Category:** UX
- **Affected:** src/routes/platform/TenantsPage.tsx:37-47,108-114 — Tenants list
- **Current:** `usePlatformTenants({ ..., limit: 200 })` fetches at most 200 rows; plan, date, and search filters then run **client-side** over only those 200 (`allRows.filter(...)`). A truncation note appears (line 108) but the search box placeholder promises "Nomi, slug yoki telefon…" global search. A tenant beyond row 200 is invisible to search and to the status-count tabs (`counts` line 50 is computed from `allRows` only, so `active`/`demo`/etc. counts are wrong once truncated).
- **Expected:** Either server-side search/filter/pagination, or the status counts and search must clearly scope themselves to "loaded" and offer a "load all / search server" path. Counts that silently undercount tenants are a correctness bug for an oversight tool.
- **Root cause:** A list-with-client-filter pattern was bolted onto a capped server query without pushing filter/search/count to the API.
- **UX rationale:** An operator searching a phone number and getting "Topilmadi" cannot distinguish "no such tenant" from "tenant is past row 200." Wrong status counts erode trust in the whole dashboard.
- **Business impact:** During DD, a search that misses real tenants and tab counts that don't reconcile with Overview's `tenants_total` is a credibility failure for the platform's flagship screen.
- **Acceptance:** With >200 tenants, searching a known tenant in row 250 finds it, and the status tab counts equal the true totals (or are explicitly labelled as "of loaded").
- **Technical notes:** Move `q`, `plan`, `datePreset`, `status` into the query params; return server-side counts; paginate. At minimum, derive `counts` from a server aggregate, not `allRows`.
- **References:** Nielsen #1 Visibility of system status; #5 Error prevention

### 2. Replace inline auto-save selects in TenantDetailDrawer with explicit confirm/undo for status and plan changes

- **Severity:** critical · **Priority:** P0 · **Category:** UX
- **Affected:** src/routes/platform/_modals/TenantDetailDrawer.tsx:80-84,161-176 — tenant detail
- **Current:** Changing a tenant's status (`onStatus`) or plan (`onPlan`) fires the mutation immediately on `<Select>` change with no confirmation — including selecting `blocked` or `suspended`, which can cut off a paying business. Compare: deleting a tenant is gated by `confirmDialog` (line 91), but blocking/suspending — nearly as destructive operationally — is a single mis-click with no undo, only a silent revert on error.
- **Expected:** Destructive/high-impact state transitions (suspend, block, plan downgrade) should confirm ("Block Bismillah Electronics? Their bot stops serving customers.") or offer an undo toast. Benign transitions (active) can stay instant.
- **Root cause:** All transitions share one optimistic `onChange→mutate` path with no severity branching.
- **UX rationale:** A select that instantly blocks a tenant violates error-prevention for an irreversible-feeling action; operators fear the screen.
- **Business impact:** Accidental tenant suspension is a direct revenue/SLA incident; an acquirer's risk review flags one-click destructive state changes without guard rails.
- **Acceptance:** Selecting `blocked` or `suspended` prompts a confirm (or shows an undo toast); selecting `active` does not.
- **Technical notes:** In `onStatus`, branch on the target value and route `blocked`/`suspended` through `confirmDialog` (already imported) before `setStatus.mutateAsync`.
- **References:** Nielsen #5 Error prevention; #3 User control & freedom

## HIGH (43)


### 3. Add a skip-to-content link before the nav/sidebar

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/layout/AppShell.tsx:51-68 (Sidebar rendered before <main>); index.html:42 (#root only); grep "skip" = 0 a11y hits
- **Current:** AppShell renders `<Sidebar/>` then `<main className="flex-1 …">{children}</main>` with no skip link and no id on <main>; keyboard/SR users must tab through the entire sidebar (10-14 nav items) on every page.
- **Expected:** A visually-hidden-until-focused "Asosiy kontentga o'tish / Перейти к содержимому" link is the first focusable element, targeting `#main` which is set focusable (tabindex=-1) on <main>.
- **Root cause:** No bypass-block mechanism; the repeated sidebar/topbar block precedes main content in DOM order on every authenticated route.
- **UX rationale:** Without a bypass, every keyboard navigation costs a dozen extra tab stops before reaching page content — exhausting for motor-impaired and SR users across a multi-page dashboard.
- **Business impact:** SC 2.4.1 (Level A) failure; one of the most frequently cited issues in accessibility audits and procurement checklists.
- **Acceptance:** Pressing Tab on first load focuses a visible "Skip to content" link; activating it moves focus into <main>; the link is invisible until focused.
- **Technical notes:** Add `<a href="#main" className="sr-only focus:not-sr-only …">{t('a11y.skip')}</a>` as the first child in AppShell (and ClientShell/PublicLayout), give `<main id="main" tabIndex={-1}>`, and add `.sr-only`/`focus:not-sr-only` utilities (Tailwind has sr-only built-in).
- **References:** WCAG 2.2 SC 2.4.1 Bypass Blocks (Level A)

### 4. Add aria-checked/role and disabled state to RadioGroup and CheckGroup pill toggles

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/ui/FilterDrawer.tsx:60-81 (RadioGroup), :130-159 (CheckGroup)
- **Current:** RadioGroup renders `<button type="button" onClick={() => onChange(o.value)}` with only a visual `value === o.value ? 'border-ink bg-ink text-white'` selected style; no `role="radio"`/`aria-checked`. CheckGroup is the same with a visual checkmark box but no `role`/`aria-checked` and the container has no group semantics.
- **Expected:** RadioGroup wrapper gets `role="radiogroup" aria-label={label}`, each option `role="radio" aria-checked={value===o.value}`; CheckGroup wrapper `role="group" aria-label={label}`, each option `aria-pressed` or a real checkbox with `aria-checked`. A screen reader should announce "Active, selected, radio 2 of 4".
- **Root cause:** These were built as styled `<button>`s for visual fidelity; the selected state is purely CSS, never exposed to the accessibility tree.
- **UX rationale:** A blind admin filtering a payments list cannot tell which status is currently applied — the selection is invisible to assistive tech, so the whole filter drawer is effectively unusable non-visually.
- **Business impact:** Filters are core to every admin list; an acquirer's a11y audit flags single/multi-choice controls with no state as a WCAG failure, blocking enterprise/government sales in a market where accessibility procurement rules apply.
- **Acceptance:** VoiceOver/NVDA announces role + checked state for every option; axe-core reports no "ARIA required state" violation on the FilterDrawer.
- **Technical notes:** Add the roles/aria attributes; add `disabled` support passthrough; keep visual classes. Mirror the same on mobile `FilterChips`/`FilterMenu` in primitives.tsx.
- **References:** WCAG 4.1.2 Name/Role/Value; WAI-ARIA radiogroup/checkbox patterns

### 5. Announce inline form errors via role=alert / aria-invalid

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/ui/Modal.tsx:117-141 (Field component); grep `aria-invalid`/`aria-errormessage` = 0 hits app-wide
- **Current:** `Field` renders `error ? <span id={descId} className="… text-danger">{error}</span> …` wired only through `aria-describedby`; the control gets no `aria-invalid`, the error span has no `role="alert"`/`aria-live`, so a validation error appearing after submit is silent to screen readers and not marked as an error state.
- **Expected:** When `error` is set, the control gets `aria-invalid="true"` and references the message via `aria-errormessage`/`aria-describedby`, and the message container is a live region so newly-appearing errors are announced.
- **Root cause:** Field associates description but never toggles `aria-invalid` or makes the error region live; errors are injected reactively after submit without an announcement channel.
- **UX rationale:** SR users submitting a form (e.g. installment, customer, plan modals) get no feedback that a field failed or which one — they must hunt blind.
- **Business impact:** SC 3.3.1 (Level A) + 4.1.3 (Level AA) failures across the entire form surface (every modal uses Field); high-frequency auditor finding for a data-entry-heavy CRM.
- **Acceptance:** Triggering a field error sets aria-invalid on the input and announces the message via a live region; toggling between hint and error updates the description; axe "aria-required-attr"/manual SR test passes.
- **Technical notes:** In Field, clone the control with `'aria-invalid': error ? 'true' : undefined` and `'aria-errormessage': error ? descId : undefined`; give the error `<span role="alert">`. Apply the existing `inputErrCls` border in tandem so the state is non-color-redundant.
- **References:** WCAG 2.2 SC 3.3.1 Error Identification (A); SC 4.1.3 Status Messages (AA)

### 6. Custom Select listbox conveys the arrow-highlighted option only visually — no aria-activedescendant/aria-controls

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/ui/Select.tsx — combobox button (82-94) and listbox options (112-137); keyboard nav tracks the `active` index visually (line 126) but options have no id, the button has no aria-controls, and there is no aria-activedescendant.
- **Current:** Select implements roles (combobox/listbox/option) and full keyboard handling (Arrows/Enter/Esc/Home/End), but the highlighted-not-yet-selected option is conveyed only by background color. The button has no `aria-controls` linking it to the list, options have no `id`, and there is no `aria-activedescendant`, so a screen reader announces nothing as the user arrows through options — only on commit.
- **Expected:** Give each option a stable id (`useId()`-derived), set `aria-activedescendant={activeOptionId}` on the combobox, and `aria-controls={listId}` on the button, per the WAI-ARIA APG combobox pattern.
- **Root cause:** The visual active-state (scrollIntoView + bg) was implemented but the parallel ARIA wiring for assistive tech was omitted.
- **UX rationale:** Without active-descendant, a screen-reader user arrowing the list hears nothing until they commit, making long/searchable lists (the search box appears at >8 options) unusable non-visually.
- **Business impact:** This custom Select backs every form in the app; an incompletely-exposed combobox is a recurring AA finding that multiplies across all forms in an audit.
- **Acceptance:** With a screen reader, arrowing the Select announces each highlighted option; axe reports the combobox pattern complete (aria-controls + aria-activedescendant present and referencing real ids).
- **Technical notes:** `const listId = useId()`; option id = `${listId}-${i}`; add `aria-controls={listId}` + `aria-activedescendant` (when open) to the button at 82-94, `id={listId}` on the <ul>, and ids on each option element at 116-137.
- **References:** WCAG 2.2 SC 4.1.2 Name, Role, Value; WAI-ARIA APG Combobox (active descendant) pattern

### 7. Give the amount inputs a decimal/numeric keypad and a real label

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** PayPage.tsx:271-282, ReceiptUploadPage.tsx:139-149 — Pay / Receipt amount fields
- **Current:** Both amount inputs are bare `<input inputMode="numeric" value={formatMoney(...)}>` with no `<label htmlFor>`, no `id`, no `aria-label`, and a value containing spaces ("1 200 000"). The visible "Summa" kicker is a sibling `<div>`, not associated. No `type` attr (defaults to text).
- **Expected:** Each money input carries an associated label (visible "Summa" wired via `htmlFor`/`id` or `aria-label`), and a numeric keypad that doesn't offer letters. The displayed grouped value should not confuse the keypad mode.
- **Root cause:** These inputs were hand-rolled inline instead of reusing the project's own `MoneyInput` primitive (FormFields.tsx:144), which at least centralizes the pattern — but even that lacks a label hook.
- **UX rationale:** A screen reader on the Pay screen announces an unlabeled edit field — the single most important control in the app. `inputMode="numeric"` shows a digits-only pad but is inconsistently honored; pairing it with proper labeling is table stakes.
- **Business impact:** An unlabeled payment-amount field is a WCAG 4.1.2 / 3.3.2 failure on the core conversion screen — a red flag in any accessibility/diligence pass.
- **Acceptance:** VoiceOver/TalkBack announces "Summa, edit text" on focus; the field is reachable by label tap; automated axe scan reports no missing-label violation on /pay.
- **Technical notes:** Reuse/extend `MoneyInput` to accept an `id`+`aria-label`; add a `<label htmlFor>` around the "Summa" kicker.
- **References:** WCAG 2.2 SC 1.3.1, 4.1.2, 3.3.2; Apple HIG Text Fields (keyboard type)

### 8. Make calendar/time/emoji popovers keyboard-navigable, not mouse-only

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/ui/DatePicker.tsx:123-148; src/components/ui/DateRangePicker.tsx:130-149; src/components/ui/TimePicker.tsx:60-79; src/components/ui/EmojiPicker.tsx:124-135
- **Current:** Day cells, hour/minute lists and emoji cells are plain `<button onClick>` grids with no roving tabindex, no arrow-key handling, and no `role="grid"`/`role="listbox"`. Only Esc and click-outside are wired (`onKey` handles solely `Escape`). A keyboard user must Tab through every single day (up to 31 + 120 year buttons) to reach a date.
- **Expected:** Grid/arrow-key navigation (Left/Right/Up/Down move by day/week, PageUp/Down by month), a single roving tabindex, `role="grid"`+`gridcell` (calendars) / `listbox`+`option` (time, emoji), and `aria-selected` on the chosen cell.
- **Root cause:** Popovers were built for pointer interaction; only the dismiss path (Esc/outside-click) got keyboard support, not the selection grid itself.
- **UX rationale:** Birthday, contract dates and report ranges are entered constantly; a keyboard or SR user faces 120 tab stops in the DatePicker year grid alone, which is a hard blocker, not an inconvenience.
- **Business impact:** Custom date pickers are a known a11y liability; shipping four of them with no arrow-key support converts a "device-independent" feature into an audit failure across the whole product.
- **Acceptance:** With the calendar open, ArrowRight moves the focused day; Enter selects; only one cell is in the tab order; axe + manual keyboard test pass.
- **Technical notes:** 
- **References:** WCAG 2.1.1 Keyboard; ARIA APG "Date Picker Dialog" / "Grid"

### 9. Move focus and reset scroll on client-side route change

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/routes/router.tsx (all <Routes>; no focus/scroll handling); grep `scrollTo`/`ScrollRestoration`/`focus()` on route = 0 hits
- **Current:** Route transitions (`<Navigate>`, `<NavLink>`, persona shell sub-routes) swap children with zero focus management; focus stays on the clicked nav link and the scroll position is inherited from the previous page.
- **Expected:** On pathname change, focus is moved to <main> (or the page <h1>) and window scrolls to top, so SR users hear the new page and sighted users start at the top.
- **Root cause:** React Router v6 does not restore scroll or move focus by default and no `<ScrollRestoration>` / focus effect was added.
- **UX rationale:** After navigation a screen reader keeps reading from the stale focus point; the user gets no signal that the page changed, and visual users may land mid-page on long lists.
- **Business impact:** Contributes to SC 2.4.3 (Focus Order) and is the standard "SPA route-change focus" finding auditors expect to be handled; absence signals an immature a11y posture to an acquirer.
- **Acceptance:** Navigating from a scrolled list page to another route lands focus on the new page's main/heading and scroll at top; verified with VoiceOver/NVDA announcing the new page.
- **Technical notes:** Add a `useLocation()` effect at AppRouter level that, on pathname change, calls `mainRef.current?.focus()` and `window.scrollTo(0,0)`; or adopt react-router's data-router `<ScrollRestoration>` plus a focus-on-route component. Respect reduced-motion for the scroll.
- **References:** WCAG 2.2 SC 2.4.3 Focus Order (A); SC 2.4.2

### 10. Set a unique, descriptive document <title> per route

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** index.html:8; src/routes/router.tsx (entire AppRouter, no title logic); grep `document.title` = 0 hits app-wide
- **Current:** `<title>Muddato — Telegram'da bo'lib to'lash (nasiya) CRM</title>` is static in index.html; no route ever updates it — every page (Login, Payments, PayPage, Settings, 404) reports the same title.
- **Expected:** Each route updates document.title (e.g. "To'lov · Muddato", "Mijozlar · Muddato", "Sahifa topilmadi · Muddato") on navigation, localized via i18n.
- **Root cause:** SPA with react-router; title is only in the static HTML shell and no effect/head-manager (react-helmet / useEffect) syncs it on route change.
- **UX rationale:** Screen-reader users rely on the title announced on navigation to know where they are; sighted users rely on it for browser tabs, history, and bookmarks. One title for 40+ routes makes all of them indistinguishable.
- **Business impact:** A documented SC 2.4.2 (Level A) failure is a hard blocker in any WCAG-conformance/VPAT due-diligence; for a fintech also weakens SEO on the public marketing routes.
- **Acceptance:** Navigating between any two app routes changes document.title; the title names the page in the active locale; 404 has its own title; automated axe/Lighthouse "document-title" passes per route.
- **Technical notes:** Add a small `useDocumentTitle(key)` hook (or one effect in each Shell keyed off the matched child route) that sets `document.title = \`${t(pageKey)} · Muddato\``; wire it into PlatformShell/TenantShell/StaffShell/ClientShell inner <Routes> and the marketing pages.
- **References:** WCAG 2.2 SC 2.4.2 Page Titled (Level A)

### 11. Sidebar/bottom-nav links and all filter/menu controls have no focus-visible indicator for keyboard users

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/layout/Sidebar.tsx:60-72 (NavLink); src/components/layout/MobileBottomNav.tsx:67-100 (tab NavLinks + More button); src/components/mobile/primitives.tsx:24-36,42-55,104-117 (FilterMenu trigger/options, FilterChips); src/components/ui/FilterDrawer.tsx:16-24,45-47,68-77,103-108,145-152 (FilterButton, close, RadioGroup, DateRangeGroup, CheckGroup).
- **Current:** These interactive elements style only `:hover` (and active color) with no `focus-visible` outline/ring, so keyboard and switch users get no visible focus indicator on primary navigation and every filter control. The shared Button (Button.tsx:41) and DataTable rows (DataTable.tsx:139) already do this correctly with `focus-visible:ring-2`, so the pattern exists but was not applied here.
- **Expected:** Every focusable control has a visible focus indicator (e.g. the existing `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30` pattern), matching Button/DataTable.
- **Root cause:** Focus styling was applied per-component rather than via a shared primitive; the nav and filter components were authored without it and no lint rule enforces it.
- **UX rationale:** Without a focus ring, keyboard and switch users cannot tell where they are; navigating the sidebar, bottom nav and filters becomes guesswork — these controls gate task completion.
- **Business impact:** SC 2.4.7 is a common automated and manual audit failure; missing focus on primary navigation is a clear AA blocker for enterprise and government buyers.
- **Acceptance:** Tabbing through the sidebar, bottom nav and all filter controls shows a clear focus ring on each; axe reports no 'focusable element has no visible focus indicator' issues.
- **Technical notes:** Add a shared focus-ring utility class and apply it to the NavLink/button className functions; consider a base <NavItem>/<FilterPill> primitive plus an eslint rule to prevent regressions.
- **References:** WCAG 2.2 SC 2.4.7 Focus Visible

### 12. Status/KPI/toast text and the mobile FAB render in raw bright hue tokens instead of the AA -strong/-fill variants that exist for them

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/RiskBadge.tsx:7-9 (text-success/warn/danger on *-soft tints); src/components/ui/KpiCard.tsx:48 (delta text-success/text-danger, 11-12px); src/lib/feedback.tsx:100-101 (toast success/error text-success/text-danger on soft tints); src/components/mobile/primitives.tsx:90 (create FAB bg-accent + text-white).
- **Current:** globals.css:24-39 defines `--c-*-strong` precisely "for small TEXT" (~5.5:1) and `--c-accent-fill` (#b8521f, white-on-fill 4.92:1), yet small colored text components use the bright base hues: `--c-danger` (#c0473d) on white ≈ 3.9:1, `--c-success` (#2f8a5b) ≈ 3.8:1, `--c-warn` (#c98b2e) ≈ 2.6:1 — all below 4.5:1 (worse on the -soft tints). Separately, the mobile create FAB (primitives.tsx:90) puts a white `+` glyph on raw `--c-accent` (#e07347) ≈ 3.0:1, the only marginal pass even at the 3:1 non-text floor — while Button.tsx:17 already solved this with `--c-accent-fill`.
- **Expected:** All small/normal-weight colored text resolves to `text-[color:var(--c-*-strong)]` (>=4.5:1 on its background); accent fills carrying white content use `--c-accent-fill` (or darker). Raw bright hues are reserved for fills, status dots, and chart series as the token comment prescribes.
- **Root cause:** The badge/KPI/toast components and the FAB predate the `-strong`/`-fill` tokens (added later per the WCAG comment) and were never migrated; the Tailwind aliases only expose the base hues, so they are the path of least resistance.
- **UX rationale:** Status color is the primary signal in a credit/installment product (overdue, failed, paid) and the FAB `+` is the primary creation affordance on mobile. Low-vision users, glare-y phone screens, and the home screen's most important action must all be legible.
- **Business impact:** Enterprise and government procurement mandate WCAG 2.2 AA; sub-4.5:1 status text plus a low-contrast primary action is a hard accessibility-DD blocker and a remediation line item, and a polish issue an acquirer's design lead spots immediately on the first screen.
- **Acceptance:** axe/Lighthouse contrast check on RiskBadge, KpiCard delta, toasts and the FAB reports zero violations; every colored text token resolves to >=4.5:1 on its background and white-on-accent surfaces use --c-accent-fill (>=4.5:1 text / >=3:1 icon).
- **Technical notes:** Add Tailwind aliases success-strong/warn-strong/danger-strong mapped to the existing vars and swap `text-success`→`text-success-strong` etc. in the listed components; change `bg-accent` to `bg-[color:var(--c-accent-fill)]` on primitives.tsx:90. Keep bg-*-soft, dot fills and chart series on the base hues. Audit remaining `bg-accent`+white pairs.
- **References:** WCAG 2.2 SC 1.4.3 Contrast (Minimum); SC 1.4.11 Non-text Contrast; Material 3 'on-color' role pairing

### 13. Wire aria-activedescendant and combobox listbox association in Select/MultiSelect

- **Severity:** high · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/ui/Select.tsx:82-94,112-119; src/components/ui/MultiSelect.tsx:83-95,113-120
- **Current:** Trigger is `role="combobox" aria-expanded aria-haspopup="listbox"` but has no `aria-controls` pointing to the `<ul role="listbox">` (which has no `id`), and the keyboard `active` index drives only visual `bg-ink/5` — there is no `aria-activedescendant` and the options have no stable `id`. Focus stays on the trigger while arrowing.
- **Expected:** Give the `<ul>` an `id`, the trigger `aria-controls={listId}`, each `<li>`/option button an `id`, and set `aria-activedescendant={activeOptionId}` on the combobox so SR users hear the highlighted option as they arrow.
- **Root cause:** The component re-implements a listbox but only completed the visual half of the active-option contract; the ARIA active-descendant wiring was never added (consistent with the known Select gap, but MultiSelect shares it).
- **UX rationale:** Without active-descendant, a screen reader user pressing ArrowDown hears nothing change — they cannot perceive the highlighted candidate before pressing Enter.
- **Business impact:** These two replace native `<select>` across every form and filter; a non-conformant custom combobox is the single most common axe finding in SaaS DD and undermines the "device-independent dropdown" selling point.
- **Acceptance:** Arrowing through options updates `aria-activedescendant` to the option's id; axe-core "combobox" rules pass; tested with NVDA forms mode.
- **Technical notes:** Generate ids with `useId()`; set `aria-controls`/`aria-activedescendant`; the listbox itself shouldn't be the focus target (keep focus on trigger or search input).
- **References:** WCAG 4.1.2; ARIA Authoring Practices "Combobox with Listbox Popup"

### 14. Add JSON-LD structured data (Organization/SoftwareApplication/FAQPage) to index.html

- **Severity:** high · **Priority:** P1 · **Category:** Branding
- **Affected:** frontend/index.html:1-45 — all marketing pages
- **Current:** index.html ships OG/Twitter tags but contains zero `application/ld+json`. Grep for "schema.org" / "ld+json" across index.html and public/ returns nothing. The FAQ (LandingPage.tsx:493-529) and pricing have no machine-readable markup.
- **Expected:** A static `<script type="application/ld+json">` block with Organization (name, logo, sameAs Telegram), SoftwareApplication (offers from pricing), and FAQPage entities so Google can render rich results and AI/answer engines can cite Muddato.
- **Root cause:** Meta was hand-authored as OG only; no structured-data layer was ever added, and the SPA renders FAQ client-side where crawlers won't reliably parse it.
- **UX rationale:** Linear/Stripe/Notion all emit Organization + SoftwareApplication JSON-LD; it is table-stakes for a premium SaaS knowledge-panel and rich snippet.
- **Business impact:** In an acquisition SEO audit, missing structured data signals an immature growth/marketing function and forfeits free rich-result real estate in a low-competition local market.
- **Acceptance:** View-source on `/` shows valid JSON-LD passing Google Rich Results Test for Organization and FAQPage.
- **Technical notes:** Inline static JSON-LD in index.html `<head>`; FAQ entities can be duplicated from the COPY table in LandingPage.tsx.
- **References:** schema.org/SoftwareApplication, Google Rich Results guidelines

### 15. Render per-route meta titles/descriptions and hreflang instead of one static uz tag

- **Severity:** high · **Priority:** P1 · **Category:** Branding
- **Affected:** frontend/index.html:8-29 — all marketing routes; PublicShell
- **Current:** index.html hard-codes a single Uzbek `<title>` and description; `<html lang="uz">` is static. No per-route `<title>`/canonical updates and no `hreflang` alternate links. Social scrapers (which don't run JS) see the same uz landing copy for /ru/pricing, /ru/features, every legal page.
- **Expected:** Each route sets its own title/description/canonical (react-helmet-async or equivalent) and the uz/ru pair emits reciprocal `hreflang` alternates; `<html lang>` reflects the active locale.
- **Root cause:** It's a client-rendered SPA with meta authored once in index.html; no head-management library wires route-level metadata or locale.
- **UX rationale:** Sharing a /ru/pricing link in Telegram/Slack previews Uzbek landing copy — off-brand and confusing for Russian-speaking buyers, the larger urban segment.
- **Business impact:** Link previews are a primary distribution channel in Telegram-first markets; wrong-language, generic previews depress click-through on shared pricing/demo links.
- **Acceptance:** Sharing /ru/pricing yields a Russian title/description; each locale page exposes hreflang alternates verifiable in head.
- **Technical notes:** Add react-helmet-async; consider prerender (vite-plugin-ssr/prerender) so scrapers see route-specific tags.
- **References:** Google — Localized versions (hreflang); Open Graph protocol

### 16. Fix literal "{n}" placeholder in client.monthsLeft (broken interpolation)

- **Severity:** high · **Priority:** P1 · **Category:** Copy
- **Affected:** src/i18n/locales/uz.json:236 `"monthsLeft": "{n} oy qoldi"`; src/i18n/locales/ru.json:240 `"monthsLeft": "Осталось {n} мес."`; consumed at src/routes/client/PayoffPage.tsx:137
- **Current:** The value uses single-brace `{n}` but i18next interpolation requires `{{n}}` (every other key uses `{{n}}`). PayoffPage calls `t('client.monthsLeft', '{n} oy qoldi', { n: quote.months_left })`, so the customer literally sees "{n} oy qoldi" / "Осталось {n} мес." instead of the month count.
- **Expected:** `"{{n}} oy qoldi"` / `"Осталось {{n}} мес."` rendering e.g. "5 oy qoldi" / "Осталось 5 мес."
- **Root cause:** Typo — single braces instead of double; i18next leaves unknown `{n}` untouched.
- **UX rationale:** On the early-payoff screen (a money decision), the customer sees a broken placeholder, eroding trust precisely where confidence matters.
- **Business impact:** Visible broken-string defect on a customer-facing fintech payoff page; the kind of polish gap an acquirer's product review flags immediately.
- **Acceptance:** PayoffPage shows the real month count in both locales; grep confirms no remaining single-brace `{n}` in locale JSON.
- **Technical notes:** Change both keys to `{{n}}`. Also fix the default-value string passed at PayoffPage.tsx:137 (`'{n} oy qoldi'` → `'{{n}} oy qoldi'`). These are the only two `{n}` (vs `{{n}}`) offenders in the locale files.
- **References:** i18next interpolation; Nielsen #1 Visibility of system status / #9 error prevention

### 17. Unify the three divergent list/table renderers (RowCard vs custom ul vs card-ul) into one data-table primitive

- **Severity:** high · **Priority:** P1 · **Category:** Design System
- **Affected:** src/routes/platform/TenantsPage.tsx:115; src/routes/platform/UsersPage.tsx:88; src/routes/platform/CatalogPage.tsx:88 — all list screens
- **Current:** Three distinct list idioms coexist. Tenants/Payments/Admins/Plans/Promos/Ads/Referrals/Audit use `<RowCard>` in a `space-y-2` stack. UsersPage uses a bespoke `<ul className="divide-y">` with hand-rolled inline `Badge` (UsersPage.tsx:132) and its own pagination footer. CatalogPage uses yet a third `ItemList`/`Row` pair (CatalogPage.tsx:94) with `<ChevronRight>` affordance the RowCard pages lack.
- **Expected:** A single `DataTable`/list primitive shared by every platform list, giving consistent row height, hover, trailing-chevron affordance, badge component, and density.
- **Root cause:** Pages were authored independently; RowCard was retrofitted to most but Users and Catalog predate or diverge from it, and Users even re-implements Badge locally.
- **UX rationale:** Eight near-identical screens with three row paradigms means operators relearn affordances per page (is the row clickable? where's the date? is there a chevron?), and a maintainer fixing row behavior must touch three code paths.
- **Business impact:** Inconsistent list rendering is the single most visible "stitched-together" tell during a product-design DD walkthrough; it inflates the design-debt line item.
- **Acceptance:** All platform list pages render rows via one shared component; no page defines a local Badge or bespoke `<ul>` row markup.
- **Technical notes:** Promote RowCard (or a new DataRow) to accept the chevron + custom-badge slots Users/Catalog need; delete the inline Badge in UsersPage.tsx:132-138.
- **References:** Nielsen #4; design-system single-source-of-truth

### 18. Add a global command palette (Cmd-K) for navigation and quick actions

- **Severity:** high · **Priority:** P1 · **Category:** Enterprise
- **Affected:** app-wide (grep evidence: "cmd.?k|command.?palette|metaKey" → 0 matches; only field-level keydown in Select/MultiSelect/Modal/DatePicker)
- **Current:** No command palette exists. Navigation is exclusively via Sidebar/MobileBottomNav (router.tsx) and per-page buttons; there is no `metaKey`/`Cmd-K` handler anywhere in src.
- **Expected:** A `Cmd/Ctrl-K` palette that fuzzy-searches routes (per persona), entities (customers, installments, products), and verbs (Create customer, Record payment, Export report), with arrow-key navigation and Enter to execute.
- **Root cause:** Router and shells (PlatformShell/TenantShell/StaffShell/ClientShell in router.tsx) wire navigation only through static sidebar config in `_navConfig.ts`; no global keyboard listener is mounted in AppShell.
- **UX rationale:** Power users (owners/managers running dozens of installments/day) navigate far faster by keyboard than by hunting menus; it is the single most expected affordance in modern SaaS.
- **Business impact:** Linear/Notion/Stripe/Slack/Figma all ship Cmd-K; its absence is an immediate "feels dated" signal in a product demo to a $10B buyer and a flagged gap in feature-parity scoring.
- **Acceptance:** Pressing Cmd-K anywhere in the authenticated app opens a searchable palette; typing "pay" + Enter routes to record-payment; Esc closes; works on tenant, platform, staff personas.
- **Technical notes:** Add a `CommandPalette` mounted in AppShell, driven by a global keydown listener (respecting input focus); reuse `sidebarFor()` for route entries and a static action registry; consider `cmdk` (~5KB) or hand-roll with the existing focus-trap hook.
- **References:** Nielsen #7 (Flexibility & efficiency of use); Linear/Notion/Stripe command-menu pattern

### 19. Add multi-tenant/account switcher in the sidebar

- **Severity:** high · **Priority:** P1 · **Category:** Enterprise
- **Affected:** src/components/layout/Sidebar.tsx:84 (TenantContextCard), src/store/session.ts:9-14 (activeTenantId/setActiveTenant exist but unused for user-facing switching)
- **Current:** `TenantContextCard` renders the active tenant as a static badge; there is no dropdown to switch between memberships. `me.tenants` is an array and `setActiveTenant` exists in the store, but no UI lets a multi-tenant owner pick another. Switching is only an admin impersonation path (AppShell.tsx ImpersonationBanner).
- **Expected:** A clickable tenant switcher (like Slack workspace / Linear org switcher) listing the user's memberships, calling `setActiveTenant(id)` and re-routing to that tenant's home.
- **Root cause:** The shell treats `me.tenants[0]` as canonical (e.g. TenantShell.tsx:195 `me?.tenants?.[0]?.status`); the store supports multi-tenant but the view never surfaces it.
- **UX rationale:** Owners of multiple shops (a real Muddato persona — installment retail chains) are stranded on their first tenant with no in-app way to switch.
- **Business impact:** Multi-account switching is table-stakes for Slack/Notion/Shopify; its absence caps expansion revenue (one owner = many shops) and is flagged in enterprise procurement.
- **Acceptance:** An owner who belongs to 2 tenants sees both in a sidebar dropdown; selecting one switches all tenant queries and the URL persona context without a full reload.
- **Technical notes:** Build a `TenantSwitcher` in Sidebar using `me.tenants`, wire to `useSession().setActiveTenant`, then `navigate(personaHome('tenant', locale))`; ensure react-query keys include tenant id so caches don't bleed.
- **References:** Slack workspace switcher; Notion account switcher

### 20. Add sortable column headers to enterprise lists — no list offers user-controlled sort except Catalog brands

- **Severity:** high · **Priority:** P1 · **Category:** Enterprise
- **Affected:** src/routes/platform/TenantsPage.tsx:107; src/routes/platform/PaymentsPage.tsx:86; src/routes/platform/AdminsPage.tsx:58 — all list screens
- **Current:** Every list renders in server/insertion order with no sort control. The only sort anywhere is CatalogPage's BrandsTab A–Z/Z–A `<Select>` (CatalogPage.tsx:232). Tenants cannot be sorted by created date, balance, plan, or status; Payments cannot be sorted by amount or date; Plans cannot be sorted by price; Audit cannot be sorted at all (newest-first is implicit only).
- **Expected:** Clickable/sortable headers (or a sort control) on at least amount, date, name, and status across Tenants, Payments, Plans, Promos, Ads, Referrals, Audit.
- **Root cause:** The RowCard stack has no header row, so there is structurally nowhere to put a sort affordance; sorting was never designed in.
- **UX rationale:** Operators reconciling payments or triaging tenants by recency/value cannot do their core job without sort; they resort to Ctrl+F or scrolling. This is table-stakes for an admin console.
- **Business impact:** Lack of sort caps the console's usefulness at small data volumes; an acquirer scaling tenant count finds the tool unusable, lowering valuation of the operational tooling.
- **Acceptance:** At least Tenants and Payments expose a working sort by date and by amount/balance; sort state is visible.
- **Technical notes:** Introduce a header row in the shared table primitive with sort indicators; sort client-side over the already-fetched `items` (volumes are small per TenantsPage limit:200).
- **References:** Material 3 data tables; Nielsen #7 Flexibility & efficiency

### 21. Provide a real self-serve balance top-up instead of redirecting to a Telegram support handle

- **Severity:** high · **Priority:** P1 · **Category:** Enterprise
- **Affected:** frontend/src/routes/tenant/BillingPage.tsx:58-62, 288-295 — Billing
- **Current:** On `402 insufficient_balance`, the plan-change error tells the owner to "Balansni to'ldirish uchun @MuddatoSupport bilan bog'laning" (contact support on Telegram) and offers a TopUp modal. The whole upgrade path can dead-end at a human support handle rather than a payment.
- **Expected:** The insufficient-balance state routes straight into a working top-up/checkout flow that adds funds and then auto-retries the plan change, with no human-in-the-loop for a routine self-service action.
- **Root cause:** Plan changes settle from a prepaid balance (per commit history) but the failure copy points at a manual Telegram contact, implying top-up may not be fully automated end-to-end.
- **UX rationale:** Forcing a merchant to message support to pay you is the antithesis of self-serve SaaS billing and inserts hours of latency into a revenue event.
- **Business impact:** Self-serve expansion revenue is a core SaaS valuation driver; a billing flow that funnels upgrades to a Telegram operator caps net-revenue-retention and is a direct hit to the acquisition multiple.
- **Acceptance:** An owner with zero balance can upgrade Lite→Pro entirely in-app: top up, the plan change auto-retries and succeeds, with no instruction to contact support.
- **Technical notes:** Wire the TopUpModal to a real payment provider and, on success, re-invoke `confirmChange`; remove the @MuddatoSupport fallback from the default copy.
- **References:** SaaS self-serve billing best practice; Nielsen #3 (User control & freedom)

### 22. Standardize pagination — most lists have none, Users has a custom one, Tenants/Audit truncate

- **Severity:** high · **Priority:** P1 · **Category:** Enterprise
- **Affected:** src/routes/platform/UsersPage.tsx:112-126; src/routes/platform/AuditPage.tsx:24,85; src/routes/platform/PaymentsPage.tsx:86 — list screens
- **Current:** Three incompatible strategies: UsersPage implements offset paging with custom prev/next buttons (UsersPage.tsx:112); Audit fetches `limit: 200` and just shows "{shown} of {total}" with no way to see records past 200 (AuditPage.tsx:24,58); Payments and Promos/Ads/Referrals fetch everything with no paging at all. There is no shared pager, no page-size control, and no "load more" anywhere except Users.
- **Expected:** One shared pagination component (page size + next/prev or infinite) applied consistently; Audit especially must let operators reach records older than the most recent 200.
- **Root cause:** Each page solved data volume ad hoc; no pagination primitive exists.
- **UX rationale:** Audit is a compliance surface — being unable to page past the newest 200 events means historical investigations are impossible from the UI. Inconsistent paging UI across sibling pages confuses operators.
- **Business impact:** An audit log you cannot page through fails security/compliance review during DD; inconsistent paging signals unfinished product surface.
- **Acceptance:** Audit can navigate to events beyond the first 200; all paged lists share one pager component and page-size affordance.
- **Technical notes:** Extract Users' pager into a shared `<Pager>` and wire Audit/Payments to offset params; add page-size selector.
- **References:** Material 3 pagination; Nielsen #7

### 23. Clarify and guard the dual-link Admin invite flows — two overlapping ways to grant platform admin with different UIs

- **Severity:** high · **Priority:** P1 · **Category:** IA/Navigation
- **Affected:** src/routes/platform/_modals/InviteAdminModal.tsx; src/routes/platform/_modals/AdminInviteLinkModal.tsx; src/routes/platform/AdminsPage.tsx:38 — Admins
- **Current:** Two parallel admin-granting modals exist with divergent UX: `InviteAdminModal` adds an admin directly by raw numeric Telegram ID (InviteAdminModal.tsx:46, placeholder "6780402470") with *no confirmation* even for `super_admin`; `AdminInviteLinkModal` mints a role-scoped single-use link and *does* show a super-admin warning (AdminInviteLinkModal.tsx:88). AdminsPage only wires the link modal (`setLinkOpen`), so the by-ID modal appears orphaned/unreachable from the page yet still ships. Granting super-admin via the by-ID path has weaker safeguards than the link path.
- **Expected:** One canonical admin-invite entry; if the by-ID flow is retained it must carry the same super-admin warning/confirmation as the link flow, and dead/unreferenced flows should be removed.
- **Root cause:** Two invite mechanisms were built in succession; the older `InviteAdminModal` was left in the tree without page wiring or parity safeguards.
- **UX rationale:** Two ways to perform the same privileged action, with inconsistent guard rails, confuses operators and creates a least-safe path.
- **Business impact:** Privilege-escalation UX with uneven safeguards is a security/governance red flag in DD; orphaned privileged code is attack surface.
- **Acceptance:** There is one reachable admin-invite flow, and any path that can grant super_admin shows the same explicit warning/confirm.
- **Technical notes:** Either delete InviteAdminModal or merge its by-ID option into AdminInviteLinkModal; add the super-admin confirm to any retained direct-grant path.
- **References:** Nielsen #4; OWASP least-privilege UX

### 24. Rename TenantDetailDrawer or render it as an actual side drawer to match its name and entity-management weight

- **Severity:** high · **Priority:** P1 · **Category:** IA/Navigation
- **Affected:** src/routes/platform/_modals/TenantDetailDrawer.tsx:103 — Tenants → tenant detail
- **Current:** The file/export is named `TenantDetailDrawer` and the parent imports it as a drawer, but it renders `<Modal open={!!tenant} ... size="lg">` — a centered/bottom-sheet dialog, identical to every other DetailModal. It packs the heaviest interaction surface in the console (enter-dashboard, top-up, plan select, status select, overrides launcher, owner-link generation, delete) into a centered modal.
- **Expected:** Either a true right-side persistent drawer (so the operator keeps the tenant list visible for context and rapid row-to-row triage) or, at minimum, a name that matches the pattern. Mixed "drawer" naming on a modal misleads maintainers and breaks the one-detail-pattern contract documented in DetailModal.tsx.
- **Root cause:** Component was built on the shared `Modal` primitive but never converted to the FilterDrawer-style `<aside>` slide-in; the name is a vestige.
- **UX rationale:** A centered modal forces full context loss between tenants; for the most-used cross-tenant triage surface, a drawer that preserves the underlying list is the standard enterprise pattern (Stripe, Linear, Vercel tenant/customer panels).
- **Business impact:** Tenant management is the core of an acquirer's operational value; an inconsistent, context-destroying detail surface signals immature IA and raises post-acquisition rework cost.
- **Acceptance:** Opening a tenant either slides in a right-anchored panel leaving the list visible, or the component is renamed to TenantDetailModal; no component named "Drawer" renders a centered Modal.
- **Technical notes:** Reuse FilterDrawer's `<aside className="...justify-end">` shell + useFocusTrap; or rename export + import + filename.
- **References:** Nielsen #4 Consistency & standards; Material 3 side sheets

### 25. Surface the orphaned client Privacy/data-rights page in the customer navigation

- **Severity:** high · **Priority:** P1 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/_navConfig.ts:62-65 — Client nav; route /Users/muxammad/Projects/Muddato/frontend/src/routes/router.tsx:265 — /me/privacy
- **Current:** `const CLIENT: Item[] = [ {key:'home',...slug:'home'}, {key:'profile',...slug:'profile'} ]` — only two tabs. The `ClientPrivacyPage` (data export + erasure-request) is routed at `path="privacy"` but has no nav entry and no in-app link except its own API calls; the only navigations found are `nav('/me/my')` from WelcomePage. There is no link from Profile or anywhere to `/me/privacy`.
- **Expected:** Add a discoverable entry to the customer's Privacy page (e.g. a row on ProfilePage or a nav/More item), so data-subject rights are reachable without typing a URL.
- **Root cause:** The privacy route was added (commits 4be55ea/0afa3fb) but never wired into `CLIENT` nav or the Profile screen.
- **UX rationale:** Self-service data export and erasure are legally meaningful surfaces; a feature users cannot find effectively does not exist (discoverability heuristic).
- **Business impact:** A GDPR-style data-rights page that is unreachable from the UI is a compliance-posture red flag in diligence, and wasted build effort.
- **Acceptance:** A logged-in customer can reach `/me/privacy` by tapping a visible control (no manual URL entry); the path is covered by a nav or Profile link.
- **Technical notes:** Either add a `privacy` item to `CLIENT` (surfaced via the bottom-nav "More"/Profile), or add a "Maxfiylik / Mening ma'lumotlarim" row on ProfilePage linking to `/${locale}/me/privacy`.
- **References:** Nielsen #6 (recognition over recall), feature discoverability

### 26. Active bottom-nav tab uses text-accent (#e07347 ≈3.0:1) for its 11px label and icon — fails WCAG AA

- **Severity:** high · **Priority:** P1 · **Category:** Mobile
- **Affected:** frontend/src/components/layout/MobileBottomNav.tsx:73 (active label `text-accent`) and :80 (active icon chip `bg-[color:var(--c-accent-soft)] text-accent`)
- **Current:** The active tab's label is 11px (line 72: `text-[11px] font-medium`) and colored `text-accent`. `--c-accent` is `#e07347` (globals.css:20), which is ~3.0:1 on the white/surface bar — below the 4.5:1 needed for normal-size text. The active icon is also `text-accent` sitting on `--c-accent-soft` (`rgba(224,115,71,0.12)`, a faint orange tint), an even weaker pairing. This is the persistent wayfinding control on every top-level mobile page.
- **Expected:** Active tab label and icon use `text-[color:var(--c-accent-strong)]` (`#9a4a23`), which globals.css:28 itself documents as `5.48:1` on accent-soft, while keeping the accent-soft chip background. This passes WCAG 2.2 SC 1.4.3 and reads clearly as 'active' at 11px.
- **Root cause:** The active state was styled with raw brand orange (`text-accent`) for visual match without a contrast pass; the `-strong` token that the design system already defines for 'colored text on a -soft tint' was not applied. Notably `Badge.tsx:9` already does the correct pairing (`bg-[color:var(--c-accent-soft)] text-[color:var(--c-accent-strong)]`), so the bottom nav is inconsistent with the system's own remedy.
- **UX rationale:** The bottom nav is the primary mobile wayfinding control (platform/tenant personas route 12 pages each through it per the component's own comment at lines 28-32). A low-contrast active indicator weakens the 'where am I' orientation that the active state exists to provide — the one element users must read at a glance fails to stand out.
- **Business impact:** Mobile is the dominant surface (Telegram mini-app, per the alwaysShow mini-app frame note at lines 23-25). A washed-out active tab reads as low quality versus Revolut-class fintech apps and fails accessibility AA on the most-seen control, exposing the product to accessibility-compliance and trust risk.
- **Acceptance:** Active tab label and icon both compute ≥4.5:1 against their backgrounds and remain visibly distinct from the inactive `text-muted` tabs at 11px on a mid-range phone. Token `--c-accent-strong` is used rather than a new hardcoded color.
- **Technical notes:** Replace `text-accent` on line 73 (active branch of the label's cn) and inside line 80's active branch with `text-[color:var(--c-accent-strong)]`; keep the `bg-[color:var(--c-accent-soft)]` chip background. No new token needed — `--c-accent-strong` already exists (globals.css:28) and is used by Badge.tsx.
- **References:** WCAG 2.2 SC 1.4.3 Contrast (Minimum); Apple HIG — Tab Bars; Material 3 — Navigation bar (active indicator/label legibility)

### 27. Sticky Pay CTA can collide with the keyboard while editing the amount

- **Severity:** high · **Priority:** P1 · **Category:** Mobile
- **Affected:** PayPage.tsx:343-346 — sticky pay bar; useKeyboardOpen.ts:10-26; MobileBottomNav.tsx:54-62
- **Current:** The sticky CTA is positioned `bottom: calc(64px + env(safe-area-inset-bottom))` — a fixed 64px offset that assumes the bottom nav is always there. But on a `:id/pay` subpage the nav returns `null` (MobileBottomNav.tsx:54 `if (isSubpage) return null`) and is also hidden when the keyboard opens (`keyboardOpen && 'hidden'`). So the bar reserves 64px of empty space for a nav that isn't rendered, and when the numeric keypad is up the CTA does not lift above it.
- **Expected:** The sticky CTA sits flush above the safe-area on subpages (no phantom 64px), and rises above the soft keyboard so "Hozir to'lash" stays tappable while the amount field is focused.
- **Root cause:** The CTA hardcodes the nav height instead of reading actual layout; it has no awareness of `useKeyboardOpen` or `visualViewport` offset, unlike the nav which does.
- **UX rationale:** On the highest-intent screen, a primary action that's either floating over a gap or buried under the keyboard forces an extra dismiss-keyboard tap — friction precisely where drop-off is most costly.
- **Business impact:** Payment-screen friction is the most conversion-sensitive surface in a fintech product; a misaligned CTA here is the kind of detail acquirers probe in a live walkthrough.
- **Acceptance:** On /pay as a subpage, no empty band below the CTA; with the keypad open and the amount field focused, the full CTA remains visible and tappable.
- **Technical notes:** 
- **References:** Apple HIG (keyboard layout adjustment), Material 3 (bottom app bar / IME insets)

### 28. Wire Telegram MainButton + haptics into the Pay/Receipt/Payoff CTAs

- **Severity:** high · **Priority:** P1 · **Category:** Mobile
- **Affected:** src/lib/telegram.ts:28-30 (SDK surface) — consumed nowhere; PayPage.tsx:342-355, ReceiptUploadPage.tsx:202-209, PayoffPage.tsx:166-173
- **Current:** The TelegramWebApp type declares `HapticFeedback`, `MainButton`, `BackButton`, but `grep` across all of src/ finds zero call sites — every primary action is a custom in-DOM `<button>` (e.g. PayPage `bg-ink ... rounded-pill py-3.5`), and no `impactOccurred`/`notificationOccurred` fires on payment success/failure.
- **Expected:** Money-moving CTAs ("Hozir to'lash", "Chekni yuborish", "Hammasini hozir to'lash") render via `WebApp.MainButton` (docked, theme-synced, OS-native progress spinner) where available, and confirmation states (approved/rejected, receipt sent) fire `HapticFeedback.notificationOccurred('success'|'error')`. The hardware Back gesture maps to `BackButton`.
- **Root cause:** The pages were built as a generic responsive web app; the Telegram native chrome was typed but never integrated, so the Mini-App renders as a website-in-a-frame.
- **UX rationale:** Telegram users expect the MainButton convention; a docked native button is always thumb-reachable and immune to the keyboard/safe-area juggling the code does manually. Haptics on a payment outcome are the strongest "it worked" signal on mobile.
- **Business impact:** In an acquisition review, a Mini-App that ignores the host platform's primary affordance reads as a thin web wrapper, not a native-grade product — directly lowers the perceived engineering bar.
- **Acceptance:** Inside Telegram, the pay action appears as the docked MainButton with a working busy state; a successful payment triggers a success haptic; the device Back button navigates within the flow.
- **Technical notes:** Add a `useMainButton(text, onClick, {busy})` hook gated on `getTelegramWebApp()`, fall back to the existing in-DOM button on web; call `HapticFeedback` in the status-transition effects.
- **References:** Telegram Mini Apps — MainButton/BackButton/HapticFeedback; Apple HIG Feedback (haptics)

### 29. Introduce optimistic UI on high-frequency mutations instead of invalidate-and-wait

- **Severity:** high · **Priority:** P1 · **Category:** Performance
- **Affected:** src/lib/mutations.ts (every mutation; e.g. useApprovePayment:622, useRecordTenantPayment:610, useUpdateCustomer:373, useDeleteCustomer:382)
- **Current:** All ~60 mutations use `onSuccess`/`onSettled: () => qc.invalidateQueries(...)` with no `onMutate` optimistic cache write. There is no `useMutation({ onMutate, onError rollback })` anywhere in the file.
- **Expected:** Optimistic cache updates via `onMutate` (snapshot → patch → rollback on error) for at least delete, status-toggle, approve/reject, and profile edit, so the UI reflects the change instantly and reconciles on settle.
- **Root cause:** The codebase standardized on invalidate-only; combined with `retry:false` + a network round-trip, every action shows a stale row until the refetch completes.
- **UX rationale:** On a Telegram webview over mobile data, the invalidate→refetch gap is perceptibly laggy; approving a payment or deleting a customer should feel instant.
- **Business impact:** Snappy, optimistic interactions are a core differentiator buyers benchmark against Linear/Superhuman; the current "click, wait, list redraws" loop reads as a slow legacy app.
- **Acceptance:** Deleting a customer removes the row immediately and restores it with a toast if the server 500s; approving a payment flips the badge with no visible refetch flash.
- **Technical notes:** Add `onMutate`/`onError` rollback to the hot mutations; keep `invalidateQueries` in `onSettled` for eventual consistency. DeleteCustomer/DeleteProduct already use `onSettled` — good base to extend.
- **References:** TanStack Query "Optimistic Updates"; Nielsen #1 (Visibility of system status)

### 30. Paginate Payments and Installments server-side instead of fetching all rows

- **Severity:** high · **Priority:** P1 · **Category:** Performance
- **Affected:** frontend/src/lib/queries.ts:538-544, 517-523; frontend/src/routes/tenant/PaymentsPage.tsx:30-49 — Payments / Installments
- **Current:** `useTenantPayments()` calls `GET /tenant/payments` with no `limit`/`offset`; `useTenantInstallments()` likewise. PaymentsPage renders every returned row in one `<ul>` (line 133-147) with no pagination at all. CustomersPage caps at `limit: 200` (CustomersPage.tsx:44) and date-filters client-side.
- **Expected:** Both endpoints accept `limit`/`offset` (or cursor) and the UI paginates the same way DataTable already does (pageSize 25). The Payments queue should page or virtualize; Installments should not load the full contract book to filter four status tabs client-side.
- **Root cause:** Status/date/sort refinement is done entirely in `useMemo` over the full in-memory array (PaymentsPage.tsx:44-49, InstallmentsPage.tsx:102-115), so the page must hold every row.
- **UX rationale:** For an established shop with thousands of payments/contracts, the initial fetch and the per-keystroke client filter degrade to multi-hundred-ms jank, and the unpaginated Payments `<ul>` becomes an unbounded scroll.
- **Business impact:** Unbounded list fetches are the classic SaaS scaling cliff; an acquirer's technical DD will flag that the busiest operator screens don't paginate, implying rework before the product can serve larger merchants.
- **Acceptance:** With 5,000 seeded payments, the Payments page first paint loads ≤1 page of rows; status filter switches issue a server request, not a full re-scan; memory footprint stays flat as the dataset grows.
- **Technical notes:** Add pagination params to both hooks; move `status`/`q` filtering server-side; render Payments through `DataTable` (which already paginates) or a virtualized list.
- **References:** Material 3 Data tables (pagination); web.dev "Virtualize large lists"

### 31. Replace client-side fetch-all + slice with server pagination and list virtualization

- **Severity:** high · **Priority:** P1 · **Category:** Performance
- **Affected:** src/components/ui/DataTable.tsx:44-94 (in-memory sort + `sorted.slice(start,...)`), src/routes/platform/TenantsPage.tsx:37 (`limit: 200`), src/routes/tenant/InstallmentsPage.tsx:102 (`rows.filter(...).slice()`); no virtualization lib (grep "react-window|react-virtual|virtuoso" → 0)
- **Current:** List pages request a hard `limit: 200` and DataTable sorts/paginates entirely in memory; status/date filtering on InstallmentsPage runs client-side over the full set. No row virtualization exists.
- **Expected:** Server-driven pagination (limit/offset already supported on some endpoints) with `placeholderData: keepPreviousData`, and windowed rendering for any list that can exceed a few hundred rows.
- **Root cause:** DataTable was built as a pure client component; pages pass the whole array, so a tenant with >200 customers silently truncates and large sets render every DOM node.
- **UX rationale:** A growing installment retailer will exceed 200 active contracts; the page then both hides data and janks on scroll/sort.
- **Business impact:** Data-loss-by-truncation and scroll jank are hard blockers in a bank/retail-chain pilot; due-diligence load-testing will surface this immediately.
- **Acceptance:** A tenant with 5,000 customers paginates server-side with stable scroll, no truncation, and <16ms frame on sort; page changes keep the previous page visible (no blank flash).
- **Technical notes:** Thread `limit/offset` from DataTable into the query (TanStack `keepPreviousData`), add `@tanstack/react-virtual` for the row list, and move sort to the server for paginated sets.
- **References:** web.dev "Virtualize large lists"; TanStack Query keepPreviousData

### 32. Ship robots.txt and a sitemap.xml for the marketing routes

- **Severity:** high · **Priority:** P1 · **Category:** Performance
- **Affected:** frontend/public/ — site-wide (no robots/sitemap present)
- **Current:** `find` for robots*/sitemap* in frontend/ returns nothing. public/ contains only _headers, _redirects, favicon.svg, hero-dashboard.png. index.html has `<meta name="robots" content="index, follow">` but no canonical sitemap and no crawl directives file.
- **Expected:** public/robots.txt (allowing crawl, pointing to sitemap) and public/sitemap.xml enumerating /uz and /ru variants of landing, features, pricing, roadmap, careers, contact, demo, and legal pages.
- **Root cause:** Static SEO assets were never generated; the SPA fallback in _redirects serves index.html for everything, so unlisted routes are invisible to crawlers that don't execute JS-driven internal links.
- **UX rationale:** Without a sitemap, deep marketing/legal routes (e.g. /uz/refund, /ru/features) rely on crawler JS execution to be discovered, which is unreliable.
- **Business impact:** Poor organic discoverability of pricing/feature pages directly caps inbound trial signups — the core acquisition lever for a self-serve SaaS.
- **Acceptance:** GET /robots.txt and /sitemap.xml return 200 with valid content; sitemap lists all locale-paired public routes.
- **Technical notes:** Generate sitemap.xml at build from the route table; drop robots.txt in public/.
- **References:** Google Search Central — Sitemaps; sitemaps.org

### 33. Reuse of one hero-dashboard.png across all 5 Product Tour tabs breaks the tour's promise

- **Severity:** high · **Priority:** P1 · **Category:** UI/Visual
- **Affected:** frontend/src/routes/marketing/LandingPage.tsx:213-222 — Product Tour
- **Current:** Every tab (overview/customers/installments/payments/broadcasts) renders the identical image: `<img src="/hero-dashboard.png" alt={tCopy(lng, \`tour.${tab}.title\`)} …>`. Clicking a tab changes the heading/body text but the screenshot never changes.
- **Expected:** Each tab shows a distinct screenshot of that actual screen, so the tour visually demonstrates the product surface it describes.
- **Root cause:** A single asset was wired into the tabbed component as a placeholder and never replaced with per-tab captures.
- **UX rationale:** A "product tour" where the visual is static while labels claim five different screens reads as fake/mocked — the opposite of the trust a tour should build.
- **Business impact:** In diligence, a non-functional product tour suggests the screenshots may not reflect a real product; it undercuts the credibility of the entire landing.
- **Acceptance:** Switching tabs swaps to a unique image per tab; alt text matches the depicted screen.
- **Technical notes:** Add 5 captured PNGs (or a keyed map) and select by `tab`; lazy-load non-active images.
- **References:** Nielsen — Match between system and the real world

### 34. Add a confirm step or success toast before/after committing a financial contract in InstallmentModal

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** InstallmentModal.tsx:338-346 — Terms step / submit
- **Current:** On the final (4th) step the primary button reads `t('common.save')` and `onSubmit` immediately calls `create.mutateAsync(payload)` then `onClose()`. Success is silent — the modal just closes; only a soft `overage.extra_message` produces a `toast.info`. There is no success confirmation for the normal path and no review/confirm gate before a multi-million-so'm contract is written.
- **Expected:** After a successful create, fire a `toast.success` ("Shartnoma yaratildi · {contract_no}") and ideally surface the generated MDD-YYYY-NNNNNN contract number. Optionally show a lightweight read-only summary (customer, total, monthly, months) as a confirm gate before commit.
- **Root cause:** The happy path in the `try` block calls `onClose()` with no feedback; only the overage branch toasts.
- **UX rationale:** Closing with no confirmation leaves the owner unsure the contract saved (Nielsen #1 visibility of system status). For an irreversible money action this is the moment users most need reassurance and the contract reference.
- **Business impact:** Owners re-submitting "to be sure" create duplicate contracts; silent success erodes trust in a core revenue workflow that an acquirer will scrutinize as the product's primary value path.
- **Acceptance:** Creating a contract shows a success toast containing the contract number; no duplicate is created on a single confirmed submit.
- **Technical notes:** Read the created contract's `contract_no` from the mutation response and pass to `toast.success`; mirror the existing overage toast pattern.
- **References:** Nielsen #1 (Visibility of system status), HIG Feedback

### 35. Add a search box to the Payments approval queue

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** frontend/src/routes/tenant/PaymentsPage.tsx:96-105 — Payments
- **Current:** The toolbar is only `<FilterButton …/>` plus a conditional "Approve all" button. There is no `SearchInput`; the component never imports one. Payments are matched solely by status + date preset over `allRows` filtered client-side.
- **Expected:** A debounced search box (by customer name / method / amount) sitting left of the filter button, consistent with Customers, Installments and Products, so an owner reconciling a specific customer's receipt can find it in one keystroke instead of scrolling.
- **Root cause:** `useTenantPayments()` (queries.ts:538) takes no `q` param and the page renders a raw `<ul>` with no text-filter state.
- **UX rationale:** Payment verification is the owner's highest-frequency money task; locating "Aziz's 500k receipt" by eyeballing a chronological list is O(n) scanning. Every other transactional list here already has search, so its absence is an inconsistency users will trip on.
- **Business impact:** The approval queue is the core monetization loop (receipt → approve → ledger). Slow lookup here directly throttles cash reconciliation throughput — a red flag for an acquirer assessing operational scalability past a few dozen daily payments.
- **Acceptance:** Typing a customer name in the Payments toolbar filters the list to matching rows within 250ms; clearing restores the full list; works on mobile and desktop.
- **Technical notes:** Add `search`/`debouncedSearch` state mirroring CustomersPage:32-37, filter `rows` on `customer_name`/`method`/`amount`, and render `<SearchInput className="flex-1">` before `<FilterButton>`.
- **References:** Nielsen #7 (Flexibility/efficiency); Nielsen #4 (Consistency & standards)

### 36. Add an explicit confirmation step before initiating a real payment

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** PayPage.tsx:110-135, 347-354 — onInitiate; PayoffPage.tsx:58-78 — onPay
- **Current:** Tapping "Hozir to'lash" calls `onInitiate` which immediately POSTs `/me/payments/initiate` and opens the provider checkout — there is no "You are about to pay X to Y" confirmation. By contrast, the destructive erasure flow DOES gate behind `confirmDialog` (PrivacyPage.tsx:35). The only guard is `useSubmitGuard` against double-taps.
- **Expected:** A lightweight confirm sheet showing amount + method + shop before money moves online, matching the friction the app already applies to erasure. Cash/receipt path can stay frictionless since no money moves yet.
- **Root cause:** The flow optimizes for fewest taps; the irreversible-action confirmation pattern used elsewhere wasn't applied to the actual money path.
- **UX rationale:** Initiating a Click/Payme charge is a higher-stakes, harder-to-reverse action than requesting data erasure, yet it has less confirmation. Users editing a free-text amount can fat-finger an extra digit (clamped only to `remaining`).
- **Business impact:** "No confirm before charging" is a classic finding in payment UX audits and a chargeback/dispute risk; showing deliberate guardrails raises trust during diligence.
- **Acceptance:** Selecting an online method and tapping pay shows a confirm with the exact amount, method label, and tenant name; only on confirm does the initiate POST fire.
- **Technical notes:** 
- **References:** Nielsen Heuristic #5 (Error prevention), NN/g Confirmation Dialogs

### 37. Add isError handling to all six TenantReportsPage cards so a failed fetch never reads as "no data"

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/tenant/ReportsPage.tsx:158-298 — Owner Reports
- **Current:** Every card branches only on `isLoading` then empty: e.g. cashflow `cashflow.isLoading ? loading : series.length === 0 ? "Maʼlumot yo'q" : chart`; the top KPIs render `margin.data?.revenue ?? 0`. No card checks `aging.isError`/`cashflow.isError`/`staff.isError`/`products.isError`/`ltv.isError`/`margin.isError`.
- **Expected:** On a query error each card shows a distinct error+retry state (reuse `<ListError onRetry={q.refetch} />`), and the 4 KPI tiles show a dash/error rather than a hard `0`, so a 500/timeout is never mistaken for a genuinely empty business.
- **Root cause:** The page hand-rolls its loading/empty rendering instead of routing through `DataTable`/`ListError`, and the `?? 0` fallbacks collapse error and empty into the same visual.
- **UX rationale:** A revenue/margin report silently showing 0 on a backend error is worse than showing nothing — an owner may believe sales collapsed and act on it. The codebase already created `ListError` for exactly this (#157) but Reports predates/ignores it.
- **Business impact:** Financial reporting that misrepresents a transient outage as "zero revenue" undermines trust in the analytics — a headline feature in due diligence.
- **Acceptance:** With the reports API forced to 500, each of the 6 cards renders an error message with a working "Qayta urinish" button and the KPI tiles do not display `0`.
- **Technical notes:** Add `q.isError` branches before the empty check in each card; thread `q.refetch` into `ListError`; guard KPI values with `margin.isError ? '—' : (margin.data?.revenue ?? 0)`.
- **References:** Nielsen #1 (visibility of system status), #9 (help users recognize/recover from errors)

### 38. Add loading skeleton and error states to BillingPage so a plan-selection page never shows fabricated 0-balance data

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/tenant/BillingPage.tsx:44-128 — Tenant Billing
- **Current:** `const b = billing.data;` then `money(topupInfo.data?.balance ?? 0)`, `b?.active_installments ?? '—'`, `PLAN_NAME[b?.plan_code ?? 'trial']`, and invoices `invoices.data && invoices.data.length > 0 ? table : "Hozircha hisob-faktura yo'q."`. No `billing.isLoading`, `billing.isError`, `invoices.isError`, `topupInfo.isError`, or `plans.isError` anywhere (census: LOAD=0 ERR=0 SKEL=0).
- **Expected:** Show a skeleton for the plan/usage/balance cards while loading, and an error+retry card if `billing`/`topupInfo` fail, instead of rendering "Trial / 0 balance / no invoices" as if confirmed.
- **Root cause:** All four queries are consumed through optional chaining with literal fallbacks; there is no state machine for pending/error.
- **UX rationale:** This is the page where a user commits money (picks a paid plan, tops up). Showing a phantom "0 so'm balance" or "Trial" during a slow/failed load can drive a wrong purchase or a needless top-up.
- **Business impact:** Mis-rendered billing state on the monetization surface is a direct revenue-integrity risk an acquirer will flag.
- **Acceptance:** With billing/topup endpoints throttled then failed, the page shows skeletons then an error+retry; the balance never renders "0 so'm" from an errored query.
- **Technical notes:** Gate the three summary cards + balance behind `billing.isLoading`/`topupInfo.isLoading` skeletons; render `<ErrorCard onRetry={billing.refetch} />` on `billing.isError`; treat `invoices.isError` distinctly from the empty case.
- **References:** Nielsen #1 (visibility of system status)

### 39. Give CustomerModal an unsaved-changes guard like InstallmentModal

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** CustomerModal.tsx:112-114 — Modal onClose
- **Current:** `CustomerModal` passes `onClose={onClose}` directly to `Modal`, with no dirty-check. A user who fills out full name, phone, passport, JSHSHIR, income, address, notes and then hits Esc / backdrop / X / Cancel loses everything with no confirmation. InstallmentModal has a full `requestClose` guard (lines 256-268); CustomerModal does not.
- **Expected:** Mirror InstallmentModal's dirty-signature guard — compare current form against the baseline captured on open and prompt via `confirmDialog` before discarding a dirty form.
- **Root cause:** No baseline/draft-signature comparison or `confirmDialog` is wired; `onClose` is raw.
- **UX rationale:** Loss of multi-field data on accidental dismiss is a top-severity form anti-pattern (Nielsen #3/#5).
- **Business impact:** Re-entering a customer's full passport/JSHSHIR details after an accidental close is a major friction point that an acquirer's UX audit will flag as inconsistent quality across modals.
- **Acceptance:** Editing any field in CustomerModal then pressing Esc shows a discard confirmation; an untouched form closes immediately.
- **Technical notes:** Extract InstallmentModal's draft-signature pattern into a reusable hook and apply to CustomerModal, ProductModal, TopUpModal.
- **References:** Nielsen #3, #5

### 40. Handle the error state on StaffTodayPage worklist so a failed fetch does not tell a clerk "nothing to collect today"

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/staff/TodayPage.tsx:28-83 — Staff Today (collections worklist)
- **Current:** `const worklist = (installmentsQ.data?.items ?? []).filter(...)`; render is `installmentsQ.isLoading && loading; !isLoading && worklist.length === 0 && "Bugun yig'ish kerak shartnoma yo'q"`. No `installmentsQ.isError`/`payments.isError`/`todayQ.isError` branch (census ERR=0); KPIs use `s?.received_today ?? 0`.
- **Expected:** On `installmentsQ.isError`, show an explicit error+retry in the worklist card (not the empty "no contracts to collect" message), and surface an error on the KPI hero rather than `0 so'm`.
- **Root cause:** The worklist is derived from `data?.items ?? []`, so an error and an empty result produce the identical empty-state UI.
- **UX rationale:** This is the clerk's primary action queue. "No contracts to collect" on a network error would make a clerk skip real, due/overdue collections — a money-loss and customer-impact bug.
- **Business impact:** Operational reliability of the front-line collections flow is core to the product's value; silently hiding the worklist on error is a serious defect.
- **Acceptance:** With `/tenant/installments` forced to error, the worklist card shows an error with a retry control, not the empty-state copy.
- **Technical notes:** Add `if (installmentsQ.isError) { error card }` before the empty check; guard the received/pending KPIs with the query's error state.
- **References:** Nielsen #1, #9

### 41. Move client-only date and sort refinements onto the server to avoid misleading partial results

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** frontend/src/routes/tenant/CustomersPage.tsx:43-53 — Customers
- **Current:** Customers fetches `limit: 200` then applies the date preset client-side: `rows = serverRows.filter((c) => matchesDatePreset(c.created_at, datePreset))` (line 50-52). A comment concedes "backend has no date param yet" (line 49). The 200-row cap is silent.
- **Expected:** The status, search, and date-window filters all resolve server-side and the count shown is the true match count, not "matches within the first 200 rows."
- **Root cause:** The date filter and the 200 cap operate on a truncated page, so "Last 30 days" can hide a customer created 30 days ago who happens to sit at position 201 in the unfiltered set.
- **UX rationale:** A filter that silently operates on a subset violates the user's mental model that filters search everything; an operator who can't find a recently-added customer will distrust the whole list.
- **Business impact:** Silent truncation of a customer directory is a correctness bug masquerading as a UX choice — exactly the kind of latent data-integrity issue that erodes acquirer confidence in the data layer.
- **Acceptance:** With 300 customers all created in the last 7 days, selecting the "7 kun" preset returns all 300, and the header count matches; no cap is hit.
- **Technical notes:** Add `created_from`/`created_to` params to `GET /tenant/customers`; pass the preset window; drop the client `matchesDatePreset` filter and the `limit: 200`.
- **References:** Nielsen #1 (Visibility of system status); WCAG-adjacent data-accuracy

### 42. Stop Enter key from submitting the entire contract while typing in Terms-step fields

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** InstallmentModal.tsx:405,370 — form onSubmit / goNext
- **Current:** `<form onSubmit={(e) => { e.preventDefault(); goNext(); }}>` wraps all steps, and `goNext` does `if (step < STEP_COUNT - 1) setStep(s+1); else void onSubmit()`. On the Terms step (step 3), pressing Enter inside the months / interest / markup / notes inputs triggers `goNext()` → `onSubmit()`, committing the contract.
- **Expected:** Enter inside a field on the final step should not commit the contract. Either gate the form-submit on a deliberate primary-button press, or scope the implicit-submit so Enter only advances on non-final steps and never fires the irreversible create.
- **Root cause:** A single `<form>` spans the wizard and its `onSubmit` is bound to `goNext`, which becomes "create contract" on the last step; number/text inputs implicitly submit forms on Enter.
- **UX rationale:** Implicit submit is desirable for advancing a step but dangerous when the same gesture commits money. The user has no warning that Enter == "create".
- **Business impact:** Accidental contract creation from a stray Enter keystroke produces erroneous financial records and support load; a red flag in QA due-diligence of a fintech flow.
- **Acceptance:** With focus in any Terms-step input, pressing Enter does not call `create.mutateAsync`; contract is created only via explicit button click.
- **Technical notes:** Make the form's `onSubmit` advance steps only (`if (step < STEP_COUNT-1) goNext()`), and require an explicit click on the Save button for the final commit; or add `onKeyDown` Enter-guard on the Terms section.
- **References:** HIG (preventing destructive accidental actions), Material 3 dialogs

### 43. Surface empty/error states on Promos page — isError falls through to the empty card

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** src/routes/platform/PromosPage.tsx:58-65 — Promos list
- **Current:** PromosPage branches only `q.isLoading ? Skeleton : rows.length === 0 ? EmptyCard : list`. There is no `q.isError` branch, so a failed promos fetch renders the "Hech qanday promo-kod yo'q" empty state — the same error-as-empty anti-pattern already flagged for PlatformUsers/Broadcasts, here on Promos. Every sibling (Ads, Referrals, Admins) imports and uses `ErrorCard`; Promos imports it nowhere.
- **Expected:** A failed fetch shows `<ErrorCard onRetry={() => q.refetch()} />`, not the "no promos exist" message.
- **Root cause:** The error branch was omitted when the page was written; ErrorCard was never imported.
- **UX rationale:** Telling an operator "no promo codes exist" when the API is down can cause them to recreate codes that already exist, producing duplicates/conflicts.
- **Business impact:** Error-masquerading-as-empty is a recurring defect class across this codebase; its presence on yet another page strengthens the "states not handled" DD finding.
- **Acceptance:** Simulating a 500 on the promos endpoint shows an error card with retry, not the empty state.
- **Technical notes:** Add `q.isError ? <ErrorCard onRetry={() => q.refetch()} /> :` between the loading and empty branches, mirroring AdsPage.tsx:55.
- **References:** Nielsen #9 Help users recognize/recover from errors

### 44. Surface the Record-Payment action without forcing a drill-in to the contract detail

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** frontend/src/routes/tenant/InstallmentsPage.tsx:231-264, 380-383, 492-528 — Installments
- **Current:** To record a payment the operator must: tap a row → wait for `useTenantInstallmentDetail` to load → scroll past schedule/items/history/guarantors → tap "To'lov qayd etish" (line 524) → the form expands inline → fill amount/method/receipt → submit. That is 4+ interactions and a network round-trip before the form even appears.
- **Expected:** A one-tap "Record payment" affordance on each active/overdue row (or a primary action in the detail header), pre-filled to the monthly amount, so the single most common money task is reachable in ~2 taps.
- **Root cause:** The list rows carry no inline actions (`onRowClick` only opens detail); the record-payment form is nested two levels deep inside `InstallmentDetailModal` → `RecordPaymentSection`, which itself starts collapsed.
- **UX rationale:** "Record this month's payment" is the daily bread of an installment shop. Burying it behind a detail fetch plus a collapsed accordion multiplies interaction cost on the highest-frequency action.
- **Business impact:** Interaction cost on the core collection workflow is the product's central value metric; a clunky path here is what an acquirer's "time-to-core-task" benchmark will penalize versus competitors.
- **Acceptance:** From the Installments list, an owner can record a monthly payment on an active contract in ≤2 taps with the amount pre-filled; the action is discoverable without opening the full detail modal.
- **Technical notes:** Add a trailing quick-action button on RowCard/DataTable rows for active/overdue statuses that opens a lightweight record-payment sheet; reuse `RecordPaymentSection` logic decoupled from the detail fetch.
- **References:** Nielsen #7 (Flexibility & efficiency); Fitts's Law (target proximity)

### 45. TodayPage worklist and recent-payments lists have no error state, only silent emptiness

- **Severity:** high · **Priority:** P1 · **Category:** UX
- **Affected:** frontend/src/routes/staff/TodayPage.tsx:80-83, 115-118 — Today
- **Current:** The worklist and recent sections only branch on `isLoading` and `length === 0`. There is no `isError` handling: `(installmentsQ.data?.items ?? [])` and `payments.data?.items.slice(0,5) ?? []` mean a failed fetch renders the "nothing to collect today" empty state — indistinguishable from a real empty day.
- **Expected:** On query error, show a retry affordance (the app already has `<ListError onRetry>` used in CustomersPage/PaymentsPage/SalesPage), not a falsely reassuring empty message.
- **Root cause:** TodayPage was built with only loading/empty branches; the shared ListError component used elsewhere was never wired in here.
- **UX rationale:** For a clerk, "no contracts due today" when the API actually failed means missed collections — a false-negative with direct financial consequence.
- **Business impact:** A daily-driver screen that hides failures as "all clear" risks real revenue leakage and is a red flag for operational reliability in diligence.
- **Acceptance:** Simulating a 500 on installments/payments shows an error+retry state on Today, not the empty-day copy.
- **Technical notes:** Add `installmentsQ.isError`/`payments.isError` branches rendering `<ListError onRetry={() => q.refetch()} />`.
- **References:** Nielsen — Help users recognize/recover from errors

## MEDIUM (85)


### 46. Active bottom-nav and More-sheet use orange text/tint that fails AA on small labels

- **Severity:** medium · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/layout/MobileBottomNav.tsx:71-86,159-164
- **Current:** The active tab label uses `text-accent` (raw `--c-accent` #e07347) at `text-[11px]` (line 72-73), and the active icon chip is `bg-[color:var(--c-accent-soft)] text-accent`. The codebase already defines `--c-accent-strong` (#9a4a23, 5.48:1) precisely for "small TEXT on accent-soft", but the nav uses the non-AA `--c-accent` for 11px text. The More-sheet inactive icons also use `text-accent` on `--c-accent-soft`.
- **Expected:** Active nav label/icon text should use `--c-accent-strong` (or ink) so the 11px label meets 4.5:1; the soft tint chip can stay as background.
- **Root cause:** The `-strong` AA token was added for badges but the nav was not migrated to it, so it still paints raw accent on tiny text.
- **UX rationale:** The primary navigation label is the most-read 11px text in the mobile app; #e07347 on cream is ~3.0:1, below AA, so the active tab is hard to read for low-vision users in sunlight (the Telegram mini-app's main context).
- **Business impact:** The team already solved this with `-strong` tokens elsewhere; leaving the nav non-compliant is an inconsistency reviewers will cite, and mobile is the dominant usage surface.
- **Acceptance:** Active nav label text measures ≥4.5:1 against its background; uses `--c-accent-strong` or ink.
- **Technical notes:** 
- **References:** WCAG 1.4.3 Contrast (Minimum)

### 47. Confirm interactive targets meet the 24px minimum (SC 2.5.8)

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/routes/client/PayPage.tsx:166 & 252 (back btn `text-[12px]`), 292-299 (quick-pick pills `px-3 py-1.5 text-[12px]`); feedback.tsx:109-115 (toast close `p-0.5` on a 14px icon); AppShell ImpersonationBanner exit `px-3 py-1`
- **Current:** Several controls render well under 24×24 CSS px: the toast close button is a 14px icon with `p-0.5` (~17px), and multiple PayPage/banner pills use `py-1`/`py-1.5` with 12px text giving ~26-28px height but cramped hit areas with no spacing exception guaranteed.
- **Expected:** Each pointer target is at least 24×24 CSS px (or has 24px spacing to neighbors) per the AA minimum; ideally 44px on the customer-facing payment flow.
- **Root cause:** Compact mobile styling with sub-minimum padding on icon-only and pill controls.
- **UX rationale:** On the PayPage (a customer about to move money) and the toast dismiss, small targets cause mis-taps; motor-impaired users are most affected.
- **Business impact:** SC 2.5.8 (Level AA, new in 2.2) — increasingly checked in 2.2-era audits. (Sub-44px is noted as already-known; this finding scopes the stricter-AA 24px line specifically on the toast-close and PayPage pills with code anchors.)
- **Acceptance:** Measured hit areas of the toast close, PayPage back/quick-pick/pay controls, and banner exit are ≥24×24 px (or spacing exception met); verified via devtools box model.
- **Technical notes:** Bump icon-only buttons to `p-2`/min-w/h 24-44px; ensure pill `py` plus line-height yields ≥24px; the toast close especially needs a larger padded hit area.
- **References:** WCAG 2.2 SC 2.5.8 Target Size (Minimum) (AA)

### 48. DataTable clickable rows expose no visible focus indicator on mobile and no row semantics

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/components/ui/DataTable.tsx:126-162
- **Current:** Clickable rows are `<li role="button" tabIndex={0}>` with `focus-visible:ring-2 focus-visible:ring-ink/20` only inside the `md:` desktop class string, so on mobile the focusable row has no focus ring. The list is a plain `<ul>`/`<li>` with `role="button"` rows — there's no `role="table"/"row"/"cell"` or row-count semantics, so SR users get a list of buttons with concatenated cell text.
- **Expected:** Provide a focus-visible ring at all breakpoints; expose proper table semantics (or at least `aria-rowcount`/`aria-label` per row built from the key column) so a row is announced meaningfully, not as one run-on string.
- **Root cause:** The focus-ring utility was placed in the desktop-only branch of the className, and the responsive "cards on mobile, table on desktop" pattern dropped tabular ARIA entirely.
- **UX rationale:** Mobile keyboard/switch-access users can't see which row is focused; SR users hear "Aliyev Vali active success 1 200 000 button" with no field context.
- **Business impact:** The table is the workhorse of every admin page; weak row a11y/focus undercuts the accessibility posture an enterprise buyer audits first.
- **Acceptance:** Focused row shows a visible ring on mobile; rows announce structured content or a labelled summary.
- **Technical notes:** 
- **References:** WCAG 2.4.7 Focus Visible; 1.3.1 Info & Relationships

### 49. Gate scroll-behavior:smooth and animations behind prefers-reduced-motion

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/styles/globals.css:50 (`html { scroll-behavior: smooth; }`); feedback.tsx:99 (`animate-in slide-in-from-top`); PayPage/Login `animate-spin`; grep `prefers-reduced-motion` = 0 hits
- **Current:** `html { scroll-behavior: smooth; }` is unconditional, toasts use `animate-in slide-in-from-top`, and spinners/`animate-pulse` run app-wide with no `@media (prefers-reduced-motion: reduce)` override anywhere in globals.css.
- **Expected:** A reduced-motion media block disables smooth scrolling and slide/pulse animations (reducing to instant/opacity) for users who request it.
- **Root cause:** No reduced-motion baseline stylesheet; the noted "reduced-motion baseline" is absent in CSS.
- **UX rationale:** Vestibular-sensitive users can be made nauseous by smooth scroll-to-top and sliding toasts, especially inside the full-screen Telegram Mini-App.
- **Business impact:** SC 2.3.3 (Level AAA) / motion best-practice; cheap to fix and commonly flagged. (Note: listed as already-known baseline — included here only with concrete code anchors for the fix.)
- **Acceptance:** With OS "Reduce motion" on, scroll jumps instantly and toasts/transitions appear without slide; spinners may remain or switch to a static indicator.
- **Technical notes:** Add `@media (prefers-reduced-motion: reduce){ html{scroll-behavior:auto} *,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important} }` to globals.css.
- **References:** WCAG 2.2 SC 2.3.3 Animation from Interactions (AAA)

### 50. Give Select/MultiSelect/DatePicker/TimePicker/EmojiPicker popovers a focus trap and focus return

- **Severity:** medium · **Priority:** P1 · **Category:** Accessibility
- **Affected:** src/components/ui/Select.tsx:45-55; src/components/ui/MultiSelect.tsx:39-47; src/components/ui/DatePicker.tsx:43-53; src/components/ui/TimePicker.tsx:24-31; src/components/ui/EmojiPicker.tsx:90-102
- **Current:** Each dropdown manages its own `useEffect` for mousedown-outside + (sometimes) Esc, but none use the existing `useFocusTrap` hook (src/hooks/useFocusTrap.ts) that FilterDrawer/Modal adopted. TimePicker doesn't even handle Esc. On close, focus is not returned to the trigger; while open, Tab escapes the popover.
- **Expected:** Reuse a shared open-popover primitive (or `useFocusTrap`) so all five get identical Esc-to-close, scroll-context behavior, and focus-return to the trigger; TimePicker gains Esc.
- **Root cause:** Each popover predates the shared hook and re-implements a partial subset of its behavior, so they drifted apart (TimePicker missing Esc is the clearest symptom).
- **UX rationale:** Inconsistent dismissal (some Esc, one not) and lost focus-on-close break the muscle memory of keyboard users and violate the design-system principle of one behavior per interaction.
- **Business impact:** Five hand-rolled popover lifecycles are maintenance debt and a per-component a11y regression surface — exactly the kind of duplicated logic that lowers an engineering-quality score in DD.
- **Acceptance:** Esc closes all five and returns focus to the trigger; a shared hook/primitive backs them; no popover-specific outside-click effect remains duplicated.
- **Technical notes:** 
- **References:** Nielsen Consistency & Standards; WCAG 2.4.3 Focus Order

### 51. Icon-only controls fall below the 44/48 comfortable touch target on a touch product (toast close is also near the 24px floor)

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/components/ui/DataTable.tsx:172,181 (pagination prev/next, h-8 w-8 = 32px); src/components/ui/Modal.tsx:96-102 (close, h-9 w-9 = 36px); src/components/ui/FilterDrawer.tsx:45-47 (close, h-9 w-9 = 36px); src/components/mobile/primitives.tsx:80 (back, h-9 w-9 = 36px); src/components/ui/IconBtn.tsx:14 (h-10 w-10 = 40px); src/lib/feedback.tsx:109-116 (toast close, X size 14 + p-0.5 ≈ 22px).
- **Current:** Several icon-only controls render at 32-40px. They clear the WCAG 2.2 SC 2.5.8 24px minimum (except the toast close at ~22px, which is below it), but they fall short of the Apple HIG 44pt and Material 3 48dp comfortable targets on a touch-first product. The mobile create FAB (primitives.tsx:90) is correctly 44px (h-11 w-11) and is fine.
- **Expected:** On coarse pointers icon-only buttons render >=44x44 (e.g. `min-h-11 min-w-11` or an expanded `before:absolute before:-inset-2` hit area); the toast close gets at least a 24x24 effective hit area to clear SC 2.5.8.
- **Root cause:** Sizes were tuned for dense desktop toolbars (IconBtn comment) and reused unchanged on mobile; no `@media (pointer:coarse)` upsize exists, and the toast close was sized to its glyph.
- **UX rationale:** Sub-44px targets cause mis-taps on phones, especially the close/back/pagination controls that gate task completion; the toast close being under the legal floor compounds it.
- **Business impact:** Touch-target shortfalls are flagged by automated a11y audits and enterprise/app-store reviewers; mis-taps on a financial app erode trust. The toast close is the one hard SC 2.5.8 violation; the rest are platform-guidance polish.
- **Acceptance:** On pointer:coarse, the listed icon-only buttons present a >=44x44 effective hit area; the toast close clears the 24x24 SC 2.5.8 floor; axe reports no target-size violations.
- **Technical notes:** Add a `pointer:coarse` size bump (or shared expanded hit-area pseudo-element) to IconBtn and the raw icon buttons; enlarge the toast close hit area at feedback.tsx:113. Standardize via a shared IconButton primitive.
- **References:** WCAG 2.2 SC 2.5.8 Target Size (Minimum) — 24px floor; Apple HIG 44pt; Material 3 48dp

### 52. Mark "Down payment" required (or enforce min-down inline) instead of only failing at submit in InstallmentModal

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** InstallmentModal.tsx:682-685, 308-315 — Terms step down payment
- **Current:** The down-payment `Field` has no `required` prop, so no `*` is shown. A min-down rule (`downTooLow`) exists and only renders an `error` once violated, while the actual hard block (`setStep(3); setErr(...errDownTooLow)`) happens at submit. `months` is marked `required` but `down` — which is functionally mandatory when `minDownPct > 0` — is not.
- **Expected:** When `minDownPct > 0`, mark the field required with the threshold visible up-front in the hint (e.g. "Kamida 1 200 000 so'm — 10%"), and surface `downTooLow` as a live error the moment it's violated rather than waiting for submit.
- **Root cause:** The `required`/`error` props on the `Field` are conditionally driven only by `downTooLow` post-edit; the hint omits the minimum when `minDownPct > 0` (`hint={minDownPct > 0 ? undefined : currency}`).
- **UX rationale:** Required affordance and constraints should be visible before the user acts, not discovered on rejection (Nielsen #5 error prevention; WCAG 3.3.2 labels/instructions).
- **Business impact:** Owners hit a late "minimum down" error after filling the whole form, abandoning or mis-pricing contracts — friction on the core money flow.
- **Acceptance:** With a tenant min-down configured, the down field shows `*` and the minimum amount in its hint on first render of the Terms step.
- **Technical notes:** 
- **References:** WCAG 2.2 SC 3.3.2, Nielsen #5

### 53. ProgressBar/SegmentProgress and dial primitives lack ARIA progressbar semantics

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/components/ui/ProgressBar.tsx:4-35 (SegmentProgress, LinearProgress); src/components/mobile/primitives.tsx:141-191 (ProgressRing, SegmentBar)
- **Current:** All four render purely visual fills (`<span style={{width: pct%}}>`, SVG arcs, filled cells) with no `role="progressbar"`, `aria-valuenow/min/max`, or text alternative. `ProgressRing` shows "paid/total" only as styled text inside an SVG container; SR users get nothing.
- **Expected:** Add `role="progressbar" aria-valuenow={paid} aria-valuemin={0} aria-valuemax={total} aria-valuetext="3 of 12 paid"` (localized) to each, or an `aria-label` summarizing the ratio.
- **Root cause:** These were authored as decorative chart-like fills; the semantic layer was never added.
- **UX rationale:** Installment progress is the central data point on customer/installment cards; conveying "3 of 12 paid" only through colored cells excludes SR users from the most important number on the screen.
- **Business impact:** A fintech-adjacent product where payment progress is invisible to assistive tech fails domain-specific accessibility expectations; trivially fixable but currently absent across four primitives.
- **Acceptance:** Each progress primitive exposes valuenow/valuetext; VoiceOver announces the paid/total ratio.
- **Technical notes:** 
- **References:** WCAG 1.1.1; ARIA progressbar role

### 54. Route async/toast status messages through aria-live where missing

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/routes/auth/LoginPage.tsx:164-177 & 100-114 (error block); src/routes/client/PayPage.tsx:189-247 (phase banners) and 306 (`methodsErr`)
- **Current:** Toasts in feedback.tsx correctly use `role={error?'alert':'status'}`, but ad-hoc status surfaces do not: LoginPage's error `<div>` and the PayPage "paying / paid / failed / pending" phase banners and `methodsErr` render as plain divs with no `role="status"`/`aria-live`, so async state changes (login failed, payment approved, methods failed to load) are silent.
- **Expected:** Each async status/feedback region that appears or changes without a focus move carries `role="status"` (polite) or `role="alert"` (errors) so SR users are notified.
- **Root cause:** Live-region usage is inconsistent — centralized in toasts but not in page-level conditional status blocks.
- **UX rationale:** A blind customer waiting on the PayPage poll never hears "To'lov qabul qilindi" / "To'lov amalga oshmadi"; a login failure is announced to sighted users only.
- **Business impact:** SC 4.1.3 (Level AA) gap on the payment and auth happy/sad paths — the highest-stakes screens for a customer fintech.
- **Acceptance:** When the PayPage transitions to paid/failed/pending, an SR announces the new status without user action; LoginPage error is announced as an alert; methodsErr is announced.
- **Technical notes:** Add `role="status"` (or `alert` for failure) + `aria-live` to the PayPage phase wrappers (lines 169, 195, 216, 235), the LoginPage error div (165), and `methodsErr` (306). Prefer a single persistent live region per page over toggling regions in/out.
- **References:** WCAG 2.2 SC 4.1.3 Status Messages (AA)

### 55. Surface inline field-level validation errors instead of a single bottom-of-form banner in ProductModal

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** ProductModal.tsx:118-141,290-294 — onSubmit validation + error banner
- **Current:** All product validation (missing catalog model, missing name, price ≤ 0, required custom field empty, IMEI non-digits, IMEI too long) sets a single `err` string rendered in one banner at the bottom (line 290). The offending field is not highlighted and may be scrolled out of view; `Field` supports an `error` prop and `inputErrCls` exists but is unused here.
- **Expected:** Route each validation failure to the specific `Field`'s `error` slot (and apply `inputErrCls`) so the message sits under the offending control and the input is visibly marked, with focus moved to the first error.
- **Root cause:** Validation writes to a shared `err` state and renders one banner; the per-field `error`/`inputErrCls` plumbing is not used despite existing.
- **UX rationale:** Errors should be adjacent to their cause and programmatically associated (WCAG 3.3.1 error identification, 3.3.3 suggestions); a far-away banner forces the user to hunt for the field.
- **Business impact:** Catalog/IMEI data-entry errors are common; poor error targeting slows product onboarding, the prerequisite for selling.
- **Acceptance:** Submitting with an IMEI containing letters highlights that specific field with the message beneath it and moves focus to it.
- **Technical notes:** Track an `errors: Record<fieldKey,string>` map; pass to each `Field error=...`; apply `inputErrCls` to the input; focus the first errored control.
- **References:** WCAG 2.2 SC 3.3.1, 3.3.3

### 56. Verify 320px reflow / 400% zoom on the platform 3-column catalog and wide tables

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/routes/platform/CatalogPage.tsx (categories/brands/models columns; platformCatalog.selectCategory "Chap tomondan…"/"в средней колонке"); DataTable usage across platform pages; reports.bestOnDesktop / import.bestOnDesktop strings
- **Current:** The platform catalog copy hard-codes a spatial 3-pane layout ("Chap tomondan kategoriyani tanlang" / "Выберите бренд в средней колонке"), and reports/import explicitly tell users they're "best on desktop", implying the layout does not reflow to a single 320px column.
- **Expected:** At 320px width / 400% zoom, content reflows to a single column with no horizontal scrolling (data tables may scroll horizontally as the permitted exception, but the 3-pane catalog must stack).
- **Root cause:** Desktop-oriented multi-column layouts without a verified single-column fallback; copy assumes left/middle columns always exist.
- **UX rationale:** Low-vision users at high zoom and small-viewport users lose the brand/model panes if they don't stack, and the "select in the middle column" hint becomes meaningless.
- **Business impact:** SC 1.4.10 (Level AA) is a frequent audit failure on admin consoles; the "left/middle column" copy is itself a localization smell signaling non-reflowed UI.
- **Acceptance:** At 320 CSS px and at 400% zoom, every authenticated page shows content in one column with no 2-D scrolling except data tables; the catalog panes stack and the spatial hints still make sense (or are reworded).
- **Technical notes:** Test CatalogPage and DataTable-heavy pages at 320px/400%; stack the catalog panes responsively; reword `platformCatalog.selectCategory`/`selectBrand` to be layout-agnostic.
- **References:** WCAG 2.2 SC 1.4.10 Reflow (AA)

### 57. prefers-reduced-motion is honored only by one local splash rule that merely slows the spinner; no global baseline

- **Severity:** medium · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/components/ui/LoadingSplash.tsx:57-59 (only reduced-motion rule — slows the spin to 4s but keeps it infinite); src/components/ui/Skeleton.tsx:6 (animate-pulse, ungated); ~74 `animate-pulse|spin|in|bounce` usages app-wide (Button.tsx:50, RiskBadge.tsx:47, feedback.tsx:99 toast slide-in, etc.); no `prefers-reduced-motion` rule in src/styles/globals.css (confirmed absent).
- **Current:** The app animates skeleton pulses, spinners, toast slide-ins and a fullscreen splash. The single `@media (prefers-reduced-motion: reduce)` handler only changes the splash spin from 1.6s to 4s — it never stops motion, and nothing else respects the OS preference.
- **Expected:** A global `@media (prefers-reduced-motion: reduce)` baseline in globals.css reduces/stops non-essential animation, and the splash stops (or near-stops) spinning rather than spinning slower.
- **Root cause:** Motion was added per-component via Tailwind `animate-*` utilities and one inline keyframe; no global reduced-motion baseline was ever established.
- **UX rationale:** Continuous spinners and slide-ins can trigger vestibular discomfort or migraine; users who set the OS preference reasonably expect motion to actually stop, and a rule that only slows it reads as disregarding the setting.
- **Business impact:** SC 2.3.3 is an expected item on enterprise a11y checklists; a visible motion preference being ignored is an easy negative in design DD.
- **Acceptance:** With OS 'reduce motion' on, no element animates continuously (spinners static or near-static, no slide-in/pulse loops); axe/manual review confirms compliance.
- **Technical notes:** Add to globals.css: `@media (prefers-reduced-motion: reduce){ *,::before,::after{ animation-duration:.01ms!important; animation-iteration-count:1!important; transition-duration:.01ms!important } }` with allowances for essential progress; stop the splash animation rather than slowing it (LoadingSplash.tsx:58).
- **References:** WCAG 2.2 SC 2.3.3 Animation from Interactions; CSS prefers-reduced-motion media feature

### 58. Eliminate the dual-CTA ambiguity between "Demo boshlash" (header) and "Sinab koʻrish/Signup" (hero)

- **Severity:** medium · **Priority:** P2 · **Category:** Conversion
- **Affected:** frontend/src/components/marketing/PublicLayout.tsx:86-91; LandingPage.tsx:61-70 — header vs hero CTA
- **Current:** The persistent header CTA routes to `/${lng}/demo` ("Demo boshlash"), while the hero primary routes to `/${lng}/signup` ("Demoni sinab ko‘rish" → ArrowRight) and the hero secondary ("Savdo bilan bog‘lanish") also routes to `/demo`. So "try the demo" appears as both a header→/demo and a hero→/signup, and "talk to sales" actually opens the same demo form.
- **Expected:** One unambiguous primary conversion path. Either header and hero both point to /signup for self-serve trial, with /demo reserved for the assisted/contact flow, and "Savdo bilan bog'lanish" pointing to /contact.
- **Root cause:** /demo (assisted trial intent) and /signup (self-serve trial) were added at different times; CTAs were wired independently without consolidating the funnel.
- **UX rationale:** Two differently-labeled buttons leading to two different trial mechanisms — plus "contact sales" that isn't contact — creates decision friction and mislabeled intent.
- **Business impact:** A muddled primary-CTA hierarchy diffuses conversion and complicates funnel attribution that an acquirer will want to see clean.
- **Acceptance:** Header and hero primary share one trial destination; "talk to sales" routes to /contact; labels match their targets.
- **Technical notes:** Decide /signup vs /demo as the single trial entry; repoint header CTA and hero secondary accordingly.
- **References:** CXL — one primary CTA per view; Nielsen — Consistency and standards

### 59. Shorten the 4-step business-trial wizard or defer non-essential questions

- **Severity:** medium · **Priority:** P2 · **Category:** Conversion
- **Affected:** WelcomePage.tsx:178-205 — STEPS=4 (name, type, plan, how-found)
- **Current:** Starting a free demo requires 4 sequential screens, two of which collect data that benefits the vendor, not the user: plan interest (step 2, explicitly "Hozir tanlash shart emas") and "how did you find us" (step 3, "Bu bizga yaxshilanishga yordam beradi"). Only name (step 0) is truly required to provision; `submit` already tolerates the rest as `undefined`.
- **Expected:** Provision the trial after the minimal required input (name, optionally type), and collect plan-interest / attribution post-activation or as an optional skippable step, so time-to-value is one or two taps.
- **Root cause:** Marketing/analytics fields were placed inline in the activation funnel as mandatory `canNext` gates rather than deferred.
- **UX rationale:** Every pre-activation question that doesn't unblock the user adds drop-off; an admittedly-optional "how did you find us" gating the demo start is friction with negative user value.
- **Business impact:** Onboarding completion is the headline funnel metric in a SaaS acquisition; a 4-step gate in front of a free trial measurably depresses activation and is an easy red flag for a growth-minded buyer.
- **Acceptance:** A new owner can reach the provisioned tenant overview after ≤2 required steps; attribution/plan questions are skippable or post-activation.
- **Technical notes:** 
- **References:** NN/g Onboarding & Form-length, Hick's Law

### 60. Show the selected trial plan and trial terms on the Signup screen

- **Severity:** medium · **Priority:** P2 · **Category:** Conversion
- **Affected:** frontend/src/routes/auth/SignupPage.tsx:96-128 — Signup
- **Current:** Signup reads `params.get('plan')` and renders only a thin line `Tanlangan tarif: <b>{planParam}</b>` showing the raw plan code (e.g. "pro"), with no price, no "14 kun bepul / karta kerak emas" reassurance on the form side, and no handling when plan is absent.
- **Expected:** Resolve the plan code to its human name/price (usePublicPlans), and restate the trial promise ("14 kun bepul · karta talab qilinmaydi") near the CTA as the landing does.
- **Root cause:** The plan param is echoed verbatim without joining to the plans catalog; trial reassurance lives only in the left brand panel (hidden on mobile via `lg:flex`).
- **UX rationale:** On mobile the brand panel is hidden, so the right column is the entire experience — yet it omits the price and the no-card promise that drive the decision.
- **Business impact:** The final step before account creation is where reassurance pays off most; a raw code and missing terms suppress completion, especially on mobile.
- **Acceptance:** Arriving with ?plan=pro shows "Pro — {price} so'm/oy" and the trial reassurance; mobile view includes the no-card line.
- **Technical notes:** Look up plan via usePublicPlans; render name+price; duplicate the hero socialProof chips into the form column for mobile.
- **References:** Stripe Checkout — restate plan/terms before commit

### 61. Strengthen the auth trust layer — terms/privacy consent and data-safety reassurance at sign-in

- **Severity:** medium · **Priority:** P2 · **Category:** Conversion
- **Affected:** frontend/src/routes/auth/LoginPage.tsx:143-200, SignupPage.tsx:130-168 — Login/Signup
- **Current:** Login shows only a Telegram button + a support link; Signup captures a business name then redirects to Telegram. Neither references the Terms/Privacy/Refund pages, shows any "your data stays yours" reassurance, or a checkbox/consent line — though DemoPage.tsx and the privacy policy make these claims prominently.
- **Expected:** A trust line under the CTA ("Davom etish bilan Shartlar va Maxfiylikka rozisiz" with links) plus a short reassurance ("Karta kerak emas · Ma'lumotlaringiz sizniki") matching the landing's social-proof chips.
- **Root cause:** The auth screens were built as minimal OIDC launchers and never inherited the marketing pages' trust framing.
- **UX rationale:** A financial tool asking to connect Telegram with no legal/data context at the moment of commitment increases hesitation and abandonment.
- **Business impact:** Trust signals at the auth boundary measurably lift signup completion; their absence is a conversion and compliance gap acquirers note.
- **Acceptance:** Login and Signup display linked Terms/Privacy consent text and at least one data-ownership reassurance near the CTA.
- **Technical notes:** Add a small consent/reassurance block referencing /uz/terms, /uz/privacy; reuse the green-check chip style from the hero.
- **References:** Baymard — Trust & security at signup; WCAG-adjacent clarity of consent

### 62. Add ICU plural categories for Uzbek count strings

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** uz.json:344 `installments.subtitle "{{count}} ta bo'lib to'lash"`, :261 customers.subtitle, :444 tenantOverview.subtitle, :41 common.countItems; consumed with `{ count }` at InstallmentsPage.tsx:168, CustomersPage.tsx:165, OverviewPage.tsx:75
- **Current:** These keys are passed i18next `count` but exist only as a single flat form with no `_one`/`_other` variants (unlike `time.minutes_one/_other` which are correctly split). Uzbek's classifier "ta" form is acceptable singular/plural, but the pattern is inconsistent and several other count strings (e.g. broadcasts.subtitle, staffPayments.subtitle) would read awkwardly without plural handling.
- **Expected:** Count-bearing keys define `_one`/`_other` (and for RU, `_few`/`_many`) so grammar is correct for 1, 2-4, 21, etc.
- **Root cause:** ICU plural variants were added for the `time` namespace but not propagated to the many `{{count}}` subtitle/count keys.
- **UX rationale:** RU especially is wrong: `installments.subtitle "{{count}} рассрочек"` is locked to genitive-plural and reads incorrectly for 1 ("1 рассрочек") and 21 ("21 рассрочек").
- **Business impact:** Grammatically wrong counts across every list header signal low localization quality to Russian-speaking buyers/regulators in the target market.
- **Acceptance:** Counts of 1, 2, 5, 21 render grammatically in both locales for installments/customers/payments/broadcasts subtitles; verified with i18next pluralization.
- **Technical notes:** Split the `{{count}}` subtitle/count keys into `_one/_other` (uz) and `_one/_few/_many/_other` (ru). Audit all `t(key,{count})` call sites for matching keys.
- **References:** CLDR plural rules; i18next pluralization; ru already uses _few/_many in `time.*`

### 63. Audit detail and Risk-network tiles need human-readable labels, not raw enums/IDs reflected from data

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** src/routes/platform/AuditPage.tsx:90,104-110; src/routes/platform/OverviewPage.tsx:222-225 — Audit / Overview risk
- **Current:** Beyond the already-known UUID issue, the audit row title renders the raw machine action string (`a.action`, e.g. "tenant.status_change") in monospace as the primary label (AuditPage.tsx:90), with no friendly translation; the filter even exposes these as category prefixes "tenant.*". The risk-severity chips on Overview render `t(\`platformRisk.severity.${sev}\`, sev)` falling back to the raw key (OverviewPage.tsx:224). Operators read internal taxonomy instead of plain language.
- **Expected:** Audit actions render a localized human label (with the raw action available in detail), and severity chips always resolve to translated terms.
- **Root cause:** Action strings are surfaced verbatim as the primary UI label rather than mapped to copy.
- **UX rationale:** An audit log whose primary column is `entity.verb_snake_case` is engineer-facing, not operator-facing; it slows comprehension during incident review.
- **Business impact:** A compliance/audit surface that reads like log lines undermines the "ready for non-technical operators" story in DD.
- **Acceptance:** Audit rows show a readable action phrase in the active locale; severity chips never show raw keys.
- **Technical notes:** Build an action→label i18n map (with category groupings) and translate at render; ensure `platformRisk.severity.*` keys exist for all severities.
- **References:** Nielsen #2 Match real world; audit-log UX

### 64. Fix mixed-script "taxмин" in billing.suggestCompare (Latin+Cyrillic)

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** src/i18n/locales/uz.json:854 `"suggestCompare": "Hozirgi taxмин: {{cur}} → {{plan}}: {{price}}"`
- **Current:** The Uzbek (Latin) value contains the Cyrillic substring "мин": "tax**мин**" — the word "taxmin" (estimate) is half Latin "tax" + half Cyrillic "мин".
- **Expected:** `"Hozirgi taxmin: {{cur}} → {{plan}}: {{price}}"` (all-Latin "taxmin").
- **Root cause:** Keyboard/IME slip mixing Cyrillic glyphs into a Latin Uzbek string; identical Cyrillic/Latin glyphs make it visually invisible.
- **UX rationale:** Mixed-script words break copy-paste, search, screen-reader pronunciation, and look unprofessional to native readers; also a known homoglyph/spoofing smell.
- **Business impact:** On the billing/upgrade comparison line — a conversion-critical surface; the defect is in the ALREADY-KNOWN list and is anchored here at the exact line for the fix.
- **Acceptance:** The string contains only Latin characters; a Unicode-script-mixing lint over uz.json reports zero mixed-script words.
- **Technical notes:** Replace the Cyrillic "мин" with Latin "min". Add a CI check that flags Cyrillic codepoints in uz.json values (and Latin letters inside ru.json word-internally) to catch future homoglyph slips.
- **References:** Localization QA; Unicode UTS #39 mixed-script confusables

### 65. Localize hard-coded role/channel/status labels exposed in platform UI

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** src/routes/platform/AdminsPage.tsx:19; src/routes/platform/_modals/CreateAdModal.tsx:12-13,71,75; src/routes/platform/_modals/CreatePlanModal.tsx options; src/routes/platform/_modals/EditPlanModal.tsx:133-134 — multiple
- **Current:** Numerous user-facing strings bypass i18n. `ROLE_LABEL = { super_admin: 'SUPER ADMIN', support: 'SUPPORT' }` (AdminsPage.tsx:19) is English-only and also surfaced raw in UsersPage via `u.platform_role`. Ad channels render the raw enum (`label: c` for telegram/instagram/… CreateAdModal.tsx:71) and statuses render the raw enum (`label: s`, line 75). Overage modes render literal "Soft"/"Hard" (EditPlanModal.tsx:133). These appear untranslated in both uz and ru.
- **Expected:** All operator-facing enum labels go through `t()` with uz/ru values, like the rest of the app.
- **Root cause:** Enum values were used directly as labels for expedience.
- **UX rationale:** A bilingual console that leaks English enum tokens (SUPPORT, draft, telegram, Hard) reads as unfinished to Russian/Uzbek operators.
- **Business impact:** Inconsistent localization on privileged screens undercuts the "fully bilingual" product claim during DD.
- **Acceptance:** Switching locale to ru translates admin roles, ad channels/statuses, and overage modes; no raw enum tokens render.
- **Technical notes:** Add i18n keys for roles, ad channels, ad statuses, overage modes; map enums through `t()` at render.
- **References:** i18n completeness; Nielsen #2 Match system to real world

### 66. Make API error copy actionable and specify a recovery suggestion

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** src/i18n/locales/uz.json:1414-1430 errors.*; e.g. `no_tenant_membership: "Ruxsat yo'q"`, `bad_mapping: "Ustunlar noto'g'ri moslangan"`, `contract_number_conflict`; PayPage.tsx:237 shows raw `{status}`
- **Current:** Several error strings state only what went wrong, not how to recover: `no_tenant_membership` → "Ruxsat yo'q" (no next step), `bad_mapping` → "Ustunlar noto'g'ri moslangan" (which columns?), and PayPage renders the raw provider `status` enum (`<p>{status}</p>`) to the customer.
- **Expected:** Each error names the cause AND a concrete recovery action (SC 3.3.3), e.g. "Ruxsat yo'q — egasidan taklif so'rang yoki @MuddatoSupport bilan bog'laning"; import errors point to the offending columns; PayPage maps statuses to friendly localized copy.
- **Root cause:** Errors were written as terse cause labels; the raw provider status is leaked instead of mapped (the raw-{status} leak is in the already-known list — referenced for completeness, see separate note).
- **UX rationale:** A blocked user with no suggested action is stuck; for a fintech, "Permission denied" with no path forward causes support load and abandonment.
- **Business impact:** SC 3.3.3 (Level AA) Error Suggestion; directly affects activation (import) and payment completion (PayPage) funnels.
- **Acceptance:** Each user-facing error includes a recovery suggestion; import errors reference specific fields; no raw enum is shown to customers.
- **Technical notes:** Expand the `errors.*` strings with a suggestion clause; map PayPage `status` rejected/refunded reasons to `client.*` copy instead of `{status}`.
- **References:** WCAG 2.2 SC 3.3.3 Error Suggestion (AA); Nielsen #9 Help users recover from errors

### 67. Replace the stale "v0.4 chiqdi" hero badge that contradicts shipped self-service signup

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** frontend/src/routes/marketing/LandingPage.tsx:574, 714 — Hero tag
- **Current:** Hero pill reads `'hero.tag': 'v0.4 chiqdi · Demo bot 14 kun bepul'` (ru: 'v0.4 · демо-бот бесплатно 14 дней'). Meanwhile SignupPage.tsx provisions a real 14-day trial tenant and the roadmap lists self-service signup as a 2027 Q1 "planned" item — the version label is both arbitrary and internally inconsistent.
- **Expected:** A credible status chip (e.g. "Bepul 14 kunlik sinov" / a dated "Yangi" tag) that doesn't expose an unstable-sounding pre-1.0 version number to prospects.
- **Root cause:** A hardcoded marketing version string left in the COPY table and never reconciled with shipped features.
- **UX rationale:** "v0.4" telegraphs "early beta" to a buyer evaluating a financial system of record — the wrong signal for a tool handling customers' debt.
- **Business impact:** Pre-1.0 version badges erode perceived maturity/stability in diligence and to risk-averse SMB buyers in a money-handling category.
- **Acceptance:** Hero badge no longer shows a version number; copy is consistent with the live signup flow.
- **Technical notes:** Edit `hero.tag` in both locales in the COPY table.
- **References:** Stripe/Linear hero patterns — outcome-led, not version-led

### 68. SmartContact ships hardcoded Uzbek helper strings, bypassing i18n

- **Severity:** medium · **Priority:** P1 · **Category:** Copy
- **Affected:** src/components/ui/SmartContact.tsx:97-118
- **Current:** The placeholder `"+998 90 123 45 67 yoki you@example.com"` and the entire helper-text block are literal Uzbek strings: `'Telefon raqami ✓'`, `"+998 bilan boshlanadi · 9 ta raqam"`, `'E-pochta ✓'`, `'E-pochta manzili'`, `'Telefon raqami yoki e-pochta manzili'` — no `useTranslation()` is imported, so a ru-locale user sees Uzbek here while the rest of the form is Russian.
- **Expected:** Route every string through `t()` with uz/ru keys, matching the kit-wide convention used by FormFields callers, CardManager, etc.
- **Root cause:** The component was built with inline copy and never wired to react-i18next, unlike its siblings.
- **UX rationale:** A Russian-speaking operator entering a customer's contact sees mixed-language UI on a single field — jarring and unprofessional in a bilingual product.
- **Business impact:** Inconsistent localization in a uz/ru product is an obvious defect; an acquirer testing the ru locale will hit untranslated strings on a core input.
- **Acceptance:** Switching to ru renders all SmartContact placeholder/helper text in Russian; no literal Cyrillic/Latin copy remains in the component.
- **Technical notes:** 
- **References:** i18n completeness; Nielsen Consistency

### 69. Surface raw axios diagnostics on the Telegram callback only behind a non-shipping flag

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** frontend/src/routes/auth/TelegramCallbackPage.tsx:80-84, 137-144 — Auth callback error
- **Current:** On auth failure the page renders a "Texnik tafsilotlar" `<details>` containing `http=… code=… body={…}` and even raw `location.search`/`location.hash` fragments. This is the first screen a brand-new prospect can hit if OIDC fails.
- **Expected:** A reassuring, human error ("We couldn't complete sign-in — try again") with a retry, keeping HTTP/body debug strings out of the production UI (log to console/Sentry instead, or gate behind a debug query param).
- **Root cause:** Debug instrumentation added for diagnosing "Network Error" reports was left rendered in the user-facing path.
- **UX rationale:** Exposing `body={...}` JSON and query-string dumps to a non-technical first-time user reads as broken/unfinished and is faintly alarming.
- **Business impact:** The auth callback is the make-or-break first impression for every new account; leaking internals there cheapens an otherwise polished funnel.
- **Acceptance:** Production callback error shows friendly copy + retry; technical detail appears only with an explicit ?debug=1 (or only in console).
- **Technical notes:** Keep `console.error`; render the `<details>` block only when a debug flag is present.
- **References:** Nielsen — Error messages in plain language

### 70. Translate or relabel hardcoded uz-only Contract-tab strings

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** src/routes/tenant/SettingsPage.tsx:191-211 ("Shartnoma shabloni", "Tayyor shablon", "PDF ko'rish", "O'z HTML shablonni yuklash — tez orada", iframe title="Shartnoma preview")
- **Current:** The entire Contract settings tab renders literal Uzbek strings outside i18n (`title="Shartnoma shabloni"`, `<div>Tayyor shablon</div>`, `PDF ko'rish`, the dashed "tez orada" note, and an untranslated iframe `title`), so a Russian-locale tenant sees Uzbek here.
- **Expected:** All visible strings come from `t('tenantSettings.contract.*')` keys present in both uz.json and ru.json, including the iframe accessible title.
- **Root cause:** Tab shipped before its keys were added (the `tabContract`/`subContract` nav keys exist but the body strings were never extracted).
- **UX rationale:** A Russian-speaking owner suddenly hits Uzbek-only UI mid-settings — jarring and signals incompleteness.
- **Business impact:** Breaks the bilingual promise on a legally-significant screen (contract templates); the iframe lacking a localized title also weakens SC 4.1.2 naming. (In the already-known list; anchored here with exact lines/keys for the fix.)
- **Acceptance:** Switching to RU shows fully Russian Contract-tab copy; no literal Cyrillic/Latin strings remain in SettingsPage.tsx Contract section; iframe title is localized.
- **Technical notes:** Add `tenantSettings.contract.{title,hint,readyTitle,readyBody,previewBtn,customSoon,previewTitle}` to both locales and replace the literals.
- **References:** Bilingual coverage; WCAG 2.2 SC 4.1.2 Name, Role, Value (frame title) (A)

### 71. Translate the rejected/refunded payment state instead of printing the raw status string

- **Severity:** medium · **Priority:** P2 · **Category:** Copy
- **Affected:** PayPage.tsx:232-247 — failure phase
- **Current:** On a failed payment the body renders `<p ...>{status}</p>` — i.e. the literal API string `"rejected"` / `"refunded"` is shown to the customer as the only explanation, under "To'lov amalga oshmadi".
- **Expected:** A localized, human reason ("To'lov rad etildi" / "Mablag' qaytarildi") plus a next-step ("Qayta urinib ko'ring yoki do'kon bilan bog'laning"), not the English machine status.
- **Root cause:** The status value is interpolated directly into copy with no `t('status.'+status)` mapping, unlike the StatusPill components which do localize.
- **UX rationale:** Showing an untranslated English enum to an Uzbek/Russian customer at the moment a payment fails is both confusing and unprofessional — exactly the wrong moment for a raw token.
- **Business impact:** Untranslated error states on the failure path are an obvious localization gap a reviewer will screenshot; undermines the "ready for Uzbek market" claim.
- **Acceptance:** A rejected payment shows a localized reason + recovery guidance in the active language, with no raw "rejected"/"refunded" text.
- **Technical notes:** 
- **References:** WCAG 3.3.1 (Error identification), Nielsen Heuristic #9 (Help users recover from errors)

### 72. 13 hardcoded hex colors bypass the token layer (Avatar palette, Telegram blue ×4, CardManager ink ×3)

- **Severity:** medium · **Priority:** P2 · **Category:** Design System
- **Affected:** frontend/src/components/ui/Avatar.tsx:14-19 (6 raw hex: #1c1f29/#e07347/#2f8a5b/#c98b2e/#4f6e9d/#7a4f9d); frontend/src/routes/auth/LoginPage.tsx:147, frontend/src/routes/auth/SignupPage.tsx:145, frontend/src/routes/tenant/SettingsPage.tsx:298, frontend/src/routes/platform/_modals/AdminInviteLinkModal.tsx:115 (bg-[#27A6E5] Telegram blue ×4); frontend/src/components/ui/CardManager.tsx:136,143,160 (text-[#1b2436])
- **Current:** 13 hardcoded hex values bypass the CSS-var token layer. Three Avatar swatches re-encode existing brand tokens by literal value (#e07347 == --c-accent, #2f8a5b == --c-success, #c98b2e == --c-warn) creating drift risk; the Telegram blue (#27A6E5), two extra avatar hues (#4f6e9d/#7a4f9d), the dark avatar (#1c1f29) and CardManager ink (#1b2436, subtly off from --c-ink) have no token at all.
- **Expected:** Brand-equivalent hex point at the CSS vars; the avatar extended palette and the Telegram blue become named tokens (e.g. --c-brand-telegram, --c-avatar-1..6); CardManager's light-mode text uses the ink token.
- **Root cause:** Components hardcoded colors before/around token introduction; no token existed for the categorical avatar palette or the Telegram brand color, so authors inlined hex literals.
- **UX rationale:** A single source of truth for color is what makes a design system scalable and themeable; literal hex guarantees drift and blocks the (currently dead) dark-mode path, breaking consistency (Nielsen heuristic #4).
- **Business impact:** Token bypasses are a primary signal a design-system DD flags as 'not yet a system'; each is future rework and a theming blocker.
- **Acceptance:** Grep for `-[#` in frontend/src returns 0 (or only the token-definition file); changing a brand token visibly updates Avatar swatches and the auth/Telegram buttons.
- **Technical notes:** Add --c-brand-telegram and --c-avatar-1..6 to globals.css with Tailwind aliases; refactor Avatar's tones array and the four #27A6E5 buttons to consume them; change CardManager's text-[#1b2436] to the ink token (note: it is the light branch of a per-card `dark` boolean prop, unrelated to theme dark mode).
- **References:** Material 3 design tokens; Nielsen heuristic #4 Consistency & standards

### 73. Add aria-invalid wiring and unify error-state styling across form inputs

- **Severity:** medium · **Priority:** P1 · **Category:** Design System
- **Affected:** src/components/ui/Modal.tsx:117-147 (Field/inputCls/inputErrCls); src/components/ui/FormFields.tsx:24-256; src/components/ui/SmartContact.tsx:87-99
- **Current:** `Field` wires `aria-describedby` to the error text, but never sets `aria-invalid` on the control when `error` is present, and the visual `inputErrCls` must be applied manually by each caller. PhoneInput/EmailInput/MoneyInput/PassportInput/TelegramInput/SmartContact accept no `error` prop at all and hard-code `inputCls` (or a bespoke class in SmartContact/TelegramInput), so they can't show the red error state Field implies.
- **Expected:** When `Field` receives `error`, it should clone the child with `aria-invalid="true"` and the error border; specialized inputs should accept an `error`/`invalid` prop and apply `inputErrCls`. SmartContact/TelegramInput should reuse `inputCls` rather than re-declaring the class string.
- **Root cause:** Error presentation is a caller responsibility scattered across pages instead of being owned by Field; the specialized inputs were written before the error contract existed.
- **UX rationale:** SR users aren't told a field is invalid (only that there's descriptive text), and two inputs (SmartContact, TelegramInput) literally cannot render the standard error frame — inconsistent, missable validation feedback.
- **Business impact:** Validation correctness is scrutinized in DD; an error system that's opt-in per call site will be applied unevenly, producing forms that silently fail accessibility and look inconsistent.
- **Acceptance:** A Field with `error` sets `aria-invalid` on its control and red border automatically; every specialized input accepts and renders an error state from the shared token.
- **Technical notes:** 
- **References:** WCAG 3.3.1 Error Identification; 4.1.2

### 74. Add disabled/loading and aria states to IconBtn so icon actions are completable

- **Severity:** medium · **Priority:** P2 · **Category:** Design System
- **Affected:** src/components/ui/IconBtn.tsx:9-23
- **Current:** IconBtn forwards `...rest` but has no `disabled:` styling, no `loading` variant, no required `aria-label` enforcement, and no `focus-visible` ring (unlike Button which has the full ring at Button.tsx:41). The notification `dot` (line 20) is decorative with no SR text. It's a 40px target with hover-only affordance.
- **Expected:** Match Button's contract: `disabled:opacity-50 cursor-not-allowed`, optional `loading` spinner, an explicit `focus-visible:ring-*` matching Button, and a typed required `aria-label` (or `title`) since it's icon-only; expose the dot as `aria-label`/badge text.
- **Root cause:** IconBtn was written as a thin topbar helper and never brought up to the Button component's state/a11y completeness.
- **UX rationale:** An icon-only control with no disabled state can be clicked during in-flight actions, and with no enforced label is announced as "button" to SR users — both are state-completeness gaps the sibling Button already solved.
- **Business impact:** Inconsistent button primitives (one fully accessible, one not) is a red flag for design-system rigor; reviewers expect every interactive primitive to share a state matrix.
- **Acceptance:** IconBtn supports disabled+loading with proper styling, has a focus-visible ring identical to Button, and TypeScript requires an accessible name.
- **Technical notes:** 
- **References:** WCAG 2.5.5 (target), 4.1.2; design-system primitive parity

### 75. Avatar hardcodes six hex swatches, bypassing the oklch token system

- **Severity:** medium · **Priority:** P2 · **Category:** Design System
- **Affected:** src/components/ui/Avatar.tsx:13-20
- **Current:** `const tones = ['bg-[#1c1f29] text-white','bg-[#e07347] text-white','bg-[#2f8a5b] text-white','bg-[#c98b2e] text-white','bg-[#4f6e9d] text-white','bg-[#7a4f9d] text-white']` — six raw hex values, two of which (#e07347, #2f8a5b, #c98b2e) duplicate `--c-accent`/`--c-success`/`--c-warn` but as literals, plus two (#4f6e9d, #7a4f9d) that exist nowhere in the token set.
- **Expected:** Derive avatar swatches from a documented token palette (e.g. an `--avatar-1..6` set or the semantic tokens) so dark-mode/rebrand changes propagate; no raw hex in the component.
- **Root cause:** The deterministic hashing palette was authored inline as hex instead of as tokens, and it predates the `-strong`/`-fill` token additions.
- **UX rationale:** When the brand or theme shifts, avatars will be the only surface still painting the old orange/green, creating a visible inconsistency the token system was meant to prevent.
- **Business impact:** "All colors flow from oklch tokens" is a stated architecture claim; an off-palette avatar set with two undocumented colors is a concrete counterexample reviewers will find.
- **Acceptance:** Avatar colors reference tokens/Tailwind theme keys; grep for raw `#` hex in Avatar.tsx returns nothing; contrast of label-on-swatch documented.
- **Technical notes:** 
- **References:** Design-system token governance; WCAG 1.4.3 (text-on-swatch contrast)

### 76. De-duplicate the detail-popup footer pattern — Catalog and Plans re-implement DetailModal's footer by hand

- **Severity:** medium · **Priority:** P2 · **Category:** Design System
- **Affected:** src/routes/platform/CatalogPage.tsx:113-127 (DetailFooter); src/routes/platform/_modals/PlanDetailModal.tsx:59-71 — detail popups
- **Current:** `DetailModal` exists specifically to standardize "[actions] [Delete] [Edit]" footers (DetailModal.tsx:17), and most pages use it. But CatalogPage defines its own `DetailFooter` with a raw `<Modal>` (CatalogPage.tsx:113), and PlanDetailModal hand-builds the same Delete+Edit footer on a raw `<Modal>` (PlanDetailModal.tsx:59). The two hand-rolled footers even use different delete-button variants/colors than DetailModal's (`variant="outline"` + danger classes vs DetailModal's outline+danger), risking visual drift.
- **Expected:** Catalog detail popups and PlanDetailModal should consume `DetailModal` (with `onEdit`/`onDelete`) rather than re-implementing the footer on bare Modal.
- **Root cause:** These detail surfaces were built before/around DetailModal and never migrated.
- **UX rationale:** Two parallel footer implementations guarantee eventual divergence in button order, color, and spacing — exactly the inconsistency DetailModal was created to prevent.
- **Business impact:** Re-implemented shared patterns are textbook design-system erosion that reviewers cite as maintenance risk.
- **Acceptance:** No platform detail popup builds a Delete/Edit footer outside DetailModal.
- **Technical notes:** Refactor CatalogPage `Row`-detail modals and PlanDetailModal onto `DetailModal`; delete local `DetailFooter`.
- **References:** Nielsen #4; DRY

### 77. Dead darkMode:'class' config with no .dark theme — remove it or ship a real dark theme

- **Severity:** medium · **Priority:** P2 · **Category:** Design System
- **Affected:** frontend/tailwind.config.js:4 (darkMode:'class'); frontend/src/styles/globals.css:11-40 (single :root token block, no .dark override); frontend/src/components/ui/LoadingSplash.tsx:11 (comment: 'dark-mode swaps still work')
- **Current:** tailwind.config.js sets darkMode:'class', but globals.css defines all --c-* tokens only under :root with no .dark { … } override. A repo-wide search finds zero dark-mode utility usages — the only two `dark:` string matches are the literal `dark` tone in Button.tsx:18 and Badge.tsx:13, not dark-mode variants. LoadingSplash.tsx:11 docstring asserts dark-mode token swaps work, which is false.
- **Expected:** Either (a) delete darkMode:'class' and the LoadingSplash comment so the system honestly presents as light-only, or (b) ship a real dark theme: a .dark token block re-defining every --c-* variable, a theme toggle, and audited dark-mode contrast meeting WCAG AA.
- **Root cause:** Config was scaffolded from a Tailwind template that enables class dark mode by default; the token layer was built single-theme and the dark path was never wired, while a stale comment claims otherwise.
- **UX rationale:** Dead config plus a comment asserting dark mode works misleads engineers into thinking the feature exists and invites half-built dark: classes that render incorrectly, violating consistency expectations (Nielsen heuristic #4 Consistency & standards).
- **Business impact:** In technical due diligence, aspirational/dead config and inaccurate comments read as immaturity and inflate remediation estimates; a genuine dark mode is increasingly table-stakes for premium SaaS, so the gap is also a perceived feature deficit.
- **Acceptance:** Either darkMode:'class' is removed AND no comment references dark mode; OR toggling .dark on <html> visibly re-themes every screen, all text meets WCAG 2.2 SC 1.4.3 (AA), and no hardcoded light-only colors leak through.
- **Technical notes:** If keeping it: add a .dark { --c-cream:…; --c-ink:…; … } block mirroring every token in globals.css, and first convert the hardcoded hex in Avatar.tsx and the #27A6E5 buttons to tokens or they will break in dark mode (see hardcoded-hex finding).
- **References:** Material 3 Color system (dark scheme); WCAG 2.2 SC 1.4.3 Contrast (Minimum); Nielsen heuristic #4 Consistency & standards

### 78. Eliminate scattered z-index literals; introduce a layering scale

- **Severity:** medium · **Priority:** P2 · **Category:** Design System
- **Affected:** Modal.tsx:71 (z-[80]); FilterDrawer.tsx:39 (z-50); Select.tsx:97 (z-40); MultiSelect.tsx:98 (z-40); EmojiPicker.tsx:120 (z-50); DatePicker.tsx:91 (z-40); MobileBottomNav.tsx:60 (z-40),:126 (z-[60]); AppShell.tsx:26 (z-30); FormFields.tsx:107 (z-30); SmartContact.tsx:101 (z-20); mobile/primitives.tsx:39-40 (z-20/z-30)
- **Current:** Stacking values are ad-hoc literals spread from z-20 up to z-[100] (LoadingSplash). A Select dropdown (z-40) opened inside a FilterDrawer (z-50) is correct, but an EmojiPicker (z-50) inside a Modal (z-80) and a MobileBottomNav "More" page (z-60) above the impersonation banner (z-30) have no governing scale — collisions are found by trial.
- **Expected:** A named layer scale (e.g. tokens base/dropdown/sticky/overlay/modal/toast/splash) referenced by every overlay, so nesting order is guaranteed by design rather than by hand-tuned numbers.
- **Root cause:** Each overlay picked a z-index in isolation as it was built; there's no central layering contract.
- **UX rationale:** Dropdowns rendered inside modals/drawers are common (Select inside FilterDrawer, EmojiPicker inside a form Modal); without a scale, a future overlay will eventually render behind its parent and clip the user's choice.
- **Business impact:** Z-index spaghetti is a classic source of "menu appears behind modal" bugs; a documented scale signals systemic maturity in DD and prevents a whole class of regressions.
- **Acceptance:** All overlays reference named layer tokens; a Select opened inside FilterDrawer and inside a Modal both render above their container in tests.
- **Technical notes:** 
- **References:** Design-system layering tokens; Nielsen Consistency

### 79. Semantic palette incomplete: -strong/accent.strong tokens not exposed as Tailwind aliases, and no 'info' tone

- **Severity:** medium · **Priority:** P2 · **Category:** Design System
- **Affected:** frontend/src/styles/globals.css:20-39 (defines --c-*-strong but no --c-info*); frontend/tailwind.config.js:18-28 (colors expose only base success/warn/danger + accent.{DEFAULT,soft,ink} — no -strong keys, no info family); frontend/src/lib/feedback.tsx:102 (info toast falls back to border-line bg-surface text-ink because no info tone exists)
- **Current:** The CSS layer defines soft+strong for accent/success/warn/danger, but (1) the -strong variants are NOT exposed as Tailwind color aliases, forcing verbose text-[color:var(--c-*-strong)] at every call site (e.g. Badge.tsx:9-12, InstallmentsPage.tsx:152, OverviewPage.tsx:157, TodayPage.tsx:97); (2) there is no info semantic color, so the info toast has no tone and renders as a plain neutral surface; (3) the accent alias lacks a strong key despite --c-accent-strong existing in :root.
- **Expected:** Add --c-info / --c-info-soft / --c-info-strong to :root; expose every -strong token plus accent.strong as Tailwind aliases so components can write text-success-strong, tone='info', etc., instead of inline var() strings.
- **Root cause:** Tokens were added incrementally to globals.css; the Tailwind theme color map was not kept in sync with the CSS-var additions, and an 'info' role was never modeled.
- **UX rationale:** A complete, symmetric semantic palette (info/success/warn/danger, each soft/base/strong) lets every UI state be expressed consistently; gaps push authors to verbose inline var() or hardcoded colors, undermining consistency (Nielsen heuristic #4).
- **Business impact:** Token-map gaps are concrete evidence the system is incomplete and directly drive the verbose-class and hardcoded-color patterns elsewhere; closing them is high-leverage cleanup.
- **Acceptance:** tailwind.config exposes success/warn/danger/accent each with soft+strong keys plus an info family; Badge gains an info tone; feedback.tsx:102 info branch uses the info token; grep for text-[color:var(--c-*-strong)] trends to 0.
- **Technical notes:** Extend tailwind.config.js colors with nested {DEFAULT, soft, strong} per family and a new info family; add --c-info/--c-info-soft/--c-info-strong to :root in globals.css; update Badge's BadgeTone union + tones record and the feedback.tsx:102 info branch to use the info token.
- **References:** Material 3 semantic color roles; Nielsen heuristic #4 Consistency & standards

### 80. Add an in-app notifications center for non-client personas

- **Severity:** medium · **Priority:** P2 · **Category:** Enterprise
- **Affected:** src/components/layout/TopBar.tsx:14-16 (bell "removed deliberately"); notifications UI exists only for client persona (src/routes/client/HomePage.tsx:240 NotificationsSheet, useMyNotifications)
- **Current:** The TopBar comment states the notification bell was removed because "every alert is delivered into the user's Telegram chat." Owners/managers/platform admins have no in-app notification center; only the client `HomePage` has a bell + `NotificationsSheet`.
- **Expected:** An in-app notifications center (bell + unread badge + list) for tenant/platform personas, mirroring the client one, even if Telegram remains the primary push channel.
- **Root cause:** A deliberate product decision to lean fully on Telegram delivery; acceptable for clients but leaves operators with no in-product activity feed.
- **UX rationale:** Operators working in the web dashboard shouldn't have to context-switch to Telegram to learn a payment needs approval; an in-app feed keeps them in flow.
- **Business impact:** Enterprise buyers (and any non-Telegram workflow) expect an in-app notification center with read/unread state and an audit of what was delivered; Telegram-only is a procurement red flag.
- **Acceptance:** A tenant owner sees an unread badge when a payment awaits approval and can open a notifications panel listing recent events with deep links.
- **Technical notes:** Promote the client `NotificationsSheet`/`useMyNotifications`/`useMarkNotificationsRead` (mutations.ts:595) to a shared component mounted in AppShell's TopBar action cluster.
- **References:** Slack/Linear notification inbox; Nielsen #1

### 81. Add data export (CSV/XLSX) to all data grids, not just Reports

- **Severity:** medium · **Priority:** P2 · **Category:** Enterprise
- **Affected:** export plumbing exists only in src/lib/queries.ts:1065 downloadReport + src/routes/tenant/ReportsPage.tsx:25-47; no export on CustomersPage, InstallmentsPage, PaymentsPage, AuditPage, platform TenantsPage/UsersPage (grep "download|csv|xlsx" in routes/platform & routes/staff → none)
- **Current:** A generic `downloadReport(path, 'csv'|'xlsx'|'pdf')` helper exists and is used only on the tenant Reports page. No list grid (customers, installments, payments, audit, tenants, users) offers an export.
- **Expected:** An "Export" action (CSV + XLSX) on every primary data grid, respecting the active filters, reusing the existing `downloadReport` blob plumbing.
- **Root cause:** Export was scoped to the Reports page; the reusable helper was never wired into the list toolbars.
- **UX rationale:** Operators reconcile against spreadsheets daily; "give me this filtered customer list as XLSX" is a constant ask.
- **Business impact:** A bank/hospital/gov procurement explicitly checks "can I export every table I can see"; partial export is a flagged compliance gap.
- **Acceptance:** On the Customers grid with an active status filter, clicking Export downloads a CSV/XLSX of exactly the filtered rows.
- **Technical notes:** Add an Export button to PageHeader/DataTable toolbars calling `downloadReport` with each list's endpoint + current filter params; ensure server endpoints accept `format=csv|xlsx`.
- **References:** Airtable/Monday/Notion export; SOC2/GDPR data-portability expectations

### 82. Add row-level quick actions to lists so operators aren't forced into a modal for every action

- **Severity:** medium · **Priority:** P2 · **Category:** Enterprise
- **Affected:** src/routes/platform/PaymentsPage.tsx:160-171 (top-ups); src/routes/platform/PromosPage.tsx:68-80; src/routes/platform/AdsPage.tsx:65-77 — list rows
- **Current:** Every list action requires opening the detail modal first. Top-up review rows (PaymentsPage.tsx:161) open a DetailModal just to Approve/Reject; promo/ad rows open a modal to reach Edit/Delete. There are no inline row actions, no keyboard affordance, and approving a queue of receipts is a click-open-approve-close loop per item. There is also no multi-select (consistent with the known "no bulk ops" finding, but the missing per-row action compounds it).
- **Expected:** High-frequency actions (approve/reject top-ups, toggle promo active, edit) available as inline row controls, so a review queue can be cleared without per-item modal round-trips.
- **Root cause:** The RowCard pattern routes everything through a single `onClick → modal`.
- **UX rationale:** For queue-style work (receipt/top-up review), a modal-per-item is the dominant time cost; inline actions are the standard remedy.
- **Business impact:** Slow review loops directly raise operator headcount cost — a metric acquirers model when valuing tooling efficiency.
- **Acceptance:** A pending top-up can be approved/rejected from the row without opening the detail modal.
- **Technical notes:** Add an optional trailing-action slot to the shared row primitive; wire approve/reject for top-ups and active-toggle for promos.
- **References:** Nielsen #7 Flexibility & efficiency; queue-management UX

### 83. Add saved views / saved filters with persistence

- **Severity:** medium · **Priority:** P2 · **Category:** Enterprise
- **Affected:** src/routes/tenant/InstallmentsPage.tsx:102, src/routes/tenant/CustomersPage.tsx:179 (FilterDrawer), src/routes/platform/AuditPage.tsx:18-23 — filters live in transient `useState`; grep "savedView|saved.?filter|view.?preset" → 0
- **Current:** Filters (status, date preset, search, sort) are local `useState`, reset on navigation and not persisted or shareable. There is no "save this view" concept.
- **Expected:** Named, persisted saved views (e.g. "Overdue this month", "Pending approvals") selectable per list, ideally URL-encoded so they're shareable/bookmarkable.
- **Root cause:** Filter state is component-local and ephemeral; nothing serializes it to URL, localStorage, or the backend.
- **UX rationale:** Operators return to the same filtered slice daily; re-applying filters every visit is friction.
- **Business impact:** Saved views are a headline feature of Linear/Notion/Airtable/Monday; absence is a clear parity gap and reduces daily stickiness.
- **Acceptance:** A user saves an "Overdue" installments view, navigates away, returns, and re-selects it in one click; the URL reflects the filter and can be shared.
- **Technical notes:** Encode filter state into the query string (and optionally persist named presets in zustand/localStorage or a `/views` endpoint); rehydrate on mount.
- **References:** Linear/Airtable saved views; Nielsen #6 (Recognition over recall)

### 84. Replace the per-row sequential "Approve all" loop with a single bulk endpoint and progress feedback

- **Severity:** medium · **Priority:** P1 · **Category:** Enterprise
- **Affected:** frontend/src/routes/tenant/PaymentsPage.tsx:68-83 — Payments
- **Current:** `onApproveAll` iterates pending payments and `await approve.mutateAsync(p.id)` one at a time in a `for` loop, swallowing per-item errors (`catch { /* keep going */ }`), then toasts only a final count. There is no progress indicator beyond a single spinner and no report of which items failed.
- **Expected:** A single batch approve request (or at least parallelized with a progress count "12 / 40…"), with an explicit summary of successes and a list of any failures so the owner knows exactly what's left in the queue.
- **Root cause:** No bulk mutation exists; the UI fakes "approve all" by chaining N sequential calls, which is slow (serialized network latency) and loses failure detail.
- **UX rationale:** Approving 40 receipts sequentially can take many seconds with no incremental feedback; silently dropped failures mean the owner believes the queue is clear when it isn't.
- **Business impact:** Bulk operations that silently lose failures are a financial-correctness hazard (an unapproved payment is unrecorded revenue) and signal missing batch APIs — both noted in technical DD.
- **Acceptance:** Approving 40 pending payments completes via one request or shows live progress; the result toast states "37 tasdiqlandi, 3 xato" with the failures still visible/marked in the list.
- **Technical notes:** Add `POST /tenant/payments/approve-batch`; if not feasible short-term, parallelize with `Promise.allSettled` and surface a failures summary instead of a bare count.
- **References:** Nielsen #1 (Visibility of system status); Nielsen #9 (Help users recover from errors)

### 85. Resolve audit-trail actor/entity IDs to human-readable labels and add export

- **Severity:** medium · **Priority:** P2 · **Category:** Enterprise
- **Affected:** src/routes/platform/AuditPage.tsx:108-110 (actor/tenant/entity shown as raw UUIDs), no export button on the page
- **Current:** The audit detail shows `actor_user_id`, `tenant_id`, and `entity_id` as raw `font-mono` UUID strings (lines 107-109); the list subtitle truncates entity_id to 8 chars (line 91). There is no CSV/PDF export of the audit log, and `useClearAudit` (mutations.ts:303) lets an admin delete the trail.
- **Expected:** Actor and tenant resolved to display names, entity linked to its record, plus a tamper-evident export (CSV/PDF) for compliance review. The "clear audit" capability should itself be audited/restricted.
- **Root cause:** The audit view renders backend IDs verbatim with no join to user/tenant names, and export was never added to this page.
- **UX rationale:** An auditor cannot use a log that reads "actor 8f3a… did tenant.update on 1c2b…"; names and exportability are the entire point of an audit trail.
- **Business impact:** SOC2/ISO/bank audits require a readable, exportable, append-only audit trail; raw UUIDs + an admin "clear" button are direct audit findings.
- **Acceptance:** An audit row shows "Aziz Karimov approved payment #1234 for Shop X"; the page exports the filtered log to CSV; clearing the audit is itself recorded.
- **Technical notes:** Resolve actor/tenant via existing user/tenant lists (or have the API return denormalized labels); add an Export button using `downloadReport`; gate/record `useClearAudit`.
- **References:** SOC2 CC7; Nielsen #2 (Match between system and real world)

### 86. Ship a global "search everywhere" across entities

- **Severity:** medium · **Priority:** P2 · **Category:** Enterprise
- **Affected:** app-wide — SearchInput is local-per-page only (ProductsPage.tsx:101, InstallmentsPage.tsx:189, CustomersPage.tsx:174, TenantsPage.tsx:71); Sidebar.tsx has no search box (grep "SearchInput" in Sidebar → 0)
- **Current:** Each list has its own scoped `<SearchInput>`; there is no cross-entity search. The TopBar comment even says "desktop sidebar already shows the logo & search" but the Sidebar contains no search control.
- **Expected:** A single global search (often fused with Cmd-K) that returns customers, installments, products, and payments from anywhere, deep-linking to the record.
- **Root cause:** Search was implemented as a per-page filter param, never promoted to a global surface; the TopBar comment is stale relative to the actual Sidebar.
- **UX rationale:** A sales rep who knows a customer's name shouldn't have to first navigate to the right list to find them.
- **Business impact:** Global search is expected in Stripe/Linear/Notion; its absence slows daily operator workflows and is a noted parity gap.
- **Acceptance:** From the platform overview, typing a customer phone in global search returns the matching customer/installment and navigates on Enter.
- **Technical notes:** Add a `/search?q=` aggregate endpoint or fan-out across existing list queries; surface in the Cmd-K palette and the Sidebar header. Also fix the stale TopBar comment.
- **References:** Nielsen #7; Stripe Dashboard global search

### 87. Fix the staff "installments" nav item whose label, slug, and target page disagree

- **Severity:** medium · **Priority:** P2 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/_navConfig.ts:52 — Staff nav; /Users/muxammad/Projects/Muddato/frontend/src/routes/router.tsx:240 — Staff route
- **Current:** Nav: `{ key:'installments', label:'nav.installments', icon: CreditCard, slug:'installments' }` where `nav.installments` = "Bo'lib to'lash". Router: `<Route path="installments" element={<StaffSalesPage />} />`. So the tab labeled "Installments" routes to the Sales page; the bottom-nav also uses this item (bottomNavFor staff → STAFF_OPEN).
- **Expected:** Align the three: either label the tab "Sotuvlar" (Sales) to match `StaffSalesPage`, or point the slug at an actual installments view. The active-state and user expectation should match the page shown.
- **Root cause:** The slug `installments` was reused for the Sales page; the label key was not updated.
- **UX rationale:** A tab whose name doesn't describe its destination breaks the match between system and the real world and undermines active-state meaning.
- **Business impact:** Mislabeled primary navigation for the front-line clerk persona increases training cost and erodes polish perception.
- **Acceptance:** The staff tab label, URL slug, and rendered page describe the same concept; the tab name matches the page H1.
- **Technical notes:** Rename the label key to `nav.sales` (or add `StaffSalesPage`-appropriate copy), keeping the slug stable for existing links, or migrate the slug to `sales` with a redirect.
- **References:** Nielsen #2 (match between system and real world), #4 (consistency)

### 88. Give Payments and Audit consistent filter placement and entry — filter affordance position drifts per page

- **Severity:** medium · **Priority:** P2 · **Category:** IA/Navigation
- **Affected:** src/routes/platform/PaymentsPage.tsx:67-77; src/routes/platform/TenantsPage.tsx:70-77; src/routes/platform/AuditPage.tsx:52-55 — list headers
- **Current:** Filter entry differs by page: Tenants puts Search + FilterButton + New on one row above the list (TenantsPage.tsx:70). Payments floats a lone right-aligned FilterButton *below* the stat cards and top-up section with no search at all (PaymentsPage.tsx:67). Audit puts the FilterButton inline in the H1 row (AuditPage.tsx:54). CatalogPage's ModelsTab right-aligns it alone (CatalogPage.tsx:352). There is no canonical "list toolbar."
- **Expected:** One consistent list-toolbar slot (search left, filter/sort right) across every filterable list.
- **Root cause:** No shared list-toolbar component; each page positions controls independently.
- **UX rationale:** Operators hunt for the filter control because it relocates per screen; predictable control placement is a core efficiency lever in multi-page consoles.
- **Business impact:** Visual/positional inconsistency across the admin surface is an immediate polish deficit in a design DD.
- **Acceptance:** Filter (and search where present) occupy the same position on every list page.
- **Technical notes:** Extract a `<ListToolbar search? filter? sort? action?>` and adopt it on Tenants/Payments/Audit/Catalog/Promos/Ads.
- **References:** Nielsen #4 Consistency; Jakob's Law

### 89. Make tenant installment detail a deep-linkable route to match the client persona and the browser Back button

- **Severity:** medium · **Priority:** P2 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/tenant/InstallmentsPage.tsx:67,241,257,268 — Tenant installment detail
- **Current:** Detail opens via local state `const [detailId, setDetailId] = useState(null)` → `onRowClick={(r) => setDetailId(r.id)}` → `<InstallmentDetailModal id={detailId} .../>`. The id is not in the URL. By contrast the client uses real routes: router.tsx:261 `path="installments/:id"`.
- **Expected:** Reflect the open contract in the URL (route `installments/:id` or `?installment=<id>`) so the detail survives refresh, is shareable, and the browser/Telegram Back closes the modal instead of leaving the list — as SettingsShell already does with `?tab=`.
- **Root cause:** The detail is a state-only modal with no history entry, unlike the URL-addressable patterns elsewhere in the app.
- **UX rationale:** Inconsistent deep-linking across personas breaks mental models; pressing Back on an open contract unexpectedly navigates away from the list, and a refresh loses the open record.
- **Business impact:** An admin who shares a contract link or refreshes loses context; inconsistent navigation patterns increase support load and signal uneven engineering rigor.
- **Acceptance:** Opening a contract updates the URL; refreshing reopens the same contract; Back closes the detail and returns to the list.
- **Technical notes:** Drive `detailId` from `useSearchParams()`/a path param (the page already imports `useSearchParams` and reads `?status=`); push a history entry on open, pop on close.
- **References:** Nielsen #4 (consistency & standards), deep-linking/back-button behavior

### 90. Make the Overview KPI cards and Risk tiles actionable/navigable, not dead-end numbers

- **Severity:** medium · **Priority:** P2 · **Category:** IA/Navigation
- **Affected:** src/routes/platform/OverviewPage.tsx:117-144,195-229 — Overview
- **Current:** Only the "Awaiting approval" panel has a CTA (`goReview` → payments). The four KPI cards (MRR, approved this month, pending receipts, active installments) and the entire Risk-network section (total signals, flagged customers, published, pending appeal) are static numbers with no drill-through. "Pending receipts: N" and "Flagged customers: N" beg a click but lead nowhere.
- **Expected:** KPI cards and risk tiles link to their filtered list (pending receipts → Payments filtered to pending; active installments → relevant view; flagged/appeal → the risk queue).
- **Root cause:** Overview was built as a presentational dashboard; only one CTA was wired.
- **UX rationale:** A dashboard exists to launch action; non-clickable metrics force operators to re-navigate and re-filter manually, defeating the dashboard's purpose.
- **Business impact:** A "look but don't touch" overview undersells the platform's operational depth in a DD demo and reduces daily operator efficiency.
- **Acceptance:** Clicking the pending-receipts KPI lands on Payments pre-filtered to pending; risk tiles route to the corresponding queue.
- **Technical notes:** Wrap KpiCard/risk tiles in navigation to the target route with query-param filters (Payments already accepts a status filter).
- **References:** Nielsen #7 Flexibility; dashboard drill-down convention

### 91. Make the Settings tab list scannable — group nine tabs and mark "coming soon" ones

- **Severity:** medium · **Priority:** P2 · **Category:** IA/Navigation
- **Affected:** frontend/src/routes/tenant/SettingsPage.tsx:44-54, 143-162, 209-212 — Settings
- **Current:** Nine flat sibling tabs (profile, bot, customerForm, calc, payments, reminders, sms, contract, risk) are presented as one undifferentiated list. Two of them are non-functional stubs: SMS shows "Tez orada" / "SMS integratsiyasi hozircha ulanmagan" (line 155-158) and Contract shows "O'z HTML shablonni yuklash — tez orada" (line 211), yet both look identical to working tabs in the nav.
- **Expected:** Tabs grouped into clusters (Business, Money rules, Communication, Advanced) and the not-yet-shipped tabs visibly badged ("Tez orada") so operators don't open dead ends expecting configuration.
- **Root cause:** `tabs` is a flat array with no grouping metadata and no per-tab "disabled/soon" flag; the SettingsShell renders them uniformly.
- **UX rationale:** A flat list of nine equals-weight items forces linear scanning; entering SMS/Contract and finding an empty placeholder is a wasted navigation and a small trust dent every time.
- **Business impact:** Settings IA is where buyers gauge product maturity; nine flat tabs with two hollow stubs reads as unfinished and inflates perceived configuration complexity during DD.
- **Acceptance:** Settings nav shows grouped sections; SMS and Contract carry a "Tez orada" badge; the count of fully-functional tabs is obvious at a glance.
- **Technical notes:** Extend `SettingsTab` with `group` and `soon?`; render group headers and a badge in SettingsShell; consider hiding stub tabs behind a feature flag until ready.
- **References:** Nielsen #8 (Aesthetic & minimalist design); Material 3 (navigation grouping)

### 92. Make the notifications overlay a real route/back-dismissible sheet

- **Severity:** medium · **Priority:** P2 · **Category:** IA/Navigation
- **Affected:** HomePage.tsx:56-68,242-279 — NotificationsSheet
- **Current:** The bell opens `NotificationsSheet`, a `fixed inset-0 z-[60]` full-screen overlay toggled by local `useState(notifOpen)`. It locks `document.body` scroll but is not a route and not tied to history — the Telegram/Android hardware Back closes the whole Mini-App instead of the sheet, and there's no swipe-to-dismiss.
- **Expected:** The notifications view is either a pushed route (`/me/notifications`) or wires the Telegram `BackButton`/history so the system Back gesture closes it first, with the body-scroll-lock preserved.
- **Root cause:** It was built as an in-component overlay rather than a navigable screen; the app never registers BackButton handlers (see haptics finding).
- **UX rationale:** On mobile, full-screen overlays that hijack the back gesture are disorienting — users instinctively press Back to leave a panel, and accidentally exiting the app erodes trust.
- **Business impact:** Accidental app-exit from a core screen is a visible defect in a live demo and a recurring complaint driver.
- **Acceptance:** With the notifications view open, the hardware/Telegram Back button closes only the notifications view and returns to Home.
- **Technical notes:** 
- **References:** Material 3 (Navigation / back behavior), Telegram BackButton API

### 93. Persist filter/search/sort state in the URL so deep-links and Back behave

- **Severity:** medium · **Priority:** P2 · **Category:** IA/Navigation
- **Affected:** frontend/src/routes/tenant/PaymentsPage.tsx:32-34; CustomersPage.tsx:39-41; ProductsPage.tsx:35-36 — Payments / Customers / Products
- **Current:** Status filters, date presets, search text, and sort live in local `useState` only. Installments alone reads `?status=` once (InstallmentsPage.tsx:58-61) for the Overview deep-link, but never writes filter state back to the URL; Payments/Customers/Products don't touch the URL at all.
- **Expected:** Filter/search/sort reflected in query params so a filtered view is shareable, survives refresh, and a browser Back from a detail returns to the same filtered scroll position.
- **Root cause:** State is component-local; no `useSearchParams` write-back on these pages.
- **UX rationale:** An owner who filters Payments to "pending, last 7 days", opens a receipt, then hits Back loses the filter and is dumped to the unfiltered top — re-work on every drill-in.
- **Business impact:** Non-restorable views inflate clicks per session and block the "send a teammate this exact filtered list" collaboration pattern expected of mature operator tools.
- **Acceptance:** Applying filters updates the URL; refreshing restores the same view; Back from a detail modal preserves the active filters.
- **Technical notes:** Lift filter/search/sort into `useSearchParams` on each list page (Installments already half-does this); debounce search writes.
- **References:** Nielsen #3 (User control & freedom); WCAG 2.2 reflow/state persistence ethos

### 94. Promote the client home/installments split so the "home" tab and the real installment list aren't two unlabeled destinations

- **Severity:** medium · **Priority:** P2 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/router.tsx:259-260 — Client routes; /Users/muxammad/Projects/Muddato/frontend/src/routes/client/WelcomePage.tsx:54-61
- **Current:** Client routes: `path="home" → ClientWelcomePage` and `path="my" → ClientHomePage`. The `home` nav tab points at `home` (Welcome Hub), while WelcomePage redirects users WITH installments to `/me/my` (the actual list). So a returning customer's "Home" tab target (`/me/home`) immediately redirects to `/me/my`, but the bottom-nav "home" tab `to` is `/me/home` — its active state and destination don't match where the user actually lives (`/me/my`).
- **Expected:** Either point the `home` tab at the resolved landing or make the active-state aware of the `/me/my` alias, so the highlighted tab matches the visible screen and Back/refresh behavior is predictable.
- **Root cause:** Two routes (`home` Welcome vs `my` list) serve one conceptual "Home", reconciled only by a runtime redirect, leaving the nav `to` pointing at the pre-redirect path.
- **UX rationale:** The bottom-nav uses `NavLink ... end`; if the user sits on `/me/my` while the tab links to `/me/home`, the Home tab may not show active, breaking the "you are here" signal.
- **Business impact:** Subtle nav incoherence on the customer app reduces perceived quality of the consumer surface.
- **Acceptance:** On `/me/my`, the Home bottom tab renders active; tapping Home from anywhere lands on the correct resolved screen without a visible redirect flash.
- **Technical notes:** Make the `home` BottomNavItem match `/me/my` for active detection (or collapse Welcome vs Home into one route that branches on `installments_count`), keeping the redirect for first-run only.
- **References:** Nielsen #1 (visibility), #4 (consistency)

### 95. Add undo for destructive actions via toast action button

- **Severity:** medium · **Priority:** P2 · **Category:** Microinteractions
- **Affected:** src/lib/feedback.tsx:20-46 (toast API has no action/undo); destructive deletes confirm-then-commit (CustomersPage.tsx:82 del.mutateAsync, mutations.ts useDeleteCustomer:382, useDeleteInstallment:537)
- **Current:** `toast.success/error/info` accept only a string; there is no action button on toasts. Deletes are guarded by a `confirmDialog` then committed immediately with no recovery path.
- **Expected:** An undo affordance — either soft-delete with an "Undo" toast action (preferred) or, at minimum, a consistent undo button on the post-delete toast that re-creates the record.
- **Root cause:** The toast model is fire-and-forget text; no action callback slot exists.
- **UX rationale:** Confirm dialogs add friction yet still allow fat-finger loss; undo is both faster and safer (Gmail-style), especially on mobile.
- **Business impact:** Undo/redo is repeatedly cited as a modern-SaaS expectation (Figma/Notion/Linear); accidental irreversible deletes are a data-integrity concern in due diligence.
- **Acceptance:** Deleting a customer shows a toast with "Undo" for ~5s; clicking it restores the record; if undo is server-backed, the row reappears.
- **Technical notes:** Extend the toast type with optional `{ label, onAction }`; pair with optimistic delete + a short server-side soft-delete window or client re-create on undo.
- **References:** Nielsen #3 (User control & freedom); Gmail undo-send pattern

### 96. Give the Reports export controls per-format/per-section state instead of a shared `busy` flag

- **Severity:** medium · **Priority:** P2 · **Category:** Microinteractions
- **Affected:** frontend/src/routes/tenant/ReportsPage.tsx:22-57 — Reports
- **Current:** Each `ExportRow` has one `busy` string; `disabled={!!busy}` disables all four buttons (CSV/XLSX/PDF/Telegram) whenever any one is downloading, and the only feedback is a tiny "Yuklanmoqda…" text label (line 55). Six report cards each render their own row, so the owner can't tell from the page which export is in flight.
- **Expected:** Only the clicked button shows a spinner; siblings stay enabled so the user can queue another format; the active button itself carries the loading state rather than a detached text node.
- **Root cause:** A single `busy` value gates the whole row; the loading hint is a separate span, not on the pressed control.
- **UX rationale:** Exporting CSV shouldn't block exporting PDF of the same report; and a spinner on the actual pressed button is the expected affordance, not adjacent grey text.
- **Business impact:** Reports/export is the owner's "take my data to the accountant" moment and a common churn-prevention/lock-in surface; sluggish, ambiguous export UX undercuts the product's analytical value story in a demo.
- **Acceptance:** Clicking XLSX spins only the XLSX button; CSV/PDF/Telegram remain clickable; the spinner lives on the pressed button.
- **Technical notes:** Put `loading={busy===fmt}` on each `Button` (Button already supports `loading`); keep buttons individually enabled.
- **References:** Material 3 (button loading states); Nielsen #1 (Visibility of system status)

### 97. Honor prefers-reduced-motion globally, not only in LoadingSplash

- **Severity:** medium · **Priority:** P2 · **Category:** Microinteractions
- **Affected:** src/styles/globals.css (no reduced-motion block); only match is src/components/ui/LoadingSplash.tsx:57; toasts use `animate-in slide-in-from-top` (feedback.tsx:99); recharts Spark animates by default (Donut.tsx:30 sets isAnimationActive=false, Spark has no such guard)
- **Current:** There is no global `@media (prefers-reduced-motion: reduce)` rule. Only the LoadingSplash slows its spinner. Toasts slide in, Button has `transition`, and the recharts `Spark` runs its default enter animation with no opt-out.
- **Expected:** A global stylesheet rule that neutralizes non-essential animation/transition for users who request reduced motion, plus passing `isAnimationActive={false}` to charts under that setting.
- **Root cause:** Motion was added ad hoc per component; only one component implements the media query.
- **UX rationale:** Users with vestibular sensitivity (and accessibility audits) expect motion to be suppressed system-wide; partial coverage fails WCAG 2.3.3.
- **Business impact:** Accessibility conformance (WCAG 2.1 AA) is a hard checklist item in gov/health/bank procurement; a missing global reduced-motion rule is an audit finding.
- **Acceptance:** With OS "reduce motion" on, toasts appear without sliding, charts render without growth animation, and the splash spinner is calmed — verified via emulated prefers-reduced-motion.
- **Technical notes:** Add a global `@media (prefers-reduced-motion: reduce) { *,*::before,*::after { animation-duration:.01ms!important; transition-duration:.01ms!important } }` plus a `useReducedMotion` hook to gate `Spark` animation.
- **References:** WCAG 2.3.3 Animation from Interactions; web.dev prefers-reduced-motion

### 98. Platform Broadcasts uses native window.confirm for the mass-send confirmation — the only un-migrated dialog in the app

- **Severity:** medium · **Priority:** P2 · **Category:** Microinteractions
- **Affected:** frontend/src/routes/platform/BroadcastsPage.tsx:41 (window.confirm). Branded API: frontend/src/lib/feedback.tsx:61 (confirmDialog) with danger styling at line 135 and Esc/focus-trap at line 89.
- **Current:** The 'send broadcast to ~N users' confirmation is gated by an unstyled OS window.confirm() at BroadcastsPage.tsx:41. A repo-wide grep confirms this is the ONLY remaining window.confirm in the codebase — every other destructive action (15+ call sites: CustomersPage.tsx:77, ProductsPage.tsx:57, the analogous tenant BroadcastsPage.tsx:34, platform CatalogPage/PromosPage/AdsPage/AdminsPage, etc.) already uses the branded confirmDialog({ danger: true }).
- **Expected:** Convert submit() to await the branded dialog: replace the window.confirm guard with `if (!(await confirmDialog({ message: t('platformBroadcasts.confirm', { count: reach }), danger: true, confirmLabel: t('platformBroadcasts.send') }))) return;`. This gives an on-brand, danger-styled, Esc-cancellable, focus-trapped modal consistent with the rest of the app.
- **Root cause:** This page was missed when the codebase migrated to lib/feedback.tsx — it imports `toast` from feedback (line 10) but not `confirmDialog`, so the destructive guard was left on the legacy native call. The feedback module's own docstring (feedback.tsx:16) states it 'Replaces native alert()/confirm()'.
- **UX rationale:** Native window.confirm renders an unstyled, browser-chrome dialog that breaks visual continuity, cannot show the danger (red) styling the branded dialog uses for irreversible actions, and is not focus-trapped/Esc-managed by the app's useFocusTrap. For a 'send to thousands' irreversible bulk action this is the highest-stakes confirm in the product, yet it gets the weakest, least-branded treatment — the inverse of what affordance demands.
- **Business impact:** Inconsistent confirmation UX on the single most consequential platform-admin action (mass communication to all users) undermines operator trust and visibly signals an unfinished migration. The unstyled prompt fails to flag destructiveness, marginally raising the risk of an accidental mass send (reputational/compliance cost).
- **Acceptance:** Zero occurrences of window.confirm remain in frontend/src. The broadcast send confirmation renders the branded confirmDialog with danger styling, dismisses on Esc, traps focus while open, and returns focus to the Send button on cancel.
- **Technical notes:** Add `confirmDialog` to the existing import on BroadcastsPage.tsx:10 (`import { toast, confirmDialog } from '@/lib/feedback'`). submit() is already async, so only the line-41 guard needs swapping; no other refactor required. Mirror the exact pattern in the sibling tenant BroadcastsPage.tsx:34.
- **References:** Nielsen Heuristic #4 (Consistency & standards) — primary; secondary Nielsen #5 (Error prevention, danger-styled confirmation for an irreversible bulk action)

### 99. Provide explicit success feedback after creating/updating a customer (and after channel save)

- **Severity:** medium · **Priority:** P2 · **Category:** Microinteractions
- **Affected:** CustomerModal.tsx:94-102 — onSubmit success path
- **Current:** On edit, `update.mutateAsync` then `onClose()` with no toast. On create, the modal stays open only if an `invite` link is returned; otherwise it closes silently. The nested `ChannelPrefs.save` shows an inline "Saqlandi" (line 330) but the main customer create/update has no confirmation.
- **Expected:** Fire `toast.success` on successful create/update so the owner knows the record was saved, consistent with TopUpModal's `toast.success` pattern.
- **Root cause:** Success branches call `onClose()` without any feedback dispatch.
- **UX rationale:** Silent success undermines confidence (Nielsen #1); the app already uses toasts elsewhere, so the inconsistency is jarring.
- **Business impact:** Inconsistent feedback across modals signals uneven engineering polish during due diligence.
- **Acceptance:** Saving a customer edit shows a success toast before/at modal close.
- **Technical notes:** 
- **References:** Nielsen #1, internal consistency (Nielsen #4)

### 100. Replace fixed pixel translate on Switch knob with relative inset positioning

- **Severity:** medium · **Priority:** P2 · **Category:** Microinteractions
- **Affected:** src/components/ui/Switch.tsx:21-41
- **Current:** Knob travel is hardcoded: `const on = size==='sm' ? 'translate-x-[18px]' : 'translate-x-[22px]'` and off is `translate-x-0.5`. The track (`h-6 w-11`), knob (`h-5 w-5`) and these magic offsets are independently chosen numbers; the off offset (2px) and on offset (22px) leave asymmetric end gaps and break if any size value changes.
- **Expected:** Position the knob with `left`/inset and animate via `translate-x-full` minus knob width, or compute travel from track/knob so both end paddings are equal and the relationship survives a token change. There is no `transition-transform`/duration token, only the generic `transition`.
- **Root cause:** The travel distances were eyeballed against the current px sizes rather than derived, so the three values are silently coupled.
- **UX rationale:** A switch with unequal on/off padding looks unpolished, and the brittle coupling means any density/scale change silently misaligns the knob — the exact fragility an enterprise design system must avoid.
- **Business impact:** Switches are everywhere in Settings; subtle knob misalignment reads as low craftsmanship in a product demo, and the hardcoded coupling is tech debt for any future sizing scale.
- **Acceptance:** At both sizes the knob has equal padding at each end; changing the track width keeps the knob aligned without editing magic offsets; transition uses an explicit transform timing.
- **Technical notes:** 
- **References:** Material 3 Switch spec; Design tokens — derived not magic values

### 101. Replace skeleton-less spinner-only loading with content skeletons

- **Severity:** medium · **Priority:** P2 · **Category:** Microinteractions
- **Affected:** HomePage.tsx:76-80,145-149; InstallmentDetailPage.tsx:27-33; PayPage.tsx:146-152; PayoffPage.tsx:80,100-104
- **Current:** Every load state is a centered `<Loader2 className="animate-spin">` — the hero shows a spinner, the list shows a single dashed card with a spinner, the detail page shows a full-viewport `min-h-[40vh]` spinner. No layout placeholder.
- **Expected:** Skeleton placeholders that mirror the eventual layout (hero block, list rows, schedule rows) so the page's structure is stable and perceived load is faster.
- **Root cause:** Loading was implemented as a generic spinner per query rather than a per-surface skeleton; the design system has no skeleton primitive in mobile/primitives.tsx.
- **UX rationale:** Spinners communicate "wait" but cause layout shift on arrival and feel slower; skeletons set expectations and reduce perceived latency, especially on the data-heavy detail page.
- **Business impact:** Polished loading states are a low-cost signal of product maturity; spinner-only screens read as MVP-grade in a side-by-side demo.
- **Acceptance:** On a throttled connection, Home and Detail render a structural skeleton (not a centered spinner) before data, with no major content jump when data lands.
- **Technical notes:** 
- **References:** Material 3 (Loading / placeholder), NN/g Skeleton Screens

### 102. Constrain the Welcome hub / wizard to the mobile column and fix the desktop-leaning layout

- **Severity:** medium · **Priority:** P2 · **Category:** Mobile
- **Affected:** WelcomePage.tsx:69 (`max-w-[640px]`),82-134 (`sm:flex-row`), 212 (`max-w-[480px]`)
- **Current:** WelcomePage uses `max-w-[640px]` and `sm:flex-row sm:items-center` cards, while every other client screen is `max-w-[440px]`/`max-w-[420px]` single-column. The persona cards become horizontal on `sm:` (≥640px) — a layout that never occurs inside the Telegram mobile frame and diverges from the rest of the app.
- **Expected:** The customer-facing hub matches the mobile column width and stays single-column vertical, consistent with Home/Detail/Pay, since the Mini-App is mobile-first.
- **Root cause:** The hub was authored with responsive desktop breakpoints as if it were a marketing page, not constrained to the Mini-App's phone viewport like the payment screens.
- **UX rationale:** Inconsistent max-widths and an unused horizontal card layout signal that this screen was designed separately; on the actual phone target the `sm:` branch is dead styling that still bloats the markup.
- **Business impact:** First-run onboarding is where new tenants land; a layout that visibly diverges from the polished payment screens reads as two different products stitched together.
- **Acceptance:** On phone widths the Welcome hub and wizard match the app's column width and vertical card layout; no horizontal card variant appears in the Mini-App.
- **Technical notes:** 
- **References:** Material 3 (Layout / consistency), iOS HIG (Layout)

### 103. DataTable mobile card cells hard-truncate every value with no wrap, tooltip, or reveal

- **Severity:** medium · **Priority:** P2 · **Category:** Mobile
- **Affected:** frontend/src/components/ui/DataTable.tsx:158 (`<span className="min-w-0 truncate">{c.render(r)}</span>`), within the mobile card reflow at lines 137-161
- **Current:** On phones each row reflows into a stacked label→value card (lines 143-160, `flex justify-between` until `md:block`). The value span at line 158 applies `truncate` unconditionally — it is not gated behind a `md:` prefix — so it clips on the mobile card layout too. There is no `title`, tooltip, wrap, or tap-to-reveal; long names, phone numbers, and amounts get ellipsized and are unrecoverable unless the row opens a detail view, which only exists when an `onRowClick` handler is passed (line 30, optional).
- **Expected:** On mobile, value cells wrap (`break-words`) or are otherwise fully readable, since vertical space — not horizontal — is the card layout's constraint. Truncation is acceptable only on the desktop grid (gate it behind `md:truncate`) or when an `onRowClick` detail view guarantees the full value is reachable.
- **Root cause:** The `truncate` intended for the dense fixed-column desktop grid (lines 98-124) was carried into the shared value span that also renders the mobile card, where columns are stacked full-width and clipping serves no purpose.
- **UX rationale:** Clipped data in a financial/CRM table is a correctness problem, not just polish: a partially shown phone number or sum is worse than a wrapped one, and the mobile card has the vertical room to show it in full. It also breaks visibility of system status — the user cannot tell a value is truncated versus simply short.
- **Business impact:** Hidden, irrecoverable data on the primary mobile surface causes data-entry errors and support contacts, and undermines the 'compact, mobile-friendly admin list' premise stated in the component's own doc comment (lines 33-34).
- **Acceptance:** On a phone, long cell values are fully readable (wrapped or via an accessible detail view) for tables rendered without `onRowClick`; the desktop grid may still truncate. No irreversible clipping of values on the mobile card layout.
- **Technical notes:** In the value span (line 158) replace `truncate` with `md:truncate` so clipping applies only to the desktop grid, or use `break-words` on mobile; optionally add `title={...}` when `c.render(r)` returns a plain string. Scope the change to the mobile branch only so the dense desktop layout is unaffected.
- **References:** Nielsen Heuristic #1 — Visibility of System Status; Material 3 — responsive list/data layout guidance

### 104. Replace native type=number spinners with numeric inputMode fields for months/qty/interest/markup

- **Severity:** medium · **Priority:** P2 · **Category:** Mobile
- **Affected:** InstallmentModal.tsx:554-556,678-680,700-707,715-722 — qty / months / markup / interest
- **Current:** Quantity, months, markup and interest use raw `<input type="number">`. Only markup/interest add `inputMode="decimal"`; qty (line 554) and months (line 678) have no `inputMode`. `MoneyInput` correctly uses `inputMode="numeric"`, but these `type=number` fields rely on the browser's number control, which on mobile can scroll-change values, reject locale separators, and render tiny spinners.
- **Expected:** Use `inputMode="numeric"` (or `decimal`) text inputs with explicit min/max clamping (already present in handlers) and `enterKeyHint` set appropriately, matching the `MoneyInput` pattern, to give a reliable numeric keypad and avoid accidental wheel/scroll mutation.
- **Root cause:** Direct `type="number"` usage instead of the shared numeric-input pattern; missing `inputMode` on qty/months.
- **UX rationale:** `type=number` is widely discouraged for mobile forms due to scroll-to-change and separator issues; consistent numeric inputMode is the established fix already used in MoneyInput.
- **Business impact:** This is a Telegram-WebApp / mobile-first tool for shop owners; a fiddly numeric keypad on the contract terms directly slows the core sale.
- **Acceptance:** On a mobile device the months/qty/interest fields open a numeric keypad and a scroll gesture over them does not change their value.
- **Technical notes:** 
- **References:** GOV.UK / MDN guidance on type=number, WCAG 1.3.5 (identify input purpose)

### 105. Replace the static "best on desktop" banner on Reports/Import with a usable mobile experience

- **Severity:** medium · **Priority:** P2 · **Category:** Mobile
- **Affected:** frontend/src/routes/tenant/ReportsPage.tsx:116-121; ImportPage.tsx:112-117 — Reports / Import (mobile)
- **Current:** On phones both pages render a dashed advisory ("Hisobotlar kompyuterda qulayroq…", "Import kompyuterda qulayroq…") and then the same wide content — Reports tables sit inside `overflow-x-auto` (e.g. line 188, 221) forcing horizontal scroll, and the Import column-map grid is cramped. The app otherwise invests heavily in mobile (dedicated MobileHeader, RowCard lists, Telegram safe-area handling).
- **Expected:** Either genuinely responsive report cards (stacked key-value summaries on mobile, charts full-width) and a mobile-friendly import mapper, or — if truly desktop-only — a clearer, less apologetic affordance. Telling a Telegram-first audience "go use a computer" contradicts the product's mobile-first posture.
- **Root cause:** Reports/Import were built desktop-first with a text disclaimer as the mobile "solution" rather than responsive layouts.
- **UX rationale:** This product is clearly Telegram/phone-centric (every list has a bespoke mobile card layout); the two highest-value owner tools (analytics, migration) are the ones that punt to desktop.
- **Business impact:** A mobile-first SMB tool whose reporting and onboarding-import are desktop-gated narrows the addressable workflow and looks half-finished to an acquirer probing platform consistency.
- **Acceptance:** On a 390px viewport, each report card is readable without horizontal scroll and the import mapper is operable; the apologetic banner is removed or downgraded.
- **Technical notes:** Convert report tables to stacked definition lists at `<md`; make the import map grid single-column on mobile; drop or soften the dashed disclaimer.
- **References:** WCAG 2.2 SC 1.4.10 (Reflow); mobile-first responsive design

### 106. Make schedule rows distinguish overdue from merely-future, and indicate the "next" CTA

- **Severity:** medium · **Priority:** P2 · **Category:** UI/Visual
- **Affected:** InstallmentDetailPage.tsx:144-168 — schedule list
- **Current:** Each schedule row is paid (green check), next (accent number), or future (cream/muted number). There is no overdue treatment — an overdue installment's "next" row still uses the same accent styling as an on-time upcoming one; the only overdue cue is the headline text via `headlineLine`. The row itself isn't tappable to pay.
- **Expected:** Overdue rows get danger styling (red dot/amount) distinct from the accent "next" treatment, and the next/overdue row is directly actionable (tap → /pay) rather than forcing a scroll to the bottom action buttons.
- **Root cause:** The row renderer only branches on `paid`/`next`; overdue isn't a schedule-row state, and rows are non-interactive `<li>`s.
- **UX rationale:** Color is the fastest at-a-glance status channel; collapsing "overdue" and "upcoming" into one accent color hides urgency on the exact screen where the customer assesses their debt.
- **Business impact:** Clearer overdue signaling nudges faster payment (revenue) and demonstrates risk-aware design to a lender-facing acquirer.
- **Acceptance:** An overdue installment's row is visually distinct (danger tone) from future rows and is tappable to start payment.
- **Technical notes:** 
- **References:** WCAG 1.4.1 (Use of color — pair with text), Material 3 (List states)

### 107. No fontSize/spacing scale in Tailwind theme — 538 ad-hoc arbitrary text-[Npx] sizes incl. ~158 sub-12px informational text

- **Severity:** medium · **Priority:** P2 · **Category:** UI/Visual
- **Affected:** tailwind.config.js theme.extend (lines 5-44) defines colors/radius/shadow/letterSpacing but NO `fontSize` or `spacing` scale. Arbitrary sizes are pervasive: KpiCard.tsx:32,38,41,45 (text-[26px]/[32px]/[40px]/[12px]/[13px]/[10px]/[11px]); PageHeader.tsx:22 (text-[28px] md:text-[34px]); src/components/mobile/primitives.tsx:129 (text-[11px]), :131 (text-[18px]), :132 (text-[10.5px]); pill/kicker utilities at styles/globals.css:65,67 (text-[11px]).
- **Current:** Typography is expressed almost entirely as one-off arbitrary pixel values rather than a named ramp. A full scan finds 538 `text-[Npx]` usages across src, dominated by text-[12px] (206), text-[11px] (133), text-[13px] (79), text-[10px] (20), plus fractional sizes (text-[10.5px], text-[11.5px], text-[12.5px], text-[13.5px]). Roughly 158 of these are below 12px (text-[10px]/[10.5px]/[11px]/[11.5px]), used for kicker labels, hints, pill text and KPI units — below comfortable reading minimums. There is no documented type ramp and global tuning is impossible.
- **Expected:** Define a `fontSize` scale (xs/sm/base/lg/xl/2xl… with paired line-heights) and a `spacing` scale in tailwind.config.js theme.extend, refactor components to the named steps, raise informational/secondary text to a >=12px minimum, and reduce arbitrary `text-[Npx]` to a small documented exception set (e.g. hero display sizes).
- **Root cause:** The UI was matched to a mockup pixel-by-pixel using arbitrary bracket values; theme.extend captured colors and radii but never the type/space ramp, so each component re-specifies sizes by hand.
- **UX rationale:** A limited, documented type/space scale produces the rhythmic consistency users perceive as a polished, trustworthy product (the Linear/Stripe feel); per-call arbitrary sizes create subtle vertical-rhythm misalignments. Sub-12px UI text strains legibility, especially for older users and on dense data screens.
- **Business impact:** In a design-system due-diligence review, 500+ arbitrary sizes read as 'styled by hand, not systematized,' raising integration/maintenance cost and lowering the engineering-quality grade; it also blocks cheap global theming (e.g. a one-line scale bump for accessibility).
- **Acceptance:** tailwind.config.js defines `fontSize` and `spacing` scales; arbitrary `text-[Npx]` usages drop to a small documented exception list; no informational/secondary text below 12px; the type ramp is documented (e.g. in a tokens file or Storybook).
- **Technical notes:** Add theme.extend.fontSize (with lineHeight pairs) and theme.extend.spacing; codemod the high-frequency values (text-[11px]→text-xs after raising to 12px, text-[12px]→text-xs, text-[13px]→text-sm, etc.); set a 12px floor for muted/secondary text. The kicker/pill utilities at globals.css:65,67 should consume the named step. Note: original audit estimate of '156 instances' undercounts — actual arbitrary-size count is 538.
- **References:** Material 3 type scale; Apple HIG Typography (minimum legible text sizes); WCAG 2.2 SC 1.4.4 Resize Text; design-token scale best practice

### 108. Add a Cancel/secondary action and footer consistency to the auto-save Settings sub-pages

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** src/routes/platform/SettingsPage.tsx:419-433 (SaveBar); SettingsPage.tsx:147,173,191 — Settings tabs
- **Current:** Each settings group has only a single primary `SaveBar` (Save button + transient "Saqlandi"); there is no Cancel/Reset/Discard. Edits to `defaults`, `reminders`, `support`, `onboarding` live only in local state, so navigating away silently drops unsaved changes with no "you have unsaved changes" guard, and there's no way to revert a half-typed change back to the persisted value without reloading.
- **Expected:** A Reset/Discard affordance and/or an unsaved-changes guard on tab/route change, matching enterprise settings expectations.
- **Root cause:** SaveBar was designed as save-only; no dirty-state tracking exists.
- **UX rationale:** Settings that quietly discard edits on navigation cause data-loss surprise; reverting a single field requires a full refetch round-trip.
- **Business impact:** Silent loss of config edits (e.g., reminder cadence, support channel) is an operational reliability gap reviewers note.
- **Acceptance:** Editing a field then switching tabs either warns or the SaveBar exposes a Reset that restores persisted values.
- **Technical notes:** Track dirty state per group; add a "Bekor qilish" button to SaveBar that re-seeds local state from `q.data`; add a beforeunload/route guard when dirty.
- **References:** Nielsen #3; #5

### 109. Add an explicit logout confirmation and surface logout on Telegram Mini-App

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** frontend/src/routes/shared/ProfilePage.tsx:112-116 — Profile footer
- **Current:** Logout is a one-tap `onClick={() => logout()}` with no confirmation; `logout()` (lib/auth.ts) hard-clears the session and `window.location.assign('/auth/login')`. Inside Telegram (`isInsideTelegramClient()`) the footer is `undefined`, so Mini-App users have no logout/account-switch affordance at all.
- **Expected:** A confirmation step before destructive sign-out (it clears cache + does a hard nav), and a sensible account action for Mini-App users (e.g. "Close" / switch business) rather than a hidden capability.
- **Root cause:** Logout was wired directly without a confirm dialog; the Mini-App branch suppresses the footer entirely on the assumption Telegram owns session lifecycle.
- **UX rationale:** On a shared counter device, an accidental tap signs the clerk out mid-shift with no undo; Mini-App users on a shared phone can't drop their session.
- **Business impact:** Unintended logouts interrupt point-of-sale work and frustrate the primary daily user; a polished account/logout flow is expected at acquisition grade.
- **Acceptance:** Tapping logout opens a confirm; confirming signs out. Mini-App profile exposes an account action.
- **Technical notes:** Wrap logout in a confirm Modal; for Mini-App, offer a clear account action or document why none.
- **References:** Nielsen — User control and freedom; Material 3 — Confirmation dialogs

### 110. Add an import template download and field descriptions to the Import wizard

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** frontend/src/routes/tenant/ImportPage.tsx:119-145, 160-175 — Import
- **Current:** Step 1 offers only a file picker ("Faylni tanlash uchun bosing", line 135) with no sample file. Step 2 maps columns by raw field key (`import.field.<key>`) with no per-field hint about expected format (e.g. phone format, price units, date format). Auto-map only matches exact lowercased header names (line 55-62).
- **Expected:** A "Download template (.xlsx/.csv)" link with correctly-named headers, plus inline format hints per mapped field, so a shop migrating from Excel gets a first-time-success import rather than a wall of row errors.
- **Root cause:** No template asset is exposed; the mapping UI renders field keys without `hint` text, and fuzzy/synonym header matching isn't attempted.
- **UX rationale:** Bulk import is the single highest-stakes onboarding moment (a shop's whole catalog/customer base). Without a template, users guess headers, mis-map, and bounce off the error screen.
- **Business impact:** Import is the activation gate for a new tenant's data; friction here is a top onboarding-drop cause and weakens the "switch to us in an afternoon" migration pitch acquirers prize.
- **Acceptance:** The upload step links a downloadable template whose headers auto-map 1:1; each required field shows a format hint; a clean template import yields zero row errors.
- **Technical notes:** Serve a static template per target; add `hint` to each `Field` from i18n; broaden `autoMap` with a synonym table (e.g. "name"→name_uz, "telefon/phone").
- **References:** Nielsen #6 (Recognition over recall); onboarding activation best practice

### 111. Add bulk reminder actions for overdue contracts

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** frontend/src/routes/tenant/InstallmentsPage.tsx:78-93, 246-262 — Installments
- **Current:** Reminders are sent one contract at a time, only from inside the detail modal (`InstallmentDetailModal` footer, line 293-298). The list rows have no reminder action; the Overview "Needs attention" list links out but also offers no bulk nudge. An owner with 30 overdue contracts must open and remind each individually.
- **Expected:** A "Remind all overdue" action (and/or per-row remind on the list) so the daily collections routine of nudging every late customer is one action, not thirty drill-ins.
- **Root cause:** `onRemind` operates on a single `InstallmentRow` and is only surfaced in the detail footer; no list-level or batch entry point exists.
- **UX rationale:** Chasing overdue payments is the recurring daily job of an installment shop; per-contract reminding is the workflow's biggest time sink.
- **Business impact:** Faster overdue collection directly reduces default risk and improves the merchant's cash position — the headline value prop; weak collections tooling undercuts the product's core ROI claim.
- **Acceptance:** From the overdue filter, an owner can trigger reminders to all overdue contracts in one confirmed action, with a sent/failed summary.
- **Technical notes:** Add a batch remind endpoint or `Promise.allSettled` over overdue rows; expose a "Remind all" button when the overdue filter is active and a per-row remind quick action.
- **References:** Nielsen #7 (Flexibility & efficiency); jobs-to-be-done (collections)

### 112. Add bulk selection and bulk actions to list grids

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** src/components/ui/DataTable.tsx (no selection state); only single bulk action is "approve all" on src/routes/tenant/PaymentsPage.tsx:99; grep "selectedIds|select.?all|checkbox" → no row-selection model
- **Current:** DataTable has no row-selection (no checkbox column, no `selectedIds`). The only bulk-like operation is a blanket "Approve all" button on PaymentsPage; everything else is one-row-at-a-time via the detail modal.
- **Expected:** A selection checkbox column with select-all, a contextual bulk action bar (approve, delete, export, change status) that operates on the chosen subset.
- **Root cause:** DataTable was designed for view + single-row click; selection was never modeled.
- **UX rationale:** Approving 30 payments or blocking 10 customers one modal at a time is punishing; bulk ops are how operators clear queues.
- **Business impact:** Bulk operations are standard in every grid-based SaaS (Airtable/Monday/Linear); their absence makes the product feel low-throughput to evaluators.
- **Acceptance:** Selecting 5 pending payments and clicking "Approve selected" approves exactly those 5 with one confirm and one undo-able toast.
- **Technical notes:** Add optional `selectable`, `selectedKeys`, `onSelectionChange` to DataTable; render a sticky bulk-action bar when selection is non-empty; batch the mutation calls.
- **References:** Nielsen #7; Airtable/Linear bulk-edit

### 113. Add empty/zero-state handling to the next-payment hero when nothing is due

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** HomePage.tsx:36-45,94-131 — hero
- **Current:** When `due_today === '0'` and there's no `next_due_date`, the hero still renders a big "0 so'm" with the `noPaymentNow` subtitle, the term ring, and — if `hasOpen` — a "To'lash" button that pays nothing meaningful. A fully paid-up but still-open customer sees a 0-amount hero.
- **Expected:** A distinct positive empty state ("Hozircha to'lov yo'q — keyingisi {date}") with no 0-amount headline and the pay CTA suppressed or relabeled when there's genuinely nothing due now.
- **Root cause:** `heroAmount` falls through to `money(next_due_amount)` and renders unconditionally; there's no branch for the all-clear case.
- **UX rationale:** A giant "0" framed as the headline answer to "what do I owe?" is visually alarming/confusing; the good-news state deserves its own reassuring treatment.
- **Business impact:** The home hero is the app's first impression every session; a confusing zero state cheapens an otherwise strong screen during a demo.
- **Acceptance:** With nothing due today and a future date, the hero reads as a reassuring "nothing due now / next on {date}" without a 0-amount headline or a no-op pay button.
- **Technical notes:** 
- **References:** NN/g Empty States, Material 3 (States)

### 114. Add per-route error boundaries so one lazy page crash doesn't blank the app

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** src/main.tsx:25-31 (single top-level ErrorBoundary); router.tsx shells wrap pages only in `<Suspense>` (e.g. TenantShell.tsx:205) with no error boundary
- **Current:** There is exactly one `ErrorBoundary`, at the app root in main.tsx. Lazy pages are wrapped in `<Suspense fallback={<PageLoading/>}>` but not in route-level error boundaries, so a render error in any page bubbles to the root and replaces the entire shell.
- **Expected:** A route-level error boundary inside each persona shell (or around the `<Routes>` swap) that shows a contained "this page failed, retry" panel while keeping the sidebar/nav usable.
- **Root cause:** Error handling was centralized at the root; the per-shell Suspense boundaries have no matching error boundary.
- **UX rationale:** A single component throw shouldn't strand the user on a full-screen error with no nav; containment preserves recoverability.
- **Business impact:** Resilience/graceful-degradation is assessed in technical due diligence; a whole-app whitescreen on one page's bug is a stability concern (Sentry is wired, so crashes are visible).
- **Acceptance:** Forcing a throw in InstallmentsPage shows an in-content error card with retry while the sidebar and other routes remain navigable.
- **Technical notes:** Wrap each shell's `<Suspense><Routes>…</Routes></Suspense>` in a reusable `RouteErrorBoundary` with a reset key tied to `location.pathname`.
- **References:** React error boundaries docs; Nielsen #9 (Help users recover from errors)

### 115. Add unsaved-changes guard to TopUpModal when an amount/receipt has been entered

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** TopUpModal.tsx:91-92,98 — Modal onClose / Cancel
- **Current:** `Modal onClose={onClose}` and Cancel call `onClose` directly. A user who entered an amount, selected a card, and uploaded+downscaled a receipt loses all of it on accidental Esc/backdrop/Cancel with no prompt. Receipt re-upload (camera + downscale) is non-trivial to redo.
- **Expected:** Prompt before discarding when `amount > 0` or `receipt` is set, consistent with InstallmentModal's guard.
- **Root cause:** No dirty-check before dismiss.
- **UX rationale:** Re-uploading a receipt photo is high-effort; protecting it respects user effort (Nielsen #3).
- **Business impact:** Friction in the balance top-up flow directly delays the tenant's ability to transact (top-up gates contract creation in this product).
- **Acceptance:** With a receipt attached, pressing Esc prompts before discarding.
- **Technical notes:** 
- **References:** Nielsen #3

### 116. DataTable applies single-line truncation to every cell, hiding data with no expansion

- **Severity:** medium · **Priority:** P1 · **Category:** UX
- **Affected:** src/components/ui/DataTable.tsx:147-160
- **Current:** Every cell wraps its content in `<span className="min-w-0 truncate">{c.render(r)}</span>` — `truncate` is applied unconditionally to all columns on all breakpoints, so any value wider than its `1fr` track is clipped with an ellipsis and there is no `title`, tooltip, wrap option, or per-column override.
- **Expected:** A per-column `truncate?: boolean` (or `wrap`) flag, and at minimum a `title={plainText}` so the full value is available on hover; consider not truncating rendered nodes (badges, money) that shouldn't ellipsis.
- **Root cause:** Truncation is hardcoded in the shared cell wrapper rather than being a column-level policy, so columns that need full text (names, addresses) can't opt out.
- **UX rationale:** Admins scanning customer names/phones lose information with no recovery path — the ellipsis offers no tooltip and the mobile card view inherits the same clip, so the data is simply unreadable when long.
- **Business impact:** A data table that silently hides record values undermines the core admin workflow; "can't see the full customer name" is the kind of concrete usability defect that surfaces immediately in DD hands-on testing.
- **Acceptance:** Columns can opt out of truncation; truncated cells expose the full text via `title`; rendered badge/money cells are not ellipsis-clipped.
- **Technical notes:** 
- **References:** Nielsen Visibility of system status; data-table best practices

### 117. Distinguish fetch failure from empty in PlatformUsersPage user directory

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/platform/UsersPage.tsx:26-110 — Platform Users
- **Current:** `const items = users.data?.items ?? []; const total = users.data?.total ?? 0;` and render `users.isLoading ? spinner : items.length === 0 ? "Topilmadi" : list`. `segs` and `users` errors are never checked (census ERR=0).
- **Expected:** On `users.isError`, render an error+retry distinct from the "Topilmadi" empty state; if `segs.isError`, show the segment-chip failure rather than an empty filter bar.
- **Root cause:** `data?.items ?? []` collapses error into empty; no `isError` consumed.
- **UX rationale:** The directory doubles as the broadcast audience reference; an admin seeing "Topilmadi" on an error may believe the user base is empty or that a segment has zero reach.
- **Business impact:** Platform-operator tooling that hides backend failures degrades operability — a maintainability/observability concern for an acquirer.
- **Acceptance:** With `/platform/users` erroring, the card shows an error+retry, not "Topilmadi".
- **Technical notes:** Add `users.isError` branch using `ListError`/`ErrorCard` with `users.refetch`; handle `segs.isError` on the chip row.
- **References:** Nielsen #1, #9

### 118. Give staff list pages a real empty state with a primary action, not a bare centered sentence

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** frontend/src/routes/staff/SalesPage.tsx:100-101, PaymentsPage.tsx:94-95, CustomersPage.tsx:83-84 — Sales/Payments/Customers
- **Current:** First-run empty states are a single muted line in a card, e.g. `<div className="card px-6 py-12 text-center text-sm text-muted">{t('installments.emptyTitle')}</div>` and `{t('staffPayments.empty', "Hali to'lov yo'q.")}`. No icon, no explanatory subtext, no CTA — even though Sales/Payments have a "New sale"/"Record payment" action in the header.
- **Expected:** A composed empty state: icon + title + one-line guidance + an inline primary button ("Birinchi savdoni qo'shing" / "To'lov qabul qilish") that opens the same modal.
- **Root cause:** Empty branch returns raw translated text; no shared EmptyState component is used for the zero-data case.
- **UX rationale:** For a non-technical clerk on day one, a blank screen with one sentence gives no path forward; the action is hidden in the header/mobile add button.
- **Business impact:** First-session activation (recording the first sale/payment) is the leading indicator of retention; weak empty states slow time-to-value.
- **Acceptance:** With zero rows, each page shows an icon, guidance, and a clickable primary action opening the create modal.
- **Technical notes:** Build an `<EmptyState icon title body action>` and reuse; CareersPage already has the visual pattern (icon tile + body + button) to mirror.
- **References:** Material 3 — Empty states; Nielsen — Recognition over recall

### 119. Guard catalog-picker and IMEI sub-modals so closing them cannot discard wizard work unexpectedly

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** InstallmentModal.tsx:757-761,763-792 — nested ProductPickerModal / imeiModal
- **Current:** The main wizard wires `onClose={requestClose}` (dirty-guard). The nested `ProductPickerModal` uses `onClose={() => setPickerFor(null)}` and the IMEI warning modal uses `onClose={() => setImeiModal(null)}`. Because `Modal`'s Esc handler closes the topmost listener and these sub-modals share the same global keydown, Esc/backdrop interactions across stacked dialogs are ambiguous — pressing Esc can close the wrong layer.
- **Expected:** Stacked modals should each trap Esc to only the topmost dialog, so dismissing the picker never risks the parent wizard, and the unsaved-changes guard only fires for the wizard itself.
- **Root cause:** Each `Modal` instance attaches its own `window` keydown listener (Modal.tsx:55); with multiple open, both fire on Esc, and there is no top-of-stack arbitration.
- **UX rationale:** Predictable layer dismissal is a baseline expectation for nested dialogs (Material 3 scrim/stacking).
- **Business impact:** Losing a partially built item list to a mis-targeted Esc is a data-loss frustration on the highest-value flow.
- **Acceptance:** With the catalog picker open over the wizard, Esc closes only the picker; the wizard remains open with state intact.
- **Technical notes:** Track a modal stack (context/ref counter) and only let the topmost Modal handle Esc; or stop propagation in the nested Modal.
- **References:** Material 3 (dialog stacking), Nielsen #3 user control

### 120. Handle the error state for the platform broadcasts recent-list and audience segments

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/platform/BroadcastsPage.tsx:36,60,130-134 — Platform Broadcasts
- **Current:** `const reach = (segs.data ?? []).find(...)?.count ?? 0;` and the audience `<select>` maps `(segs.data ?? [])`; the recent list renders `list.isLoading ? spinner : items.length === 0 ? "Hali eʼlon yo'q" : list`. Neither `segs.isError` nor `list.isError` is checked (census ERR=0).
- **Expected:** If `segs` errors, disable/flag the audience picker and the reach count instead of showing an empty dropdown with `~0 oluvchi`; if `list` errors, show an error+retry rather than the empty "no broadcasts" copy.
- **Root cause:** Both queries use `data ?? []` fallbacks; errors are indistinguishable from empty, and the send confirm uses the possibly-zero `reach`.
- **UX rationale:** Composing a broadcast against a phantom empty audience (reach 0 from an errored segments call) risks either a no-op send or a wrong-segment send; the recent list hiding errors masks delivery problems.
- **Business impact:** Broadcast is a growth/retention lever (recent commit #276); operating it blind to backend errors risks mis-sends to the whole user base.
- **Acceptance:** With `/platform/segments` erroring, the audience picker and reach show an error rather than 0; with the broadcasts list erroring, an error+retry is shown.
- **Technical notes:** Add `segs.isError` handling around the picker + reach; add `list.isError` branch in the Recent card; consider disabling Send when `segs.isError`.
- **References:** Nielsen #1, #5 (error prevention)

### 121. Make InvitationLinkModal recover from a failed link creation with a retry instead of a dead end

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** InvitationLinkModal.tsx:35-50,81-85 — create-on-open effect / error state
- **Current:** The link is created in a `useEffect` on open; on failure it sets `err` and renders a red banner, but the only footer action is "Tasdiqlash" (Confirm) which calls `onClose`. There is no Retry — the user must close and reopen, and the effect only re-runs on `open` toggling, so reopening requires a full close.
- **Expected:** On error, show a Retry button that re-invokes `create.mutateAsync({kind, role, preset})` without forcing a close/reopen cycle.
- **Root cause:** Creation is tied solely to the `open` effect with no imperative retry path; footer is a single confirm.
- **UX rationale:** Error states must offer recovery, not just acknowledgement (Nielsen #9 help users recover from errors).
- **Business impact:** A transient network failure blocks issuing an invite link — the mechanism by which customers/staff join — until the user discovers the close/reopen workaround.
- **Acceptance:** Simulating a failed invite creation shows a Retry that succeeds without closing the modal.
- **Technical notes:** Extract the creation into a `generate()` callback; call it from the open-effect and from a Retry button rendered in the error block.
- **References:** Nielsen #9

### 122. Make role and active-state changes in the Staff popup explicit, with confirmation and undo

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** frontend/src/routes/tenant/StaffPage.tsx:112-117, 135-153 — Staff
- **Current:** Changing a staff member's role fires immediately on `onChange` of a `<Select>` (`onRoleChange` → `upd.mutateAsync`, line 112-114), and the active toggle (line 115-117) flips on a single click — both with no confirmation, no success toast, and no undo. Errors only surface as a toast; success is silent.
- **Expected:** A privilege change (e.g. Sales→Manager, or deactivating someone) should confirm or at minimum show a clear success toast and an undo, since it alters who can touch money and customer data.
- **Root cause:** Mutations are wired directly to the control's change handler with no intermediate confirm/feedback step.
- **UX rationale:** Permission changes are consequential and easy to mis-click in a dropdown; silent success leaves the owner unsure the change took, and an accidental demotion has no quick reversal.
- **Business impact:** Access-control changes without confirmation/audit feedback are a governance gap that security-minded acquirers flag, especially in a multi-role money product.
- **Acceptance:** Changing a role shows a success toast (and ideally a confirm for privilege escalation); deactivating a staff member confirms; both offer undo or are clearly reversible.
- **Technical notes:** Wrap `onRoleChange`/`onToggle` with `confirmDialog` for escalations and add `toast.success`; consider an undo action in the toast.
- **References:** Nielsen #5 (Error prevention); Nielsen #1 (Visibility of system status)

### 123. Move PlanOverridesModal save off blind submit — no validation that overrides are sane vs the base plan

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** src/routes/platform/_modals/PlanOverridesModal.tsx:44-62 — tenant custom terms
- **Current:** The overrides modal accepts any numeric custom price and per-limit values with zero cross-checking against the tenant's current plan; empty = inherit is only conveyed by placeholder text. There is no preview of the *effective* terms (base plan value vs override) and no confirmation that, e.g., a custom limit below current usage is intended. The Save button is enabled whenever not pending, even with no changes.
- **Expected:** Show base-plan value next to each override field (effective-value preview) and disable Save when nothing changed; optionally warn when an override limit is below the tenant's current consumption (the drawer already knows `d.stats`).
- **Root cause:** The modal marshals raw inputs straight to the API with no awareness of the inherited plan or current usage.
- **UX rationale:** Per-customer pricing/limit overrides are high-stakes commercial actions; editing them blind (no inherited baseline shown) invites costly mistakes.
- **Business impact:** Mispriced or under-limited overrides directly affect revenue and tenant operability — an acquirer scrutinizing monetization tooling will flag the lack of guard rails.
- **Acceptance:** Each override field shows the inherited base value; Save is disabled with no edits; setting a limit below current usage warns.
- **Technical notes:** Pass the base PlanRow + `tenant.stats` into the modal; render baseline next to each input; compute a dirty flag for Save.
- **References:** Nielsen #1; #5

### 124. RecordPaymentModal lets a clerk enter any amount with no remaining-balance guardrail

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** frontend/src/routes/staff/PaymentsPage.tsx:165-221 — Record payment
- **Current:** Validation is only `if (!insId || !amount)`. The MoneyInput is unbounded; the contract's remaining balance (`Math.max(0, i.principal - i.paid_amount)`) is shown only inside the Select option label, never as a max or a hint on the amount field. A clerk can submit an amount far above what's owed.
- **Expected:** Pre-fill the monthly amount (already done), and show the remaining balance as a hint under the amount with soft validation/warning when the entered amount exceeds it.
- **Root cause:** The remaining figure is computed for the dropdown label but not surfaced on the amount Field, and no max/warn logic exists.
- **UX rationale:** A non-technical clerk at a busy counter has no reference for "how much is left," inviting fat-finger overpayments that owners must later reconcile/refund.
- **Business impact:** Data-entry errors in a financial ledger create reconciliation cost and trust issues — exactly the operational risk an acquirer scrutinizes.
- **Acceptance:** Selecting a contract shows its remaining balance under the amount field; entering more than remaining surfaces a warning before submit.
- **Technical notes:** Track the selected installment object; pass `hint={money(remaining)}` to the amount Field and warn when `Number(amount) > remaining`.
- **References:** Nielsen — Error prevention

### 125. Reduce the 3-minute poll wait and clarify what's happening during it

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** PayPage.tsx:70-97,188-210 — poll loop + waiting phase
- **Current:** After redirect to the provider, the waiting screen shows a spinner + "To'lov amalga oshmoqda…" and polls up to `MAX_POLLS = 24` (~3 min of backoff) before showing the pending fallback. There's no elapsed indicator, no "checking…" pulse on each poll, and no explanation of why it might take time.
- **Expected:** The wait screen communicates active progress (e.g. "Tasdiqlash kutilmoqda — odatda bir necha soniya"), and the manual "Yangilash" is visually primary so an impatient user knows they can re-check immediately rather than staring at a static spinner for minutes.
- **Root cause:** The poll is robust technically but the UI doesn't reflect poll cadence or set a time expectation; the refresh button is a low-emphasis bordered pill.
- **UX rationale:** A static spinner with no time anchor for up to 3 minutes reads as "frozen"; users abandon or repeatedly background the app, breaking the in-app browser polling assumption.
- **Business impact:** Perceived hangs on the payment-confirmation step are a top abandonment cause; smoothing it directly protects completed-payment rate.
- **Acceptance:** The waiting screen sets a time expectation and visibly indicates it's actively checking; the recheck action is prominent.
- **Technical notes:** 
- **References:** NN/g Progress Indicators (Response-time limits), Material 3 (Progress)

### 126. Render a real error/back state on ReceiptUploadPage instead of a blank screen when the installment fetch fails

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/client/ReceiptUploadPage.tsx:114-118 — Client receipt upload
- **Current:** `if (inst.isLoading) { spinner } const i = inst.data; if (!i) return null;` — on `inst.error` (bad/stale `:id`, network failure) the component returns `null`, painting an empty white page with no header, message, or back affordance.
- **Expected:** On error or missing installment, show a "Kredit topilmadi" card with a Back button — matching the sibling InstallmentDetailPage/PayPage pattern.
- **Root cause:** The not-found path short-circuits to `return null` instead of a UI; `inst.isError` is never branched.
- **UX rationale:** A customer deep-linking from a Telegram message to a stale receipt URL hits a dead blank screen with no way forward — a trap state inside the Mini-App.
- **Business impact:** A blank screen on the customer payment path erodes the consumer-facing experience that drives repayment, the platform's core revenue loop.
- **Acceptance:** Loading a `/me/installments/<bad-id>/receipt` URL shows an error card with a working Back control, never a blank page.
- **Technical notes:** Replace `if (!i) return null;` with the same `AlertTriangle + notFound + back` block used in InstallmentDetailPage.tsx:34-47; add `inst.isError` to the condition.
- **References:** Apple HIG (Loading/empty states), Nielsen #9

### 127. Render the Demo plan selector or remove its dead label/field

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** frontend/src/routes/marketing/DemoPage.tsx:32-48, 99-158 — Demo form
- **Current:** `form.plan` and copy `t.fields.plan` ('Tarif'/'Тариф') exist and `plan_code` is posted, but the form JSX renders only businessName, ownerName, contact, consent — there is no UI to view or change the plan. The user silently submits the popular plan with no indication of which tier they're starting.
- **Expected:** Either show a small plan summary/selector (read-only chip naming the selected tier, or a picker honoring `?plan=`), or drop the unused `plan` label from COPY.
- **Root cause:** Plan selection was scaffolded (state, copy, default-select effect) but the corresponding field was never added to the form markup.
- **UX rationale:** A visitor who clicked "Sinab koʻrish" on a specific pricing card gets no confirmation that tier was carried over, eroding confidence the choice "took".
- **Business impact:** Friction/uncertainty at the trial-provisioning step is the highest-leverage conversion point; ambiguity here directly costs activated trials.
- **Acceptance:** When arriving with ?plan=pro the form visibly names "Pro"; with no param it states the default plan; no orphaned copy keys remain.
- **Technical notes:** Add a read-only plan chip bound to `form.plan` resolved against usePublicPlans names, or delete `fields.plan`.
- **References:** Nielsen — Visibility of system status

### 128. Replace free-text comma list inputs for reminder day-offsets with a chip/number editor

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** src/routes/platform/SettingsPage.tsx:153-168 — Settings → Reminders
- **Current:** "Before-due" and "after-overdue" reminder schedules are edited as a raw comma string: `value={reminders.before_due_days.join(', ')}` parsed with `e.target.value.split(/[,\s]+/).map(Number).filter(...)`. Typing `3, , 1` or a stray letter silently drops entries; there is no validation feedback, no max, no de-dupe, and the field round-trips numbers through a fragile string.
- **Expected:** A chip/number-stepper editor (the codebase already has the `NumberChips` pattern in CatalogPage.tsx:569) so each offset is a discrete, validated token.
- **Root cause:** Expedient string<->array marshalling instead of a structured control.
- **UX rationale:** Reminder cadence directly affects collections; a silent-drop input risks an operator unknowingly disabling a reminder day. No feedback violates visibility of system status.
- **Business impact:** Misconfigured dunning cadence has direct cash-collection impact; a fragile input is an operational risk an acquirer would flag.
- **Acceptance:** Entering a non-numeric or duplicate offset is visibly rejected; offsets render as removable chips.
- **Technical notes:** Reuse `NumberChips` from CatalogPage for both day-offset fields.
- **References:** Nielsen #5 Error prevention; #1 Visibility

### 129. Show item subtotals and the goods total on the Items step, not only on the final Terms step

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** InstallmentModal.tsx:516-592 — Items step
- **Current:** Each item row shows qty and unit price but no per-row subtotal (`qty * unit_price`), and the running `goodsTotal` (computed at line 226) is rendered only in the dark calc panel on step 3 (lines 742-746). On the Items step the owner sees no total of what they're selling.
- **Expected:** Render a per-row subtotal next to each item and a running goods total at the bottom of the Items step, so the owner can sanity-check the sale amount before reaching Terms.
- **Root cause:** `goodsTotal` is only consumed by the `Stat` panel that renders inside the `step === 3` block.
- **UX rationale:** Keeping the financial consequence visible at the point of data entry reduces errors and cognitive load (recognition over recall, Nielsen #6).
- **Business impact:** Mis-keyed prices/quantities surface only two steps later (or after submit), inflating correction cycles on the revenue flow.
- **Acceptance:** Adding two items shows each row's subtotal and a combined goods total on the Items step before navigating to Terms.
- **Technical notes:** 
- **References:** Nielsen #6, #1

### 130. Surface a card-instructions / bank-detail panel for the cash & manual path

- **Severity:** medium · **Priority:** P2 · **Category:** UX
- **Affected:** PayPage.tsx:62-67 — fetches `card_instructions` then drops it; ReceiptUploadPage.tsx:120-155
- **Current:** The payment-methods request types `{ methods, card_instructions: string | null }` but the `.then` only stores `r.data.methods` — `card_instructions` is fetched and discarded. The cash method hint is just "Chek foto yuborish kerak"; the receipt page never tells the customer *where/how* to pay (card number, account) before asking for a receipt photo.
- **Expected:** When a method is cash/manual-transfer, render the tenant's `card_instructions` (e.g. card number with a copy button) so the customer knows what to pay before uploading proof.
- **Root cause:** The field was added to the API contract but the consuming destructure (`setMethods(r.data.methods)`) never plumbed it into state/UI.
- **UX rationale:** Asking for a receipt without first showing payment details inverts the task order — the user has to leave to find the card number, breaking the flow.
- **Business impact:** Dropped API data on the money path looks like an unfinished feature in a code-level diligence read, and the missing instructions hurt cash-collection completion.
- **Acceptance:** Selecting cash shows the tenant's card/transfer instructions (when present) with a copy-to-clipboard affordance, before the receipt-upload CTA.
- **Technical notes:** 
- **References:** Nielsen Heuristic #6 (Recognition over recall)

## LOW (68)


### 131. Add a text-spacing safeguard so RU long strings don't clip

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** src/styles/globals.css (no line-height/letter-spacing overrides); truncation candidates e.g. platformSettings.priceModelValue "Ежемесячная подписка" (20), platformPlans.multiBranch "Несколько филиалов", topup.choose "Выбрать изображение"
- **Current:** Many short uz labels expand 1.5-2× in ru (see truncation scan), and pill/button styles use fixed paddings with `truncate` in places; there is no verification that user-applied text-spacing (line-height 1.5, letter-spacing 0.12em, word 0.16em) doesn't clip content.
- **Expected:** Applying the SC 1.4.12 text-spacing bookmarklet causes no loss of content or function — labels wrap or expand rather than clip.
- **Root cause:** Fixed-height controls (`h-11`, pill paddings) plus `truncate` and long RU translations risk overflow when users bump spacing.
- **UX rationale:** Dyslexic and low-vision users who increase spacing must not lose label text on buttons/badges/nav.
- **Business impact:** SC 1.4.12 (Level AA); compounds with the existing RU-truncation risk to make the Russian locale the worse-conforming one.
- **Acceptance:** With the text-spacing test styles applied, no button/badge/nav label is cut off in either locale; verified on the densest screens (platform plans, settings).
- **Technical notes:** Audit fixed-height/`truncate` controls; allow wrapping or min-height growth; run the WCAG text-spacing bookmarklet against RU pages.
- **References:** WCAG 2.2 SC 1.4.12 Text Spacing (AA)

### 132. Add drag-and-drop / paste and a re-take affordance to the receipt capture, and label the file input

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** ReceiptUploadPage.tsx:158-194 — file picker
- **Current:** The capture is a `<button>` wrapping a `hidden` `<input type="file">` with no `capture` attribute (so it opens the gallery picker, not the camera directly on mobile) and no associated label/aria. After selection, the only edit is an "X" to clear and start over — no "retake" labeling; the remove button has no `aria-label`.
- **Expected:** The input uses `capture="environment"` to jump straight to the rear camera for a receipt photo, the trigger and clear controls are properly labeled for screen readers, and the clear button reads "Boshqa rasm" / has `aria-label`.
- **Root cause:** The picker was implemented as a styled button + hidden input without the mobile `capture` hint or aria labels.
- **UX rationale:** "Snap a receipt" is a camera task; opening the gallery first adds steps. The unlabeled icon-only X is invisible to assistive tech.
- **Business impact:** The cash/receipt path is core to the offline-heavy Uzbek market; smoothing capture lifts cash-collection completion, and the a11y gap is an easy audit ding.
- **Acceptance:** Tapping capture on a phone opens the camera; the remove control exposes an accessible name; axe finds no unlabeled-control violation on the receipt page.
- **Technical notes:** 
- **References:** WCAG 4.1.2; HTML Media Capture (`capture`); Apple HIG (Camera)

### 133. CardManager add-card validation messages and live preview have no SR live region

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** src/components/ui/CardManager.tsx:303-342
- **Current:** The inline validation lines (`isDup`, `panOk && !luhnOk`, fill-holder hint at lines 327-337) render/unrender as plain `<p>` with no `role="alert"`/`aria-live`, and the auto-detected bank/scheme text (line 322-326) and the BIN-lookup spinner (line 313) update silently. The "tap to copy" success on BankCard (line 168-172) is also a visual-only toast with no announcement.
- **Expected:** Wrap the validation/detection messages in an `aria-live="polite"` region (errors `assertive`), and announce copy success; mark the spinner with `aria-busy`/label.
- **Root cause:** Feedback was implemented as conditional visual text without live-region wiring.
- **UX rationale:** A user entering a payout card hears nothing when the card is rejected as invalid/duplicate or when the bank is auto-filled — the entire validation feedback loop is silent non-visually.
- **Business impact:** Card capture is a money-adjacent flow; silent validation failures are both an a11y gap and a support-cost risk (users not knowing why "Add" stays disabled).
- **Acceptance:** Validation/detection changes are announced via live region; copy-success is announced; disabled-Add reasons are perceivable non-visually.
- **Technical notes:** 
- **References:** WCAG 4.1.3 Status Messages

### 134. Donut chart conveys data through color only and exposes no accessible series text

- **Severity:** low · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/components/ui/Donut.tsx:11-55
- **Current:** Slices are distinguished solely by `s.color` (passed-in hex) on the Recharts `<Pie>` and the legend swatch `style={{background: s.color}}`; there's no pattern/label-on-slice, no `role="img"`/`aria-label` summarizing the breakdown, and the legend swatch has no text alternative beyond the adjacent label. `isAnimationActive={false}` is hardcoded (so no reduced-motion concern, but also no enter polish).
- **Expected:** Add an `aria-label`/visually-hidden summary ("Active 42, Demo 11, Suspended 3") to the chart container, and ensure the legend text+value already present is the canonical accessible representation; verify slice colors meet a 3:1 non-text contrast against adjacent slices.
- **Root cause:** The donut was built as a visual chart with a color-keyed legend and no parallel text/ARIA channel.
- **UX rationale:** Color-blind and SR users can't read the status distribution that the donut headlines on dashboards; the legend helps sighted users but the chart itself is opaque to assistive tech.
- **Business impact:** Dashboard charts that fail color-only and SR criteria are common DD findings; a one-line summary label closes the gap cheaply.
- **Acceptance:** The donut container has an accessible summary of all slices; adjacent slice colors meet 3:1; legend remains the text source of truth.
- **Technical notes:** 
- **References:** WCAG 1.4.1 Use of Color; 1.4.11 Non-text Contrast; 1.1.1

### 135. Localize the LoadingSplash and worklist loading labels; some default to Uzbek-only literals

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** frontend/src/routes/staff/TodayPage.tsx:80, 115; frontend/src/routes/auth/SignupPage.tsx:93 — loading states
- **Current:** Loading copy mixes i18n with hardcoded uz defaultValues, e.g. `t('signup.provisioning', 'Hisob tayyorlanmoqda…')` and worklist uses `t('common.loading')` while neighboring strings carry uz `defaultValue`s like "Bugun yig'ish kerak". A ru user hitting a missing key sees Uzbek.
- **Expected:** All loading/empty labels resolve from ru/uz locale bundles with no uz-literal fallbacks leaking to Russian users.
- **Root cause:** Inline `defaultValue` uz strings were used as a convenience instead of adding keys to both locale files.
- **UX rationale:** A Russian-speaking clerk intermittently seeing Uzbek loading text reads as an unfinished localization.
- **Business impact:** Inconsistent bilingual polish undermines the "uz/ru fully localized" claim that matters in this market and in diligence.
- **Acceptance:** Switching to ru shows Russian for every loading/empty label on staff and signup screens.
- **Technical notes:** Move uz defaultValues into i18n locale JSON (uz + ru) and drop inline fallbacks.
- **References:** react-i18next best practices; Nielsen — Consistency

### 136. Make the home installment card a single accessible control instead of nested tappables

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** HomePage.tsx:189-221 — InstallmentCard
- **Current:** Each `<li>` contains a full-width `<button>` (navigate to detail) and, nested as a sibling inside the same card, a second `<button>` "To'lash" (navigate to pay). The card-level button wraps the title, progress bar, and remaining text. Two overlapping tap targets with no grouping role; the whole card is one giant button whose accessible name concatenates title + counts + remaining.
- **Expected:** A clearer structure — a link/region for the card with a discrete, separately-labeled "Pay" action — so screen-reader users get a sensible name for each and sighted users have unambiguous hit areas.
- **Root cause:** The card was built as a big button with an inner button rather than a semantic group (heading + actions).
- **UX rationale:** A button whose label is a run-on of all card text is hard to parse via VoiceOver; large nested tappables also risk mis-taps near the boundary.
- **Business impact:** Core-list a11y semantics are a standard audit checkpoint; cleaning this up de-risks the WCAG review.
- **Acceptance:** VoiceOver announces the card's purpose and the Pay action as distinct, sensibly-named controls; tap targets don't overlap ambiguously.
- **Technical notes:** 
- **References:** WCAG 1.3.1, 2.4.4 (Link purpose), 4.1.2

### 137. Mark up Russian-locale content blocks with lang="ru" where html lang lags

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** src/i18n/index.ts:32-37 (applyHtmlLang sets `document.documentElement.lang` on languageChanged); index.html:2 (`<html lang="uz">`); mixed-language tokens like uz.json:1167 "@MuddatoBot", JoinPage "@userinfobot", and Russian copy that includes Latin product names
- **Current:** `applyHtmlLang` correctly flips `<html lang>` on locale change, which is good — but the initial server-sent HTML is `lang="uz"` and content that is intentionally in the other language (e.g. Latin brand/usernames inside RU text, or RU help text rendered before detection resolves) is not wrapped with a local `lang` override.
- **Expected:** The detected locale sets `<html lang>` before first paint (or via the static shell when known), and inline foreign-language runs get `lang=` so SR pronunciation is correct.
- **Root cause:** `lang` is corrected post-hydration via the languageChanged listener; no SSR/locale-aware shell, and no per-fragment `lang` on mixed-language tokens.
- **UX rationale:** Until JS runs, a RU user's screen reader may use Uzbek pronunciation rules; mixed Latin tokens in RU text are mispronounced without a `lang` hint.
- **Business impact:** SC 3.1.1/3.1.2 (Level A/AA) edge — minor but a thoroughness signal; the existing applyHtmlLang already shows awareness, so closing the gap is cheap.
- **Acceptance:** On a RU deep-link, `<html lang="ru">` is correct at first SR read; clearly-foreign inline runs carry `lang`; verified with VoiceOver language switching.
- **Technical notes:** Set `lang` from the path-locale as early as possible (even in main.tsx before render); optionally wrap known foreign tokens. Keep the existing languageChanged sync.
- **References:** WCAG 2.2 SC 3.1.1 Language of Page (A); SC 3.1.2 Language of Parts (AA)

### 138. Profile DetailsView fields use placeholder-as-label with no validation feedback

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** frontend/src/routes/shared/ProfilePage.tsx:145-173 — Profile details
- **Current:** First/last name inputs repeat the label text as the placeholder (`placeholder={t('profile.firstName','Ism')}` under a `<Field label="Ism">`), and email/phone use EmailInput/PhoneInput with no visible inline validation or required indication on save. The save button never reflects field-level errors.
- **Expected:** Distinct placeholders (example values, not the label), and inline validation for email/phone on blur with clear messaging.
- **Root cause:** Placeholders were filled with the label string as a shortcut; validation is deferred entirely to the server toast.
- **UX rationale:** Duplicated label/placeholder adds noise and, for screen-reader users, redundant announcements; no inline validation means errors only appear as a generic toast after a round-trip.
- **Business impact:** Minor, but profile is used by every persona; redundant labeling and late validation chip away at the polished feel expected at acquisition grade.
- **Acceptance:** Name placeholders show example text; invalid email/phone surface inline before save; required fields are marked.
- **Technical notes:** Replace placeholders with examples; add onBlur validation to Email/PhoneInput; mark required fields.
- **References:** WCAG 2.2 — 3.3.1 Error Identification; Nielsen — Error prevention

### 139. Reduce redundant manual re-entry of customer identity data (SC 3.3.7)

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** src/i18n keys join.* (firstName/lastName/phone/passSeries/passNumber/jshshir/birthdate/address) vs customers.* and installments.addCustomer; CustomerModal + JoinPage collect the same passport/JSHSHIR/phone fields
- **Current:** A customer who self-submits via the invite JoinPage provides full name, phone, passport series/number, JSHSHIR, birthdate, address; when a tenant later edits or re-creates the customer (CustomerModal) the same identity fields are entered again rather than prefilled, and the installment flow re-collects guarantor/customer phones already validated elsewhere.
- **Expected:** Previously-entered information in the same process is auto-populated or selectable rather than requiring re-entry, except where re-entry is essential (e.g. security re-confirmation).
- **Root cause:** Join and tenant-side customer creation are separate forms without shared prefill; no "reuse previous entry" affordance.
- **UX rationale:** Re-typing passport/JSHSHIR/phone is error-prone and burdensome, disproportionately for cognitively-impaired users.
- **Business impact:** SC 3.3.7 (Level A, new in 2.2) — a Level-A addition that is easy to overlook; also a data-quality/typo win for a credit product keyed on passport/JSHSHIR.
- **Acceptance:** Within one onboarding flow, identity data entered once is not requested again as free-text; where the customer already exists, the modal prefills known fields.
- **Technical notes:** Prefill CustomerModal from the join submission / existing record; add customer pickers (already present in installments via `customerSearchPh`) consistently so phone/passport aren't re-typed.
- **References:** WCAG 2.2 SC 3.3.7 Redundant Entry (A)

### 140. Reflect the active step on the progress dots for assistive tech and orientation in InstallmentModal

- **Severity:** low · **Priority:** P3 · **Category:** Accessibility
- **Affected:** InstallmentModal.tsx:399-404,379 — progress dots / subtitle
- **Current:** Progress is conveyed by four `<span>` bars colored `bg-ink` vs `bg-line` (purely visual) plus a textual subtitle `${step+1}/${STEP_COUNT} · ${LABEL}`. The dots carry no role/aria, are not clickable to revisit completed steps, and the only programmatic position cue is the subtitle text.
- **Expected:** Expose the stepper semantically (e.g. `aria-current="step"`, an ordered list, or `role="progressbar"` with value/now/max) and consider allowing back-navigation to a completed step by clicking its dot.
- **Root cause:** Progress is decorative `<span>`s with color only; no ARIA, no interactivity.
- **UX rationale:** Step position and completion must be perceivable non-visually (WCAG 1.3.1, 1.4.1 use of color not sole means).
- **Business impact:** Accessibility gaps in the flagship flow weaken WCAG 2.2 conformance claims in due diligence.
- **Acceptance:** A screen reader announces the current step and total; color is not the only indicator of progress.
- **Technical notes:** 
- **References:** WCAG 2.2 SC 1.3.1, 1.4.1

### 141. Remove redundant duplicate close buttons and label the backdrop button in Modal

- **Severity:** low · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/components/ui/Modal.tsx:72-103; src/components/ui/FilterDrawer.tsx:40-48
- **Current:** Modal renders TWO controls both labelled "Close": a full-screen backdrop `<button aria-label="Close">` (line 73-77) AND the header X (line 96-102). The focus trap's first focusable element is therefore the invisible backdrop button, so initial focus + Shift+Tab land on a button whose only purpose is dismissal. The close labels are hardcoded English ("Close") while the rest of the kit is i18n'd.
- **Expected:** Make the backdrop a non-focusable `<div onClick>` (or `aria-hidden` with `tabindex=-1`) so the header X is the first/last trap stop; localize the X's `aria-label` via `t('common.close')`. FilterDrawer already localizes its backdrop label — Modal should match.
- **Root cause:** The backdrop was made a real button for click-to-close, but that also injected it into the focus order ahead of meaningful content.
- **UX rationale:** A keyboard user opening a dialog lands focus on a 100%-viewport "Close" button, not on the first field — confusing, and Shift+Tab from the first field hits Close again. Hardcoded "Close" reads as English to uz/ru users on SR.
- **Business impact:** The Modal is the single most-used overlay in the app; a focus-order quirk here is visible in any keyboard demo during DD.
- **Acceptance:** Opening a Modal focuses the first interactive element inside the body/header X (not the backdrop); close labels are localized.
- **Technical notes:** 
- **References:** WCAG 2.4.3 Focus Order; 3.1.2 Language of Parts

### 142. RowCard renders nested interactive elements and an unstyled raw anchor

- **Severity:** low · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/components/ui/RowCard.tsx:26-44
- **Current:** When `onClick` is set, the whole card becomes `<button>` wrapping `inner`, but `trailing`/`leftBadge` frequently contain their own buttons/badges → nested interactive controls (invalid HTML, unreliable for SR/keyboard). The `href` branch is a bare `<a href>` with no styling, no `focus-visible`, and no `transition`, unlike the button branch. There's no `hover`/`focus` ring on either wrapper beyond border/shadow.
- **Expected:** Use the "card is a link/button, actions are siblings" pattern (e.g. an overlay link or stop-propagation action zone), give the anchor the same interactive styling + focus-visible ring as the button branch.
- **Root cause:** The clickable wrapper was added around the full inner content without carving out the trailing-action slot, producing button-in-button nesting.
- **UX rationale:** Nested buttons make Tab order and SR announcement unpredictable (a trailing "delete" inside a row "button"), and the unstyled anchor variant has no visible focus state.
- **Business impact:** RowCard is a primary list primitive; nested-interactive markup is both an a11y violation and a latent click-handling bug surface across many pages.
- **Acceptance:** No interactive element nests inside the row's button/anchor; both clickable variants share focus-visible styling; trailing actions remain independently operable.
- **Technical notes:** 
- **References:** WCAG 4.1.2; HTML spec "no interactive content inside a button/anchor"

### 143. Sidebar nav is not a single tab-stop list and lacks a current-page aria marker

- **Severity:** low · **Priority:** P2 · **Category:** Accessibility
- **Affected:** src/components/layout/Sidebar.tsx:33-82
- **Current:** The `<aside>` has no `aria-label`, the `<nav>` no label, and active `NavLink`s rely solely on the `bg-ink text-white` style — there's no `aria-current="page"` (React Router's NavLink doesn't add it automatically here). Locked items render as a non-interactive `<div>` with a Lock icon but no `aria-disabled` or tooltip explaining why. Section headers (`kicker`) are plain `<div>`s, not associated with their group.
- **Expected:** `aria-label` on aside/nav, `aria-current="page"` on the active link, `aria-disabled`/title on locked rows, and group the section header with its items (e.g. `role="group" aria-labelledby`).
- **Root cause:** Navigation was styled visually first; the semantic markers (current, disabled, grouping) were not added.
- **UX rationale:** SR users can't tell which nav item is current (only sighted users see the dark pill) and hear locked items as plain text with no indication they're gated.
- **Business impact:** Primary navigation a11y is table-stakes for enterprise; missing `aria-current` is a standard audit finding on the most prominent component.
- **Acceptance:** Active sidebar item exposes `aria-current="page"`; locked items announce disabled state; nav has an accessible name.
- **Technical notes:** 
- **References:** WCAG 4.1.2; ARIA `aria-current`; navigation landmark labeling

### 144. Add apple-touch-icon, web app manifest, and richer favicon set

- **Severity:** low · **Priority:** P3 · **Category:** Branding
- **Affected:** frontend/index.html:5; frontend/public/ — site chrome
- **Current:** Only `<link rel="icon" type="image/svg+xml" href="/favicon.svg">`. No apple-touch-icon, no site.webmanifest, no PNG fallbacks. public/ holds a single favicon.svg. The app is installable-feeling (Telegram WebApp, mobile-first) but offers no home-screen icon or manifest.
- **Expected:** apple-touch-icon (180×180 PNG), a web manifest with name/theme-color/icons, and PNG favicon fallbacks for clients that don't render SVG icons.
- **Root cause:** Favicon was added as SVG-only; PWA/home-screen metadata was never authored.
- **UX rationale:** A mobile-first, Telegram-embedded product that can't pin a branded icon to a home screen looks unfinished beside premium peers.
- **Business impact:** Home-screen presence aids retention for a daily-use clerk tool; missing manifest also weakens "installable app" positioning in diligence.
- **Acceptance:** iOS "Add to Home Screen" shows a branded icon; manifest validates with name, theme-color, and icons.
- **Technical notes:** Generate icon set + site.webmanifest into public/; reference both in index.html head.
- **References:** web.dev — Add a web app manifest; Apple HIG — app icons

### 145. Make HowItWorks step numbers and Stats figures real proof, not decorative claims

- **Severity:** low · **Priority:** P3 · **Category:** Branding
- **Affected:** frontend/src/routes/marketing/LandingPage.tsx:230-251 — Stats
- **Current:** The Stats band shows `14 / 3 / 24/7 / 0%` for free-days, setup-minutes, reminders, hidden-fees. These restate marketing promises (already in the hero socialProof) rather than traction metrics (customers, GMV, contracts managed). There are no logos, testimonials, or customer counts anywhere on the landing.
- **Expected:** At least one form of social proof — a customer count, a testimonial, or partner/payment logos (Click/Payme/Humo/UzCard are already named in copy) — to substantiate the premium positioning.
- **Root cause:** The landing was built pre-traction; the Stats section recycles feature claims as faux-metrics.
- **UX rationale:** Linear/Stripe/Notion anchor trust with logos/testimonials/usage numbers; a stats band of restated promises feels thin against that bar.
- **Business impact:** Lack of any third-party validation is a notable gap for an acquirer assessing market traction and for prospects assessing legitimacy.
- **Acceptance:** Landing includes ≥1 genuine social-proof element (logo strip, testimonial, or verified usage stat).
- **Technical notes:** Add a payment-method logo strip and/or testimonial section; keep promise-chips in the hero only.
- **References:** Baymard / CXL — social proof on SaaS landings

### 146. Add empty/zero states to Billing usage cards instead of bare em-dashes

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** frontend/src/routes/tenant/BillingPage.tsx:107-118 — Billing
- **Current:** The "Faol bo'lib-to'lovlar" and "Joriy oy uchun" cards render `{b?.active_installments ?? '—'}` and `{b?.projected ? money(...) : '—'}` — a lone em-dash when data is absent or zero, with no context on whether it's loading, genuinely zero, or unavailable.
- **Expected:** Distinct states: a skeleton while `billing.isLoading`, a real "0" with a hint when there are no active credits, and the em-dash reserved only for true "not applicable."
- **Root cause:** A single nullish-coalesce to `'—'` conflates loading, empty, and zero.
- **UX rationale:** On the billing screen, "—" where a number should be reads as broken; a new tenant with zero contracts deserves an encouraging zero-state, not a dash.
- **Business impact:** Billing is a trust-critical surface; ambiguous placeholders there make the account feel unhealthy or buggy at exactly the moment the owner considers paying.
- **Acceptance:** While loading, the cards show skeletons; with zero active credits, they show "0" plus a short hint; the em-dash appears only when the value is truly unavailable.
- **Technical notes:** Branch on `billing.isLoading` for a skeleton; render `0` explicitly when the value is `0`; keep `'—'` only for null.
- **References:** Nielsen #1 (Visibility of system status); empty-state design

### 147. Demo/Contact forms post without a Terms/consent link beyond a bare data-use checkbox

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** frontend/src/routes/marketing/DemoPage.tsx:127-135; ContactPage.tsx:91-136 — public forms
- **Current:** DemoPage has a single consent checkbox `t.consent` ("Ma'lumotlarim sinov uchun ishlatilishiga roziman") with no link to the Privacy/Terms pages; ContactPage has no consent line at all before posting name+contact+message to `/contact/submit`.
- **Expected:** Consent text linking to /privacy (and /terms where applicable), consistent across both public lead forms, matching the privacy policy's stated 7-day data-rights commitment.
- **Root cause:** Consent was added ad hoc per form; no shared consent component links the legal pages.
- **UX rationale:** Collecting phone/email without a linked privacy basis is both a trust and a compliance gap, inconsistent with the detailed Privacy page that exists.
- **Business impact:** For a data-handling SaaS in diligence, lead-capture forms lacking linked consent is a flagged compliance/trust issue and a small conversion drag.
- **Acceptance:** Both Demo and Contact forms show consent copy linking to /privacy before submission.
- **Technical notes:** Add a shared consent snippet with linkified /privacy; include on ContactPage.
- **References:** GDPR-style lawful-basis consent patterns; Baymard form trust

### 148. Localize and theme the wizard option emojis/labels — hard-coded RU/UZ suffix strings bypass i18n

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** WelcomePage.tsx:280 — `{lng === 'ru' ? 'сум/мес' : 'soʻm/oy'}`; also 249,278 ternaries
- **Current:** Plan price unit is built inline as `lng === 'ru' ? 'сум/мес' : 'soʻm/oy'` rather than a translation key, and several labels switch on `lng` ternaries scattered through JSX. The currency unit elsewhere uses `t('billing.currency')`.
- **Expected:** All user-visible strings — including the "/month" unit — go through `t(...)` keys so translations are centralized and a third locale doesn't require code edits.
- **Root cause:** Ad-hoc locale ternaries were inlined instead of adding i18n keys for these microcopy fragments.
- **UX rationale:** Mixing `t()` and hand-coded language branches makes copy review error-prone and inconsistent (the rest of the app uses keys).
- **Business impact:** Scattered hard-coded locale strings are a maintainability/expansion red flag; an acquirer eyeing new-market expansion sees i18n debt.
- **Acceptance:** No user-visible language ternary remains in WelcomePage JSX; the price unit renders from a translation key in both locales.
- **Technical notes:** 
- **References:** i18n best practice (no inline locale branching), Nielsen Heuristic #4

### 149. Localize date formatting instead of hard-coding ru-RU grouping/dates

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** src/lib/format.ts:5 (`toLocaleString('ru-RU')`), :41 & :61 (`toLocaleDateString('ru-RU', …)` for the uz fallback path is fine, but ru path always ru-RU); FormFields.tsx:131 (`toLocaleString('en-US')` then space-swap)
- **Current:** `groupSpace` always uses `ru-RU` thousands grouping regardless of active locale; `MoneyInput.formatMoney` uses `en-US` then replaces commas — two different code paths produce the same "1 000 000" but via locale-hardcoded calls, and uz date months are a hand-rolled array while ru uses Intl. Number grouping is not driven by the active i18n locale.
- **Expected:** A single locale-aware number/date formatter keyed off `i18n.language`, so future locales (or a switch to NBSP grouping) are consistent and there's one source of truth.
- **Root cause:** Incremental formatters added per-need with hardcoded locale tags rather than reading the active locale.
- **UX rationale:** Today both locales coincidentally render "1 000 000", but the hardcoding is fragile and the duplicated en-US/ru-RU paths invite divergence (e.g. a future locale would get Russian grouping).
- **Business impact:** Low user-visible impact now, but a maintainability/i18n-correctness smell auditors note; cheap to consolidate.
- **Acceptance:** One formatter derives grouping and month names from `i18n.language`; MoneyInput and format.ts share it; output unchanged for uz/ru today.
- **Technical notes:** Derive `Intl.NumberFormat(localeTag)` / `Intl.DateTimeFormat(localeTag)` from the active locale; have MoneyInput reuse `money()` rather than its own en-US path.
- **References:** Localization best practice; ECMA-402 Intl

### 150. Localize hard-coded Uzbek strings in the Contract settings tab

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** frontend/src/routes/tenant/SettingsPage.tsx:191-211 — Settings / Contract
- **Current:** The ContractTab passes raw Uzbek literals straight to the UI with no `t()`: title "Shartnoma shabloni", hint "Tayyor, professional shartnoma shabloni avtomatik ishlatiladi…", "Tayyor shablon", "PDF ko'rish", and the "O'z HTML shablonni yuklash — tez orada" notice (lines 191-211). The rest of the page is fully i18n-wired (uz/ru).
- **Expected:** All visible Contract-tab copy goes through `t()` with uz/ru entries, matching every other tab.
- **Root cause:** This tab was written with inline strings and never tokenized, unlike its siblings.
- **UX rationale:** A Russian-locale owner opening the Contract tab sees an island of untranslated Uzbek, breaking the bilingual contract the app otherwise honors.
- **Business impact:** Inconsistent localization is an obvious polish gap that surfaces immediately in a Russian-language demo and signals uneven QA.
- **Acceptance:** Switching locale to `ru` translates every string in the Contract tab; no literal Uzbek remains in JSX.
- **Technical notes:** Extract the literals to `tenantSettings.contract*` i18n keys (uz/ru) and wrap with `t()`.
- **References:** i18n completeness; Nielsen #4 (Consistency & standards)

### 151. Make the live calculation preview labels explain markup/interest, not just total/principal/monthly

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** InstallmentModal.tsx:742-746,797-806 — live calc panel / Stat
- **Current:** The dark calc panel shows three numbers — Total, Principal, Monthly — with no breakdown of how markup/interest moved `total` above `goodsTotal`, and no count of how many monthly payments (`monthly × months`). When `calcFormula` is markup/annuity/differentiated the user can't see the financing delta.
- **Expected:** Show the financing component (e.g. "Ustama/Foiz: +X so'm") and clarify monthly as "× {months} oy", so the owner understands the markup they are charging the customer.
- **Root cause:** The `Stat` panel renders only `total`, `principal`, `monthly` from `computeSchedule`; the markup/interest delta and term count are not surfaced.
- **UX rationale:** Transparency of the computed financing reduces pricing mistakes and disputes (Nielsen #1; explainability of money math).
- **Business impact:** Owners mis-set markup without seeing its effect, harming both their margins and end-customer fairness — a governance concern in due diligence.
- **Acceptance:** With markup 10% selected, the panel shows the added markup amount and the number of monthly payments.
- **Technical notes:** 
- **References:** Nielsen #1, transparency heuristics

### 152. Replace the broken "Hozirgi taxмин" interpolation key in the billing upgrade suggestion

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** frontend/src/routes/tenant/BillingPage.tsx:165 — Billing
- **Current:** The upgrade-recommendation default copy is `'Hozirgi taxмин: {{cur}} → {{plan}}: {{price}}'` — the word "taxмин" mixes Latin "tax" with Cyrillic "мин" (a typo for "taxmin"). This is the literal default string shipped when the i18n key is missing.
- **Expected:** Clean Uzbek "Hozirgi taxmin: …" (all Latin) and proper uz/ru translations for the key.
- **Root cause:** A mojibake/typo baked into the `defaultValue` of the `t()` call.
- **UX rationale:** Garbled text on the upsell line — the one sentence designed to convert the owner to a higher plan — undermines the very message meant to drive revenue.
- **Business impact:** A visible character-set glitch on the monetization CTA is both a polish failure and a conversion leak on the expansion-revenue path acquirers scrutinize.
- **Acceptance:** The suggestion line reads correctly in uz and ru with no mixed-script characters.
- **Technical notes:** Fix the literal to "taxmin" and supply proper `billing.suggestCompare` translations.
- **References:** Copy QA; conversion-copy hygiene

### 153. Show the entered top-up amount and provider in the confirm button so the owner verifies before paying

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** TopUpModal.tsx:99-104 — primary action button
- **Current:** The button reads only "Yuborish" / "To'lash" with no amount echo. For card transfers the user uploads a receipt for a sum they typed at the top; nothing re-confirms the amount near the action.
- **Expected:** Echo the amount in/near the primary button (e.g. "To'lash · {money(amt)} so'm") so the value is confirmed at the point of commitment.
- **Root cause:** Button label is a static verb; `amt` is not interpolated.
- **UX rationale:** Showing the consequential value at the action reduces wrong-amount payments (Nielsen #1/#5).
- **Business impact:** Wrong-amount top-ups create reconciliation/support overhead and refund friction.
- **Acceptance:** Entering 500 000 shows the amount on/beside the pay button.
- **Technical notes:** 
- **References:** Nielsen #5, payment-flow best practice

### 154. Standardize politeness register (вы-form + honorific) across customer copy

- **Severity:** low · **Priority:** P3 · **Category:** Copy
- **Affected:** uz/ru `welcome.greeting` ("Salom, {{name}} 👋" / "Здравствуйте, {{name}} 👋"), `client.greeting` ("Salom, {{name}}" / "Здравствуйте, {{name}}"), `welcome.customer.body` ("Sizni qaysidir do'kon kutyaptimi?"), `client.dueTodayMsg` ("Bugun to'lash kerak" / "Нужно оплатить сегодня")
- **Current:** Register is inconsistent: warm informal "Salom" + emoji on the welcome hub vs. the more formal "Здравствуйте", and imperative debt nudges like "Bugun to'lash kerak" / "Нужно оплатить сегодня" use a blunt obligation tone, while other strings use polite forms ("Iltimos", "Hurmatli mijoz").
- **Expected:** A defined voice for the customer fintech — consistently polite вы-form in RU, courteous Uzbek (e.g. "Bugun to'lov muddati keldi" rather than "to'lash kerak"), applied uniformly to greetings, due-date and overdue messaging.
- **Root cause:** Strings authored at different times without a tone/voice guide; debt-collection phrasing defaulted to bluntness.
- **UX rationale:** For a credit product, tone around money owed strongly affects trust and repayment willingness; mixed register feels unpolished and can read as cold or scolding.
- **Business impact:** Brand perception and customer-relationship quality — a soft but real factor in a consumer-lending acquisition's UX review.
- **Acceptance:** A short voice guideline exists; greetings and due/overdue copy follow one register; RU uses вы-form throughout; debt nudges are courteous, not commanding.
- **Technical notes:** Audit `client.*`, `welcome.*`, reminder templates (`tenantSettings.tpl_*`) for register; soften imperatives (e.g. dueTodayMsg → "Bugun to'lov kuni" / "Сегодня день платежа").
- **References:** Nielsen #10 Match between system and real world; voice/tone consistency

### 155. Badge tone set lacks an "info" tone and StatusBadge maps unknowns to silent neutral

- **Severity:** low · **Priority:** P2 · **Category:** Design System
- **Affected:** src/components/ui/Badge.tsx:4-14,32-43
- **Current:** `BadgeTone` is `neutral|accent|success|warn|danger|dark` — no informational (blue) tone. `STATUS_TONE` maps a fixed list; any status not in the map silently `?? 'neutral'` and the label falls back to the raw key via `t('status.${status}', status)`. Several statuses overload `accent` (orange) for `demo/open/scheduled/sending` where an info/blue tone would read more correctly.
- **Expected:** Add an `info` tone (blue, with `-soft`/`-strong` tokens) and ensure new statuses get an explicit mapping; consider a dev warning when a status falls through to neutral.
- **Root cause:** The tone palette was defined to the then-known statuses; growth (broadcast `sending`, billing states) reused `accent` and unmapped statuses degrade silently.
- **UX rationale:** Using brand-orange for informational states (scheduled/sending) conflates "brand action" with "in progress," and an unmapped status showing a raw key is an invisible failure.
- **Business impact:** Status badges are the primary state language across lists; an incomplete tone vocabulary forces semantic overloading that reviewers notice as the system scales.
- **Acceptance:** An `info` tone exists with AA `-strong` text token; adding a new status without a mapping is caught (test or dev warn) rather than rendering the raw key.
- **Technical notes:** 
- **References:** Material 3 color roles; design-system tone completeness

### 156. Button/Badge 'dark' variant name collides with darkMode theming semantics

- **Severity:** low · **Priority:** P3 · **Category:** Design System
- **Affected:** frontend/src/components/ui/Button.tsx:5,18 (Variant 'dark' = bg-ink text-white); frontend/src/components/ui/Badge.tsx:5,13 (BadgeTone 'dark' = bg-ink text-white); call sites: DetailModal.tsx:51, LandingPage.tsx:62,362; conceptual clash with tailwind.config.js:4 darkMode:'class'
- **Current:** A `dark` variant/tone meaning 'ink-colored fill' exists on Button and Badge, colliding conceptually with darkMode:'class' and making future dark-mode work ambiguous (does variant='dark' mean a theme or a fill color?). These are the only two component-level uses of the literal token name 'dark'.
- **Expected:** Rename the ink-fill variant/tone (e.g. to 'inverse' or 'ink') so 'dark' is reserved for theming, and update all call sites.
- **Root cause:** The high-emphasis ink fill was named 'dark' descriptively before dark-mode theming semantics were considered.
- **UX rationale:** Unambiguous component API names reduce developer error and make the design system self-documenting; reusing 'dark' for two different concepts violates consistency (Nielsen heuristic #4).
- **Business impact:** A naming clash is minor in isolation but compounds in DD as evidence of weak naming governance; it is a trivially fixable quick win and reduces risk when dark mode is eventually wired (see dead-darkMode finding).
- **Acceptance:** No component Variant/BadgeTone is named 'dark'; the inverse/ink fill has a non-theme name and all call sites (DetailModal.tsx:51, LandingPage.tsx:62,362) compile and render unchanged.
- **Technical notes:** Rename Variant/BadgeTone 'dark'→'inverse' (or 'ink') in Button.tsx and Badge.tsx records; grep call sites for variant="dark"/tone="dark" and update.
- **References:** Design-system component API naming conventions; Nielsen heuristic #4 Consistency & standards

### 157. No tokenized categorical chart palette for Donut/Spark/ProgressRing series

- **Severity:** low · **Priority:** P3 · **Category:** Design System
- **Affected:** frontend/src/components/ui/Donut.tsx:32 (Cell fill=s.color, caller-supplied); frontend/src/components/ui/Spark.tsx; frontend/src/components/mobile/primitives.tsx:148 (ProgressRing fill var(--c-accent)); recharts ^2.13.0 in frontend/package.json:27; no --c-chart-* tokens in globals.css
- **Current:** Charts and rings draw from the single brand --c-accent plus ad-hoc per-slice colors passed in by callers (Donut consumes s.color). There is no defined multi-series categorical palette, so multi-segment donuts/sparklines must improvise colors with no guarantee of distinguishability or contrast across screens.
- **Expected:** Add a documented categorical chart palette (--c-chart-1..n) with adjacent-contrast and color-blind guarantees plus a tokenized grid/axis/no-data color, consumed by Donut/Spark and recharts theming.
- **Root cause:** Charts were added against the brand color and per-call colors without a dedicated data-viz palette layer in the token system.
- **UX rationale:** Data viz needs distinguishable, accessible, consistent series colors (including for color-blind users); a single accent cannot encode multiple categories, and color-only encoding can fail WCAG SC 1.4.1.
- **Business impact:** Reports and dashboards are a selling surface; ad-hoc chart colors look inconsistent and can mislead. A tokenized palette is a hallmark of mature analytics UIs.
- **Acceptance:** A --c-chart-* token set exists and is consumed by all chart components; adjacent series meet 3:1 luminance contrast and remain distinguishable under a color-blindness simulator.
- **Technical notes:** Add --c-chart-* to globals.css and a shared chartColors array; pass it to recharts <Cell>/series fills in Donut.tsx:32 and Spark.tsx, and to ProgressRing in primitives.tsx.
- **References:** Material 3 data-visualization color guidance; WCAG 2.2 SC 1.4.1 Use of Color; WCAG 2.2 SC 1.4.11 Non-text Contrast

### 158. Standardize back-affordance: header back-chevron vs inline "Orqaga" pill are used inconsistently

- **Severity:** low · **Priority:** P3 · **Category:** Design System
- **Affected:** InstallmentDetailPage.tsx:55-62 (h-10 w-10 icon button) vs PayPage.tsx:252-254 / PayoffPage.tsx:85-87 / ReceiptUploadPage.tsx:122-124 (inline `-ml-2 ... text-[12px] text-muted` text pill)
- **Current:** The detail page uses a 40×40 icon-only back button top-left; the pay/payoff/receipt pages use a small inline "← Orqaga" text link (`px-2 py-2.5 text-[12px]`). Two different back patterns across sibling screens in the same flow.
- **Expected:** One canonical back affordance across all client subpages (ideally the Telegram BackButton when inside TG, with a single consistent in-DOM fallback), so the nav anchor is in a predictable place and size.
- **Root cause:** Each page hand-rolled its own back control instead of a shared `<SubpageBack>` primitive; mobile/primitives.tsx has no back component (MobileHeader's back is unused by these flows).
- **UX rationale:** A consistently placed/sized back control reduces cognitive load and supports muscle memory across a multi-screen payment flow.
- **Business impact:** Visual/behavioral inconsistency across a 4-screen flow is exactly what a design-system reviewer flags as "no shared component layer."
- **Acceptance:** All client subpages share one back component with identical placement/target size (and defer to Telegram BackButton inside TG).
- **Technical notes:** 
- **References:** Material 3 (Top app bar navigation icon), Nielsen Heuristic #4 (Consistency)

### 159. Unify Overview "Recent payments" hand-built grid with the shared row pattern and make it actionable

- **Severity:** low · **Priority:** P3 · **Category:** Design System
- **Affected:** frontend/src/routes/tenant/OverviewPage.tsx:176-184 — Overview
- **Current:** Recent payments are rendered as a bespoke `grid grid-cols-[1fr_120px_100px_80px]` of non-interactive `<li>` rows (line 177), unlike the "Needs attention" list directly above which uses clickable `<button>` rows (line 150). The recent-payments rows aren't clickable and don't open the payment detail, and the fixed pixel grid will clip long customer names.
- **Expected:** Recent-payment rows reuse the same interactive row treatment, are clickable to open the payment, and use a flexible layout consistent with the rest of the app.
- **Root cause:** One-off grid markup instead of the shared RowCard/row component used elsewhere.
- **UX rationale:** Two adjacent lists on the same dashboard behaving differently (one clickable, one inert) is an inconsistency, and a dead-end "recent payments" list wastes the natural drill-in expectation.
- **Business impact:** Inconsistent, non-reusable dashboard markup raises maintenance cost and reads as lower craft in a design review.
- **Acceptance:** Recent-payment rows are clickable (open the payment), visually match the Needs-attention rows, and don't clip long names.
- **Technical notes:** Render recent payments via the shared row component with `onClick` opening the payment detail; use flexible columns.
- **References:** Nielsen #4 (Consistency & standards); component reuse

### 160. Unify search-input implementation — UsersPage and Catalog ModelsTab hand-roll a search box instead of reusing SearchInput

- **Severity:** low · **Priority:** P3 · **Category:** Design System
- **Affected:** src/routes/platform/UsersPage.tsx:64-73; src/routes/platform/CatalogPage.tsx:359-364 — search fields
- **Current:** A shared `SearchInput` exists and is used by Tenants (TenantsPage.tsx:71) and Catalog's Categories/Brands tabs. Yet UsersPage builds its own `<Search>`-icon + `<input className={cn(inputCls,'pl-9')}>` (UsersPage.tsx:66-72) and ModelsTab does the same inside its FilterDrawer (CatalogPage.tsx:360-364). Behavior also differs: Users' search has no debounce (refetches per keystroke via `setQ`), while Tenants debounces 250 ms (TenantsPage.tsx:35).
- **Expected:** One `SearchInput` (with built-in debounce) used everywhere a search field appears.
- **Root cause:** Some search fields predate or sidestep the shared component; debounce policy isn't centralized.
- **UX rationale:** Inconsistent debounce means Users hammers the API on every keystroke while Tenants doesn't; visually the boxes also differ subtly. Centralizing fixes both.
- **Business impact:** Minor polish + needless API load; a small but visible inconsistency in DD.
- **Acceptance:** Users and Catalog ModelsTab use the shared SearchInput; typing in Users debounces before refetch.
- **Technical notes:** Replace the bespoke inputs with `<SearchInput>`; ensure SearchInput debounces internally (or wrap with the same 250 ms used in Tenants).
- **References:** DRY; Nielsen #4

### 161. Surface in-app billing self-service instead of routing top-ups to Telegram support

- **Severity:** low · **Priority:** P3 · **Category:** Enterprise
- **Affected:** src/routes/tenant/BillingPage.tsx:58-61 (insufficient-balance → "contact @MuddatoSupport"), :121-128 (prepaid balance display, no in-app top-up/checkout); no payment-method/card UI (grep "checkout|card on file" → none)
- **Current:** BillingPage shows a prepaid balance and settles invoices from it, but when the balance is insufficient the only guidance is to contact `@MuddatoSupport` on Telegram to top up. There is no in-app top-up, stored payment method, or self-serve plan change.
- **Expected:** In-app self-service billing: add funds / pay invoice via a checkout flow, manage a payment method, and view/download invoices without leaving the app.
- **Root cause:** Top-up was implemented as a manual, support-mediated process; the UI only reads balance and settles, never funds.
- **UX rationale:** Routing a paying customer to a human support chat to add money is high-friction and erodes trust in the billing surface.
- **Business impact:** Self-serve billing is expected of any modern SaaS (Stripe-powered) and directly affects conversion/retention; manual top-ups don't scale and are flagged in commercial due diligence.
- **Acceptance:** A tenant with insufficient balance can add funds in-app and immediately settle the open invoice, then download a receipt — no Telegram handoff.
- **Technical notes:** Add a top-up/checkout flow (payment provider integration) wired to the existing balance/invoice endpoints; surface invoice PDF download via `downloadReport`.
- **References:** Stripe Billing self-serve; Nielsen #3

### 162. Add a discoverable cross-link so platform admins reach the impersonated tenant flow consistently with self-home redirect

- **Severity:** low · **Priority:** P3 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/router.tsx:332-335 — persona shells; /Users/muxammad/Projects/Muddato/frontend/src/components/layout/AppShell.tsx:19-36 — ImpersonationBanner
- **Current:** Entering a tenant is only possible via the TenantDetailDrawer ("impersonate") flow; the `ImpersonationBanner` exit hardcodes `nav('/${lng}/platform/overview')`. `PersonaGuard allow={['tenant']}` redirects a platform admin who navigates to `/:locale/tenant/*` directly to their platform home (personaHome) unless `impersonating && activeTenantId` is set. There is no breadcrumb/state showing which persona surface you are on for cross-shell jumps.
- **Expected:** Provide a consistent, visible affordance (banner already exists) and ensure direct `/tenant/*` URL entry while impersonating is honored; document/guard that a stale deep link to a tenant page doesn't silently bounce to platform overview without explanation.
- **Root cause:** Persona resolution depends on transient `impersonating`/`activeTenantId` store state that lags on cold reload (see PersonaGuard comment about #36), so a refreshed `/tenant/*` URL during impersonation can resolve to `platform` and redirect.
- **UX rationale:** Silent persona redirects with no message violate visibility of system status; an admin who refreshes a tenant page and lands on platform overview has no idea why.
- **Business impact:** Confusing cross-persona transitions raise support friction for the operator role; minor but visible during demos.
- **Acceptance:** Refreshing a `/tenant/*` URL while impersonating keeps the tenant view (or shows a clear "session expired, re-enter tenant" message) rather than an unexplained bounce.
- **Technical notes:** Persist `impersonating`/`activeTenantId` rehydration before PersonaGuard resolves (the store already gates on `me && !storeMe`); add a toast/redirect notice when a guard bounces a deep link.
- **References:** Nielsen #1 (visibility of system status)

### 163. Add deep-page breadcrumbs (or a stable Back) to client drill-downs that currently rely only on browser/nav-(-1)

- **Severity:** low · **Priority:** P3 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/client/InstallmentDetailPage.tsx:56-61, PayPage.tsx:252, PayoffPage.tsx:85, ReceiptUploadPage.tsx:122 — Client drill-downs
- **Current:** Every client subpage uses `onClick={() => nav(-1)}` for Back, and MobileBottomNav is hidden on subpages (`isSubpagePath`). There are no breadcrumbs anywhere outside SettingsShell/CatalogPage; the only orientation is a single back arrow.
- **Expected:** For multi-hop chains (detail → pay → receipt, detail → payoff → pay) provide a stable destination (e.g. Back to the contract detail, not `nav(-1)` which can land on a now-stale provider tab) or a small breadcrumb so users know where Back goes.
- **Root cause:** `nav(-1)` pops history blindly; after `openExternalLink` to a payment provider and return, the history stack may not point at the expected page.
- **UX rationale:** On three-level flows a single ambiguous Back arrow is weak orientation; users on phones lose the sense of place when the bottom nav is also hidden.
- **Business impact:** Minor confusion on the payment path can cause drop-off in the repayment funnel.
- **Acceptance:** From any client subpage, Back lands on the logically-parent screen deterministically (e.g. the contract detail), not an arbitrary prior history entry.
- **Technical notes:** Replace `nav(-1)` on the deeper screens with explicit `nav(/me/installments/${id})`; optionally add a lightweight breadcrumb above the hero.
- **References:** Nielsen #3 (user control & freedom), #6 (recognition)

### 164. Make the 404 NotFound route locale-aware and offer a path back into the app

- **Severity:** low · **Priority:** P3 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/router.tsx:338,344-354 — global 404
- **Current:** `<Route path="*" element={<NotFound />} />` renders `<div class="kicker">404</div><h1>{t('common.notFound')}</h1>` — a dead-end with no link home, no locale prefix awareness, and no persona-aware "back to dashboard"/"back to site" action.
- **Expected:** The 404 should offer at least one navigation action (Home for visitors, dashboard for authenticated users) and respect the current locale, so a mistyped/stale deep link isn't a terminal screen.
- **Root cause:** NotFound is a minimal text block with no actions or routing back.
- **UX rationale:** A 404 with no escape violates user control & freedom; users hitting a stale shared link are stranded.
- **Business impact:** Broken/old links (common from Telegram messages) dead-ending hurts re-engagement and looks unfinished in a demo.
- **Acceptance:** The 404 page renders a working link to the locale-correct landing (or dashboard if a session exists).
- **Technical notes:** Add a `<Link to={token ? personaHome(...) : '/uz'}>` action to NotFound; read locale from params/i18n.
- **References:** Nielsen #3 (user control & freedom), #9

### 165. Pass allItems to MobileBottomNav from ClientShell to future-proof client overflow and match AppShell

- **Severity:** low · **Priority:** P3 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/components/layout/ClientShell.tsx:35 — Client shell
- **Current:** `<MobileBottomNav items={navItems} alwaysShow />` — no `allItems` prop, so `moreItems` is `[]` and the "More" sheet never appears. AppShell passes `allItems={sidebarItems}` (AppShell.tsx:66). CLIENT nav currently has only 2 items, so no page is hidden today — but the orphaned `/me/privacy` route (separate finding) is exactly the kind of page the More sheet exists to surface.
- **Expected:** ClientShell should pass the full client nav as `allItems` so any page beyond the 4 quick tabs (e.g. privacy) is reachable via "More", consistent with the other three shells.
- **Root cause:** ClientShell predates/omits the `allItems` wiring that AppShell added for overflow.
- **UX rationale:** Consistency across persona shells; without it, adding any 5th client page silently makes it unreachable on mobile.
- **Business impact:** Low now, but a latent reachability bug that would bite the moment the client app grows — relevant to maintainability assessment.
- **Acceptance:** Adding a third client nav item makes it appear in the bottom-nav "More" sheet rather than becoming unreachable.
- **Technical notes:** Thread the full `sidebarFor('client',...)` list into ClientShell and pass it as `allItems`; ClientShell currently only receives the 4-item bottom list.
- **References:** Nielsen #4 (consistency & standards)

### 166. Reduce burial of Settings/Profile and over-exposure of rare actions in the persona sidebars

- **Severity:** low · **Priority:** P3 · **Category:** IA/Navigation
- **Affected:** /Users/muxammad/Projects/Muddato/frontend/src/routes/_navConfig.ts:27-28,45-46 — Platform & Tenant nav (secManage)
- **Current:** Both PLATFORM and TENANT bury `settings` and `profile` at the very bottom of a long flat "Boshqaruv/secManage" group (Platform: catalog, plans, admins, audit, settings, profile; Tenant: staff, billing, import, settings, profile). Profile (which also holds Logout per TopBar comment #60) and Settings sit below rarely-used items like `audit`/`import`. The bottom-nav exposes only daily tabs, so on mobile these reach via "More".
- **Expected:** Group account-level actions (Profile, Settings, Logout) into a clearly separated account cluster (e.g. pinned to the bottom with a divider, or under the user avatar) so a high-frequency destination like Profile/Logout isn't visually equal to one-off admin tools.
- **Root cause:** Single flat "secManage" section mixes account actions with rare operational tools without a dedicated account group.
- **UX rationale:** Profile/Settings/Logout are accessed across sessions; placing them last in a 6-item management list increases scan time and recall load.
- **Business impact:** Minor efficiency cost; affects perceived polish of the admin IA in evaluation.
- **Acceptance:** Profile/Settings/Logout are visually distinguished from operational admin items (separate section or avatar menu) in both platform and tenant shells.
- **Technical notes:** Introduce an `account` section (or move profile/settings under the TenantContextCard/avatar); keep slugs stable.
- **References:** Nielsen #8 (aesthetic & minimalist design), #7 (flexibility & efficiency)

### 167. Add a success toast/confirmation after StockPanel adjustment instead of silently clearing the form

- **Severity:** low · **Priority:** P3 · **Category:** Microinteractions
- **Affected:** StockModal.tsx:63-78 — StockPanel submit
- **Current:** After a successful `adjustStock`, the code invalidates queries and clears `qty`/`reason` (lines 73) but shows no confirmation. The only signal is the history list re-rendering with a new row. There is no `toast`/"Saqlandi" indicator like ChannelPrefs has.
- **Expected:** Show a brief success indicator (toast or inline "Saqlandi") on a completed stock movement, consistent with other save actions.
- **Root cause:** Success branch resets inputs without dispatching feedback.
- **UX rationale:** For inventory accuracy, the operator needs confirmation the movement was recorded (Nielsen #1).
- **Business impact:** Uncertainty leads to duplicate stock adjustments, corrupting inventory counts that feed low-stock alerts.
- **Acceptance:** Applying a stock-in shows a success confirmation and the cleared form.
- **Technical notes:** 
- **References:** Nielsen #1

### 168. Show the Plans cap (5/5) state and disabled affordance with an inline explanation, not a toast on click

- **Severity:** low · **Priority:** P3 · **Category:** Microinteractions
- **Affected:** src/routes/platform/PlansPage.tsx:39-43,54 — Plans header
- **Current:** When 5 plans exist, the desktop "Yangi tarif" button is `disabled`, and the mobile add handler is removed; but the *reason* (max 5) only appears as a `toast.info` fired from `onAdd` — which on desktop can never fire because the button is disabled and unclickable. So a desktop operator sees a dead, unexplained disabled button with no tooltip or inline note; the subtitle shows `5/5` but nothing ties the disabled state to it.
- **Expected:** The disabled Add button carries a tooltip/inline hint ("Maksimal 5 ta tarif") so the cap is self-explanatory without clicking.
- **Root cause:** Cap messaging lives only in the click handler, which the disabled state suppresses on desktop.
- **UX rationale:** A disabled control with no explanation is a known dark pattern; users don't know if it's a bug or a limit.
- **Business impact:** Minor, but a polish gap visible on a core configuration screen.
- **Acceptance:** Hovering the disabled Add button (or adjacent text) explains the 5-plan cap without a click.
- **Technical notes:** Add `title`/tooltip on the disabled Button when `atCap`, or render an inline hint near the `5/5` subtitle.
- **References:** Nielsen #1 Visibility; NN/g disabled-button guidance

### 169. Standardize the open-popover transition; dropdowns appear with no enter animation

- **Severity:** low · **Priority:** P2 · **Category:** Microinteractions
- **Affected:** Select.tsx:96-97; MultiSelect.tsx:97-98; DatePicker.tsx:90-91; DateRangePicker.tsx:109-110; TimePicker.tsx:58-59; EmojiPicker.tsx:119-120; mobile/primitives.tsx:40 (FilterMenu)
- **Current:** Every popover mounts instantly via `{open && (<div className="absolute … shadow-pop">)}` — there is no opacity/scale enter transition, no exit animation (the node is removed synchronously), and the chevron's `rotate-180` is the only motion. The Modal likewise appears with no fade/scale on the panel or backdrop.
- **Expected:** A shared popover wrapper with a short (~120ms) fade+scale-from-trigger enter, gated by `prefers-reduced-motion`, applied uniformly to all dropdowns and the Modal backdrop/panel.
- **Root cause:** Popovers conditionally render with no transition utility; each was built without entrance motion and there's no shared animated-popover component.
- **UX rationale:** Abruptly-appearing menus feel cheaper and make it harder to perceive where the panel came from; a subtle, consistent transition is a baseline polish cue enterprise buyers expect.
- **Business impact:** Motion polish is a visible quality signal in demos; six inconsistent, motionless popovers read as unfinished next to the otherwise refined visual design.
- **Acceptance:** All dropdowns and the Modal animate in with a consistent short transition that is suppressed under reduced-motion.
- **Technical notes:** 
- **References:** Material 3 motion; HIG "Motion"; WCAG 2.3.3 Animation from Interactions

### 170. Disable wheel-scroll value changes and add max validation to StockModal quantity input

- **Severity:** low · **Priority:** P3 · **Category:** Mobile
- **Affected:** StockModal.tsx:105-107 — quantity input
- **Current:** Quantity is a raw `<input type="number" min={0}>` with no `inputMode`, no max, and no wheel guard. For an `inventory` (count) kind it represents the counted total; a scroll over the focused field on desktop or a number-spinner mis-tap silently changes the count.
- **Expected:** Use numeric inputMode text input with explicit parsing/clamping (as MoneyInput does) and prevent wheel-driven mutation; for `inventory` kind, consider showing current stock for reference.
- **Root cause:** Direct `type=number` usage without the project's numeric-input safeguards.
- **UX rationale:** Same `type=number` pitfalls as the InstallmentModal numeric fields; counts feeding inventory must be deliberate.
- **Business impact:** Accidental count changes corrupt inventory truth.
- **Acceptance:** Scrolling over the focused quantity field does not change its value on desktop.
- **Technical notes:** 
- **References:** MDN type=number guidance

### 171. Lift the receipt-upload submit into a sticky, keyboard-aware CTA like the Pay page

- **Severity:** low · **Priority:** P3 · **Category:** Mobile
- **Affected:** ReceiptUploadPage.tsx:202-209 — submit button; contrast with PayPage.tsx:342-355
- **Current:** The Pay page pins its CTA in a sticky bar; the Receipt page's "Chekni yuborish" is a plain in-flow `<button className="mt-6 ...">` at the bottom of a column that includes a tall image preview (`max-h-[420px]`). With a large preview the submit can sit below the fold and, when the amount field is focused, under the keyboard.
- **Expected:** The receipt submit uses the same sticky, safe-area/keyboard-aware CTA treatment so it's always reachable regardless of preview height.
- **Root cause:** The two sibling forms diverged — only Pay got the sticky-CTA pattern.
- **UX rationale:** Consistency across the payment flow and guaranteed reachability of the terminal action; a buried submit after a tall image is a known mobile-form pitfall.
- **Business impact:** An unreachable submit on the cash path directly costs completed receipt uploads; the inconsistency with Pay also looks unfinished.
- **Acceptance:** With a tall receipt preview and/or the keyboard open, "Chekni yuborish" remains visible and tappable above the safe area.
- **Technical notes:** 
- **References:** Material 3 (Bottom actions), Apple HIG (Keyboard)

### 172. Mobile Today hero stat tiles and dark received card lack loading skeletons (layout shift)

- **Severity:** low · **Priority:** P3 · **Category:** Mobile
- **Affected:** frontend/src/routes/staff/TodayPage.tsx:48-62 — Today mobile
- **Current:** The mobile dark "received today" hero and the two StatTiles render `money(s?.received_today ?? 0)` and `String(s?.pending_count ?? 0)` immediately, defaulting to 0 while `todayQ.isLoading`. The desktop KPIs get `<SkeletonKpis>` (line 64-66) but the mobile path shows 0s that then jump to real values.
- **Expected:** Mobile hero/tiles show a skeleton (or muted placeholder) during load, matching the desktop treatment, so the clerk never sees a misleading "0 so'm received" that snaps to the real number.
- **Root cause:** The loading branch wraps only the desktop KPI grid; the mobile hero is rendered unconditionally with 0 fallbacks.
- **UX rationale:** Flashing "0 so'm received today" then a real figure is both a layout shift and a momentary false statement on the clerk's primary screen.
- **Business impact:** Mobile is the clerk's main surface; a "0 received" flash undermines confidence in the day's numbers at a glance.
- **Acceptance:** On slow network, mobile hero/tiles show skeletons until data resolves; no 0→value flash.
- **Technical notes:** Gate the mobile hero/tiles on `todayQ.isLoading` with a small skeleton, mirroring SkeletonKpis.
- **References:** Material 3 — Loading & skeletons; CLS best practice

### 173. PrivacyPage ignores safe-area insets and the app's mobile column width

- **Severity:** low · **Priority:** P3 · **Category:** Mobile
- **Affected:** PrivacyPage.tsx:54 — root `max-w-md space-y-5 p-4`
- **Current:** PrivacyPage wraps in `max-w-md ... p-4` with a flat 16px pad and no `env(safe-area-inset-*)` handling, unlike ClientShell (which reserves top inset) and the sheets that use `pb-[max(16px,env(safe-area-inset-bottom))]`. The page also duplicates the `mx-auto max-w-md` that ClientShell already provides.
- **Expected:** Privacy content respects bottom/top safe-area insets consistent with the rest of the client surface and doesn't re-wrap the column ClientShell already centers.
- **Root cause:** The page was added (#248) with generic padding and didn't adopt the shell's inset conventions.
- **UX rationale:** On notched devices the erasure/export buttons can sit under the home indicator; inconsistent insets across screens read as uneven craftsmanship.
- **Business impact:** Safe-area regressions on a legally-significant screen (GDPR export/erasure) are a poor look in compliance-sensitive diligence.
- **Acceptance:** On a notched device the Privacy actions clear the home indicator; the page width matches sibling client screens with no double-centering.
- **Technical notes:** 
- **References:** Apple HIG (Safe areas / layout margins), CSS env() safe-area-inset

### 174. Add keepPreviousData to all paginated/filtered list queries to avoid blank flashes

- **Severity:** low · **Priority:** P3 · **Category:** Performance
- **Affected:** src/lib/queries.ts — only usePlatformUsers:1146 sets `placeholderData: (prev) => prev`; useTenantCustomers:263, useTenantInstallments, usePlatformTenants and others do not
- **Current:** Only `usePlatformUsers` keeps previous data while refetching. Other list hooks have no `placeholderData`, so changing a filter/search/page replaces the list with a `SkeletonList` (DataTable.tsx:66) and the content jumps.
- **Expected:** All paginated/filtered list queries set `placeholderData: keepPreviousData` so the prior results stay visible (dimmed) during refetch, eliminating the skeleton flash on every keystroke/filter change.
- **Root cause:** The keepPreviousData pattern was applied to one query and not generalized.
- **UX rationale:** Flashing skeletons on each filter toggle feels unstable; persisting prior rows during refetch reads as instant.
- **Business impact:** Small perceived-performance win that compounds across the most-used screens; contributes to the "snappy" impression evaluators score.
- **Acceptance:** Typing in the Customers search keeps the current rows visible (slightly dimmed) until new results arrive, with no skeleton flash between keystrokes.
- **Technical notes:** Add `placeholderData: keepPreviousData` (TanStack v5) to useTenantCustomers/useTenantInstallments/usePlatformTenants/usePlatformAudit; optionally dim the list while `isFetching`.
- **References:** TanStack Query keepPreviousData/placeholderData; Nielsen #1

### 175. Split the 807-line InstallmentModal out of the route chunk and lazy-load on open

- **Severity:** low · **Priority:** P3 · **Category:** Performance
- **Affected:** src/routes/tenant/_modals/InstallmentModal.tsx (807 lines), statically imported at src/routes/tenant/InstallmentsPage.tsx:34 (`import { InstallmentModal } from './_modals/InstallmentModal'`)
- **Current:** The heaviest interactive surface (807-line InstallmentModal, with the financing calculator) is statically imported into InstallmentsPage, so it ships inside the InstallmentsPage lazy chunk and parses on page load even though it's only shown when the user clicks "new installment." Sibling modals (ProductModal, CustomerModal) are similarly eager.
- **Expected:** Lazy-load the modal on first open via `React.lazy` + `<Suspense>`, so the install-list view paints faster and the modal code is fetched only when needed.
- **Root cause:** Modals are co-located and statically imported by their pages; only top-level routes use `lazy()` (router.tsx).
- **UX rationale:** First meaningful paint of the list is what matters; the expensive create-form should defer until intent is shown.
- **Business impact:** Marginal but real on Telegram-webview/low-end devices; tightening the largest interactive chunk improves perceived speed in the demo environment.
- **Acceptance:** The InstallmentsPage chunk shrinks measurably; the modal loads with a brief inline spinner on first "create," then is cached.
- **Technical notes:** `const InstallmentModal = lazy(() => import('./_modals/InstallmentModal'))` and render inside `<Suspense fallback={<PageLoading/>}>` only when open; apply the same to ProductModal/CustomerModal.
- **References:** web.dev "Code-split with React.lazy"; Vite manualChunks docs

### 176. Give legal pages a table of contents / anchored sections for scannability

- **Severity:** low · **Priority:** P3 · **Category:** UI/Visual
- **Affected:** frontend/src/routes/marketing/legal/LegalPage.tsx:44-60 — Terms/Privacy/Refund/Cookies
- **Current:** LegalPage renders sections as a flat `space-y-8` list of `<h2>` + `<p>` with no anchor IDs, no in-page table of contents, and no last-updated visibility until the very bottom (`Действует с …`). Terms has 8 sections with no way to deep-link a clause.
- **Expected:** Numbered sections with `id` anchors and a sticky/inline TOC, plus the effective date near the top, so a buyer's counsel can cite "Section 6 — Limitation of liability".
- **Root cause:** The shared LegalPage was built as a simple stacked renderer without anchors or navigation.
- **UX rationale:** Premium SaaS legal pages (Stripe, Notion) are anchored and linkable; flat text signals a checkbox-compliance afterthought.
- **Business impact:** During acquisition legal review, clause-linkable, dated, well-structured policies materially speed diligence and signal maturity.
- **Acceptance:** Each legal section has a stable anchor; a TOC links to them; effective date is visible above the fold.
- **Technical notes:** Slug each heading into an `id`; render a TOC from `data.sections`; move the updated date into the intro block.
- **References:** Stripe/Notion legal page patterns

### 177. Inconsistent dropdown selected-state visuals between Select (dark fill) and MultiSelect (faint tint)

- **Severity:** low · **Priority:** P3 · **Category:** UI/Visual
- **Affected:** src/components/ui/Select.tsx:124-127; src/components/ui/MultiSelect.tsx:125-128
- **Current:** In Select, the chosen option is high-contrast `sel ? 'bg-ink text-white'`, and the keyboard-active row is `bg-ink/5`. In MultiSelect, a selected option is `sel ? 'bg-ink/5 text-ink'` — the SAME `bg-ink/5` used for the active row — so selected and merely-hovered/active options are visually identical except for the tiny check box, and a selected+active row has no combined emphasis.
- **Expected:** Give MultiSelect a distinct selected treatment (e.g. accent-soft background or a left accent bar) clearly separable from the active/hover tint, mirroring the contrast Select provides.
- **Root cause:** MultiSelect reused the active-row tint for the selected state to avoid a fully-dark row, but collided the two states onto one color.
- **UX rationale:** In a multi-select, distinguishing "already chosen" from "currently highlighted" at a glance is essential; identical backgrounds force users to scan tiny checkmarks to read their selections.
- **Business impact:** Sibling components with divergent selection semantics is exactly the inconsistency a design-system audit flags; it also slows real filtering work.
- **Acceptance:** Selected vs. active options in MultiSelect are visually distinct, and a selected+active option shows combined emphasis.
- **Technical notes:** 
- **References:** Nielsen Consistency & Standards; ARIA listbox visual state

### 178. KpiCard default/null tone silently renders a green "success" dot

- **Severity:** low · **Priority:** P2 · **Category:** UI/Visual
- **Affected:** src/components/ui/KpiCard.tsx:22-27
- **Current:** `const dotTone = tone==='success'?'bg-success' : ... : tone==='accent'?'bg-accent' : 'bg-success';` — the final fallback for `tone='default'` is `bg-success` (green), so a neutral KPI with no semantic tone shows a green status dot implying "good".
- **Expected:** The `default` tone should map to a neutral dot (e.g. `bg-muted`/`bg-line`), reserving green strictly for an explicit `success` tone.
- **Root cause:** The ternary chain has no `default` branch; it falls through to the same value as `success`.
- **UX rationale:** A status dot is a semantic signal; coloring every untagged KPI green tells the operator "everything is healthy" even for purely informational metrics (e.g. total customers), which is misleading.
- **Business impact:** Dashboards are the first screen in any product demo; green dots on neutral KPIs misrepresent state and erode trust in the data layer during DD.
- **Acceptance:** A KpiCard with no `tone` prop renders a neutral (non-green) dot; only `tone="success"` is green.
- **Technical notes:** 
- **References:** Nielsen "Match between system and real world"; semantic color usage

### 179. Make the Customers desktop table sortable/usable on the same columns the mobile card omits

- **Severity:** low · **Priority:** P3 · **Category:** UI/Visual
- **Affected:** frontend/src/routes/tenant/CustomersPage.tsx:104-145, 219-232 — Customers
- **Current:** Desktop shows a 6-column DataTable (name, phone, doc, status, telegram, joined). The mobile path renders a separate RowCard list (line 219-232) that collapses phone/passport/jshshir into one truncated `subtitle` and drops the Telegram-linked and status-sort affordances entirely. The two layouts are maintained independently, so a column added to one isn't reflected in the other.
- **Expected:** A single source of column truth driving both layouts, so mobile users can at least see/act on the same key attributes (e.g. Telegram-linked state, which gates reminders) rather than a lossy concatenated subtitle.
- **Root cause:** Desktop (`cols`) and mobile (`RowCard`) are hand-duplicated; the mobile subtitle is a `filter(Boolean).join(' · ')` that silently truncates.
- **UX rationale:** The Telegram-linked badge is decision-relevant (it determines whether a reminder will reach the customer) yet is invisible on mobile, the product's primary form factor.
- **Business impact:** Divergent dual layouts double maintenance cost and create capability gaps between platforms — a code-health and consistency concern in DD.
- **Acceptance:** The Telegram-linked status is visible on the mobile customer row; adding a column to the shared definition appears in both layouts.
- **Technical notes:** Derive both the DataTable and the mobile RowCard from one column/field config; surface the Telegram badge as a `leftBadge`/trailing element on mobile.
- **References:** Nielsen #4 (Consistency & standards); DRY component design

### 180. Pricing CTA scrolls 5 plan cards into a cramped xl:grid-cols-5 with no billing-period or value framing

- **Severity:** low · **Priority:** P3 · **Category:** UI/Visual
- **Affected:** frontend/src/routes/marketing/LandingPage.tsx:295-373 — Pricing cards
- **Current:** Plans render in `grid ... xl:grid-cols-5`, so on common laptop widths five priced cards compress; each shows only monthly price with `soʻm/oy` and four spec rows. There's no monthly/annual toggle (despite the Refund page describing annual subscriptions) and no "most value" framing beyond the single popular ribbon.
- **Expected:** A monthly/annual toggle (annual is referenced in refund policy), comfortable card sizing, and a brief value line per tier so a buyer can self-select without the comparison matrix.
- **Root cause:** Cards are data-driven from plans with a fixed 5-col grid and monthly-only price; annual pricing isn't exposed despite existing in policy.
- **UX rationale:** Five equally-weighted dense cards make tier selection harder; absent annual pricing hides a likely better-value option that the refund policy already promises.
- **Business impact:** Pricing clarity is a top conversion driver; cramped, monthly-only cards both depress conversion and understate ACV (no annual upsell surfaced).
- **Acceptance:** Pricing offers monthly/annual toggle; cards remain readable at 1280px; each tier has a one-line value framing.
- **Technical notes:** Add a billing-period toggle reading price_annual if present; cap visible cards or widen grid; add tier tagline from copy.
- **References:** Stripe/Linear pricing pages — annual toggle + clear tier value

### 181. Show a payment-method icon/brand instead of a generic card glyph for Click vs Payme

- **Severity:** low · **Priority:** P3 · **Category:** UI/Visual
- **Affected:** PayPage.tsx:319-321; PayoffPage.tsx:153 — method rows
- **Current:** Both online providers render the identical `<CreditCard size={20} className="text-accent" />` — `m.method === 'click'` and `m.method === 'payme'` map to the same icon, distinguished only by the text label.
- **Expected:** Each provider shows its own recognizable mark (Click / Payme brand logo or a distinct colored badge), so users scan by familiar logo rather than reading.
- **Root cause:** A placeholder lucide icon was used for all card methods and never replaced with provider branding.
- **UX rationale:** In Uzbekistan, Click and Payme are strong consumer brands; users pick by logo recognition far faster than by reading. Identical icons defeat the purpose of a visual list.
- **Business impact:** Generic icons on a market where Click/Payme branding is universal looks unlocalized and unfinished to a regional acquirer.
- **Acceptance:** The method list shows distinct, recognizable Click and Payme marks; cash retains its banknote icon.
- **Technical notes:** 
- **References:** Material 3 (List item leading visuals), Jakob's Law (brand familiarity)

### 182. Unify progress-track tint: desktop LinearProgress uses bg-ink/8 while mobile/SegmentProgress tracks use bg-ink/10

- **Severity:** low · **Priority:** P3 · **Category:** UI/Visual
- **Affected:** src/components/ui/ProgressBar.tsx:31 — LinearProgress track `bg-ink/8`; inconsistent with the equivalent mobile progress track at src/components/mobile/primitives.tsx:179 (`bg-ink/10`) and the SegmentProgress empty cell at src/components/ui/ProgressBar.tsx:15 (`bg-ink/10`).
- **Current:** The desktop LinearProgress unfilled track is rendered at 8% ink opacity (`bg-ink/8`), whereas every other progress track in the codebase — the mobile linear track (mobile/primitives.tsx:179) and the desktop SegmentProgress hollow cells (ProgressBar.tsx:15) — uses 10% (`bg-ink/10`). The track IS visible (Tailwind v3.4.13 compiles the arbitrary `/8` opacity modifier via color-mix against `--c-ink`), so this is a subtle tint mismatch, not a broken/invisible element.
- **Expected:** Standardize the unfilled progress track to a single opacity token; change ProgressBar.tsx:31 to `bg-ink/10` so all linear and segmented progress tracks share one tint.
- **Root cause:** `/8` was typed for this one track while sibling components used `/10`; both compile fine under Tailwind v3, so the divergence was never visually obvious. The repeated `bg-ink/10` literal is not centralized, so drift is easy.
- **UX rationale:** Consistent track shading is part of the rhythmic, systematized feel that distinguishes a premium product surface; a 2% difference between two adjacent progress patterns reads as accidental rather than intentional.
- **Business impact:** Purely cosmetic polish; minimal adoption/trust impact. Matters only as a fit-and-finish signal in a design-system review.
- **Acceptance:** All progress tracks (desktop linear, mobile linear, desktop segmented hollow cells) use the same ink-opacity utility; visual diff shows identical unfilled-track shading across components.
- **Technical notes:** Note: the original audit claim that `bg-ink/8` produces no class / an invisible track is FACTUALLY WRONG for Tailwind v3.4.13 (confirmed in package.json) — arbitrary opacity modifiers like `/8` are valid and compile via color-mix. The only real issue is the 8% vs 10% inconsistency. Consider extracting the track color into a shared component/util to prevent future drift.
- **References:** Nielsen heuristic #4 Consistency and standards; Tailwind CSS v3.x opacity modifiers (arbitrary values supported, no fixed scale restriction)

### 183. Add a density toggle (comfortable/compact) for data-heavy operators

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** src/components/ui/DataTable.tsx (fixed `px-5 py-4`/`py-3` paddings), app-wide (grep "density|compact.?mode" → 0 product matches)
- **Current:** Row and cell padding is hard-coded in DataTable (e.g. `px-5 py-4`, header `py-3`); there is no user-controlled density. No density/compact setting exists anywhere.
- **Expected:** A persistent density toggle (comfortable/compact) that reduces row height/padding so more rows fit on screen for heavy operators.
- **Root cause:** Spacing is baked into class names with no variant prop or global setting.
- **UX rationale:** Operators scanning hundreds of installments benefit from compact rows; mobile-first users prefer comfortable — both audiences exist.
- **Business impact:** Density toggles ship in Linear/Notion/Gmail/Airtable; minor but a noticed polish gap for power users in a buyer demo.
- **Acceptance:** Toggling "Compact" reduces visible row height and persists across sessions and pages.
- **Technical notes:** Add a `density` value to a UI-prefs zustand slice (persisted) and a `density` prop to DataTable selecting padding scales; expose the toggle in profile/settings or the table toolbar.
- **References:** Material 3 density; Gmail display-density

### 184. Add a loading/disabled state to StockModal's Apply while invalidations resolve and guard double-submit

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** StockModal.tsx:114-118,63-78 — Apply button
- **Current:** The Apply button is disabled only on `busy`, which is a local `useState` flipped after the click handler starts (`setBusy(true)` at line 67, after a synchronous validation early-return). Unlike TopUpModal, which uses the synchronous `useSubmitGuard` ref to block fast double-taps before re-render, StockPanel relies on post-async state and a fast double-tap can fire two `adjustStock` calls.
- **Expected:** Use the existing `useSubmitGuard` one-shot ref (as TopUpModal does) so a double-tap cannot record two stock movements.
- **Root cause:** Guarding on `busy` state alone, which only disables after the request has started.
- **UX rationale:** Stock movements are quantity-mutating; the codebase already standardises this exact protection via `useSubmitGuard`.
- **Business impact:** Double-recorded inventory movements corrupt stock counts; inconsistent guarding is a QA red flag.
- **Acceptance:** Rapidly double-tapping Apply records exactly one movement.
- **Technical notes:** Replace `busy` useState with `useSubmitGuard().run`/`pending`.
- **References:** internal consistency, race-condition prevention

### 185. Add a visible required-field marker on Customer step and reflect the gate in the progress UI

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** InstallmentModal.tsx:407-486,366-368 — Customer step
- **Current:** Customer selection is mandatory (`stepValid = step===0 ? !!customerId`) and blocks Next, but there is no label/asterisk indicating it's required; the only feedback is the disabled Next button and a submit-time `errCustomerRequired`. The progress dots (lines 400-404) show position but never mark a step as complete/incomplete.
- **Expected:** Label the customer section as required and/or show inline guidance ("Davom etish uchun mijoz tanlang"); optionally render step completion state in the progress indicator (check vs current vs upcoming).
- **Root cause:** The section header is a plain uppercase caption with no required affordance; progress dots encode only `i <= step`.
- **UX rationale:** Users should understand why Next is disabled (Nielsen #1/#5); a pure disabled button without explanation is a known anti-pattern.
- **Business impact:** New owners stall on the first step not knowing what's blocking them, raising onboarding drop-off on the primary flow.
- **Acceptance:** On the Customer step with nothing selected, the UI states that a customer is required; the progress indicator distinguishes completed from pending steps.
- **Technical notes:** 
- **References:** Nielsen #1, #5; Material 3 stepper

### 186. Confirm the InstallmentModal "Add new customer/guarantor" inline forms don't strand the user on validation

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** InstallmentModal.tsx:189-216,427-437 — inline add-customer/guarantor
- **Current:** `addNewCustomer`/`addNewGuarantor` early-return silently when name/phone are blank (`if (!newC || !newC.full_name.trim() || !newC.phone.trim()) return;`). The button is disabled in that state for the customer form, but the failure mode (e.g. server reject) routes to the shared wizard-level `err` banner, which renders only on the Terms step's section or at the very bottom — far from the inline form on the Customer step.
- **Expected:** Show add-customer/guarantor errors inline next to the sub-form, not via the wizard-level `err` that may render out of context.
- **Root cause:** `setErr` is a single wizard-wide state; the inline forms reuse it.
- **UX rationale:** Error proximity (WCAG 3.3.1); a customer-step failure surfacing near the calc footer is disorienting.
- **Business impact:** Walk-in customer creation is a fast-sale path; misplaced errors slow it.
- **Acceptance:** A failed inline customer-add shows the message within the customer sub-form.
- **Technical notes:** 
- **References:** WCAG 2.2 SC 3.3.1, Nielsen #1

### 187. Customers/Sales search lacks a clearable input and result-count feedback

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** frontend/src/routes/staff/CustomersPage.tsx:57-61, SalesPage.tsx:75-78 — search
- **Current:** Search is a plain `<SearchInput value onChange>` with a 250ms debounce; on no match it renders only `t('common.noResults','Topilmadi')`. There's no visible "X of Y" count for an active query, and clearing requires manually deleting text (no clear button confirmed in usage here).
- **Expected:** While searching, show a result count ("12 natija"/"12 результатов") and a one-tap clear; "no results" should restate the query and offer to clear it.
- **Root cause:** The list renders count only in the header subtitle (total), not the filtered result count, and the no-results branch is a static string.
- **UX rationale:** A clerk scanning for one customer benefits from immediate "found N" feedback and fast reset; static "Topilmadi" gives no recovery path.
- **Business impact:** Faster lookup at the counter is core to clerk throughput; small search affordances compound across a busy day.
- **Acceptance:** Active search shows a live result count and a clear control; no-results state offers a clear action.
- **Technical notes:** Surface `shown.length`/`rows.length` near the list when a query is active; add a clear button to SearchInput.
- **References:** Nielsen — Visibility of system status

### 188. Disable or guard the empty "Apply" affordance and clarify Filter drawer reset semantics

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** frontend/src/components/ui/FilterDrawer.tsx:50-53 — shared filter drawer (Customers/Installments/Payments/Products)
- **Current:** The drawer footer is always "Tozalash" (Clear) + "Qo'llash" (Apply), but filters apply live as the user taps pills (state updates immediately), so "Qo'llash" only closes the drawer — it implies a deferred apply that doesn't exist. "Tozalash" resets but the drawer stays open with no confirmation of what changed.
- **Expected:** Either truly defer application until "Apply" (so changes can be cancelled), or relabel the primary button to "Yopish"/"Done" since application is already live, to avoid implying a commit step.
- **Root cause:** Filter pills mutate page state on click while the footer presents a commit/apply mental model, mismatching the real behavior.
- **UX rationale:** An "Apply" button that does nothing but close mis-sets expectations — users may think their pill taps weren't applied until they press it, or that they can back out by not pressing it.
- **Business impact:** Subtle but pervasive: this drawer is the filter entry point on four core list pages, so the mismatch erodes confidence in filtering across the whole operator console.
- **Acceptance:** Either filter changes are staged and only take effect on "Apply" (with cancel-on-close), or the button reads "Done"/"Yopish" and there's no implied commit.
- **Technical notes:** Pick one model — buffer filter state inside the drawer and commit on Apply, or rename the button and treat taps as live.
- **References:** Nielsen #2 (Match between system and real world); Nielsen #5 (Error prevention)

### 189. Disable the Home "Pay now" hero button when there is genuinely nothing payable

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** HomePage.tsx:122-129 — hero pay button
- **Current:** The hero pay button renders whenever `hasOpen` (any open installment exists) and routes to `firstOpen`'s pay page regardless of whether anything is due — even when `due_today === 0` and the hero already shows a 0 amount. It always reads "To'lash".
- **Expected:** When there's an open installment but nothing currently due, the CTA either says "To'lovni oldindan qilish" (pay ahead) to set expectations, or is de-emphasized — so the label matches the actual outcome.
- **Root cause:** The button's visibility is gated only on existence of an open installment, not on payable amount/state.
- **UX rationale:** A primary CTA that contradicts the 0-amount headline above it creates a momentary "wait, pay what?" — small but repeated friction on the most-seen screen.
- **Business impact:** Tightening the hero's logic sharpens the app's flagship screen; minor but visible polish in a demo.
- **Acceptance:** With nothing due, the hero CTA either communicates "pay ahead" or is visually secondary, never a plain "To'lash" over a 0 amount.
- **Technical notes:** 
- **References:** Nielsen Heuristic #2 (Match between system and real world)

### 190. Disable the Save button on CustomerModal/ProductModal when required fields are empty

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** CustomerModal.tsx:128-130, ProductModal.tsx:184-186 — primary Save button
- **Current:** The Save button is only disabled while `busy` (loading). With an empty required name/phone (Customer) or no catalog model/price (Product), Save is fully enabled and the user only learns of the problem via a submit-time `setErr` banner at the bottom of the form. The `<input required>` HTML attribute is present but server-driven validation messages still appear as a generic banner.
- **Expected:** Disable Save (or visually de-emphasise it) until the minimal required fields are non-empty, matching InstallmentModal's `disabled={!stepValid}` pattern; keep the error banner for server-side failures.
- **Root cause:** Save `disabled` is bound only to `busy`; no client-side required-field gate.
- **UX rationale:** Preventing an obviously invalid submit is better than reactive error messaging (Nielsen #5 error prevention).
- **Business impact:** Reduces failed-submit round-trips and the perception of a "form that fights you" on daily-use CRUD.
- **Acceptance:** With an empty required name, the Customer Save button is disabled until a name is entered.
- **Technical notes:** 
- **References:** Nielsen #5

### 191. Don't dump operators on the unfiltered list when an Overview deep-link finds nothing

- **Severity:** low · **Priority:** P2 · **Category:** UX
- **Affected:** frontend/src/routes/tenant/OverviewPage.tsx:105-110; InstallmentsPage.tsx:58-76, 225-230 — Overview → Installments
- **Current:** The Overview KPI tiles deep-link to `/tenant/installments?status=overdue|active`. Installments seeds its filter from `?status` and renders an empty state if no rows match. But the KPIs (`overdue_uzs`, `due_today_uzs`) come from `useTenantOverview` while the list comes from `useTenantInstallments` — a non-zero "Due today" tile can land the user on an "all clear / no results" list if the two sources momentarily disagree, with no explanation of the mismatch.
- **Expected:** The drill-through target should reconcile with the KPI that drove it (same data source/definition), or the empty state should explain "no contracts match this filter" with a one-tap clear, rather than implying the KPI lied.
- **Root cause:** KPI aggregates and the list query are independent endpoints with potentially different freshness/definitions; the empty state gives no hint that a filter is responsible.
- **UX rationale:** Tapping "Overdue: 4.2M so'm" and seeing an empty list is a credibility break — the user can't tell if it's a bug, a stale number, or a filter.
- **Business impact:** KPI-to-list inconsistency on the money dashboard undermines trust in the numbers, the most scrutinized surface in any financial-product demo.
- **Acceptance:** A non-zero overdue KPI always drills to a non-empty overdue list (same definition); if genuinely empty, the empty state names the active filter and offers "Tozalash".
- **Technical notes:** Derive the KPI counts and the list from one source/definition; in the empty state, when `searchParams.status` is set, show the filter and a clear-filter button.
- **References:** Nielsen #1 (Visibility of system status); Nielsen #2 (Match system & real world)

### 192. Filter drawer footer implies a draft/commit model that doesn't exist (filters apply live)

- **Severity:** low · **Priority:** P2 · **Category:** UX
- **Affected:** src/components/ui/FilterDrawer.tsx:50-53 (footer: Clear=onClear, primary Apply=onClose); consumers apply live, e.g. src/routes/tenant/CustomersPage.tsx:179-192 (RadioGroup onChange={setStatusFilter}, DateRangeGroup onChange={setDatePreset} mutate state immediately; onClear resets without closing).
- **Current:** Filter children call onChange immediately, so options take effect the instant the user taps them. Yet the footer presents a primary 'Qo‘llash' (Apply) that only calls onClose() (the filters are already applied), and a 'Tozalash' (Clear) that resets state but leaves the drawer open. The buttons signal a draft-until-Apply model that the code does not implement.
- **Expected:** Footer labels and behavior match the live-apply model. Simplest: relabel the primary action to t('common.done')/'Yopish' (Done/Close) so it reads as 'close', not 'run the filter'. Optionally have Clear close after resetting, or — if a draft model is desired — refactor children to local draft state committed on Apply and discarded on dismiss. Verified consistent across Customers/Payments/Products/etc. which all share the drawer.
- **Root cause:** A generic Clear/Apply drawer footer (commit pattern) was paired with filter children that apply live; the two interaction models were never reconciled when the component was reused across list pages.
- **UX rationale:** Mismatched signifiers break the user's mental model: a primary button labeled 'Apply' implies results have not yet updated, so users may hesitate, tap it expecting it to 'run', or distrust that the live-updated list reflects their selection. This adds avoidable cognitive load on a control reused on every list page.
- **Business impact:** Low-severity but pervasive friction — the drawer appears on every tenant/staff/platform list page (Customers, Payments, Products, Installments, Sales, Tenants, Catalog, Audit). The inconsistency is the kind of polish gap reviewers cite when benchmarking against Linear/Stripe, though it does not block any task.
- **Acceptance:** On every page using FilterDrawer, the footer's primary action reads as a close/done affordance consistent with live-apply (or the model is converted to true draft-commit). A user can confirm selections take effect without a separate 'Apply' step, and the labels do not imply otherwise. No regression to the active-filter count badge.
- **Technical notes:** One-line fix: change line 52 to <Button variant="primary" ... onClick={onClose}>{t('common.done', 'Tayyor')}</Button>, and optionally make Clear call onClose() after onClear so 'Tozalash' both resets and dismisses. Strings live in i18n (common.apply/common.clear/common.close already exist; add common.done).
- **References:** Nielsen heuristic #2 (Match between system and the real world) and #4 (Consistency and standards)

### 193. FilterDrawer "Apply" is a no-op alias of close, while RadioGroup/CheckGroup mutate live

- **Severity:** low · **Priority:** P2 · **Category:** UX
- **Affected:** src/components/ui/FilterDrawer.tsx:50-53,60-159
- **Current:** The footer renders `Clear` and a primary `Apply` button, but `Apply` is `onClick={onClose}` — identical to dismissing the drawer — because the contained `RadioGroup`/`CheckGroup`/`DateRangeGroup` call `onChange` immediately on every tap (no staged/draft state). So "Apply" implies a commit step that doesn't exist.
- **Expected:** Either make the controls write to draft state that "Apply" commits (and "Clear"/dismiss discards), or drop the misleading "Apply" button and keep live-filtering with just "Clear".
- **Root cause:** The drawer footer was modeled on an apply/cancel pattern, but the inner controls were wired for live filtering, leaving "Apply" semantically empty.
- **UX rationale:** A prominent primary "Apply" that does nothing different from closing teaches users a false model (they may think filters won't take effect until Apply), and there's no way to cancel changes already applied live.
- **Business impact:** A primary CTA with no real function is a credibility ding in a hands-on review and signals a half-finished interaction contract.
- **Acceptance:** Either Apply commits staged filter changes (and dismiss discards), or the redundant Apply button is removed; behavior matches the label.
- **Technical notes:** 
- **References:** Nielsen "Match system and real world"; clear affordance of commit vs. live

### 194. Give long form modals (EditPlan, CategorySchema, ModelModal) section navigation or grouping affordances

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** src/routes/platform/_modals/EditPlanModal.tsx:110-170; src/routes/platform/CatalogPage.tsx:479-524 — heavy form modals
- **Current:** EditPlanModal stacks name/price + a 5-row limits/overage grid + ~10 feature switches + 4 landing flags in one scrolling `max-w-2xl` modal body; ModelModal stacks category/brand/name + dynamic variant axes. With the Modal's sticky footer (Modal.tsx:105) the primary action stays visible, but there is no in-modal section nav, no progressive disclosure, and on a small viewport the operator scrolls a long undifferentiated form. The four landing flags (is_public, is_contact_sales, etc.) sit unlabeled as a flat switch grid (EditPlanModal.tsx:158).
- **Expected:** Group these into collapsible sections or a tabbed modal (Pricing / Limits / Features / Visibility), and add a one-line group header explaining the landing flags.
- **Root cause:** Forms grew organically into a single flat column.
- **UX rationale:** Long flat forms increase error rate and cognitive load; an acquirer's plan/catalog config is precisely where clarity matters.
- **Business impact:** Dense, ungrouped config forms read as power-user-only and raise onboarding/training cost.
- **Acceptance:** EditPlanModal presents its fields in labeled sections/tabs; the visibility flags have an explanatory header.
- **Technical notes:** Introduce lightweight section headings or a tab strip inside the modal body; the content already separates cleanly into 4 groups.
- **References:** Material 3 forms; Nielsen #8 Aesthetic & minimalist

### 195. Give the Payments stat cards and top-up queue the same loading/error treatment as the list

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** src/routes/platform/PaymentsPage.tsx:35-63,136-143 — Payments
- **Current:** The two top stat cards read `d?.collected_this_month_uzs ?? 0` and render `money(0)` during load and on error — so a failed payments fetch shows a confident "0 so'm collected / 0 pending" before/instead of the list's `ErrorCard`. The TopupReviewSection returns `null` when `items.length === 0` (line 143) which also hides it identically whether the query is still loading, errored, or genuinely empty.
- **Expected:** Stat cards show a skeleton while loading and don't assert "0" on error; the top-up section distinguishes loading/error from truly-empty.
- **Root cause:** Nullish-coalescing to 0 conflates "no data yet / failed" with "real zero," and the section's null-return collapses three states into one.
- **UX rationale:** Displaying "0 collected" on a transient failure misrepresents financial state — the most trust-sensitive number on the page.
- **Business impact:** Financial figures that read as real zeros during failures are a credibility hazard in a payments oversight tool.
- **Acceptance:** On a failed payments fetch, the stat cards do not display a definitive "0 so'm"; loading shows skeletons.
- **Technical notes:** Gate the stat values on `q.isSuccess`; render skeletons during `isLoading` and dashes on `isError`.
- **References:** Nielsen #1 Visibility of system status

### 196. Persist the manual "Yangilash" result and unify it with the bounded poll

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** PayPage.tsx:137-143 (`refresh`) vs 99-100 (`recheck`)
- **Current:** There are two separate re-check paths: `refresh()` (waiting phase) does a one-shot status GET and sets state but does NOT restart the poll; `recheck()` (exhausted phase) restarts the bounded poll via `pollNonce`. A user who taps "Yangilash" during the waiting phase gets a single check and then the existing poll timer continues independently — two code paths with subtly different behavior for the same user intent.
- **Expected:** One consistent "check now" action that both fetches immediately and (re)arms the poll, so manual and automatic checking don't diverge.
- **Root cause:** The waiting-phase refresh was added separately from the exhausted-phase recheck; they were never consolidated.
- **UX rationale:** Same button label ("Yangilash"/"Tekshirish"), same intent, two behaviors invites subtle "I tapped refresh and nothing changed" confusion.
- **Business impact:** Duplicated, divergent status-check logic on the payment path is the kind of inconsistency a code reviewer flags; consolidating reduces maintenance surface.
- **Acceptance:** A single recheck handler is used in both phases; tapping it fetches immediately and resets the poll cadence.
- **Technical notes:** 
- **References:** Nielsen Heuristic #4 (Consistency and standards)

### 197. ProfilePage save uses a custom catch instead of the app's standard apiErrorMessage helper

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** frontend/src/routes/shared/ProfilePage.tsx:69-72 — Profile save
- **Current:** `saveDetails` catches with a bespoke shape `const e = ex as { response?: { data?: { detail?: string } } }; toast.error(e.response?.data?.detail ?? t('common.errorLoading'))`, whereas the auth/staff flows use the shared `apiErrorMessage(err)` (LoginPage, SignupPage, PaymentsPage). On error it also shows `common.errorLoading` ("error loading") for a save action.
- **Expected:** Use `apiErrorMessage` for consistent, network-aware messages and a save-specific fallback ("Saqlab bo'lmadi"), not "error loading".
- **Root cause:** Profile predates or diverged from the shared error helper; the fallback key was copied from a load context.
- **UX rationale:** Inconsistent error parsing means some failures (network/timeouts) show generic text here but specific text elsewhere; "error loading" on save is semantically wrong.
- **Business impact:** Minor, but inconsistent error handling across screens is a code-quality smell auditors notice and a small polish gap for users.
- **Acceptance:** Profile save errors render via apiErrorMessage with a save-appropriate fallback string.
- **Technical notes:** Import and call `apiErrorMessage(ex)`; add a `profile.saveError` key.
- **References:** DRY error handling; Nielsen — Consistency

### 198. Show delivery progress for broadcasts rather than blocking on a synchronous send

- **Severity:** low · **Priority:** P3 · **Category:** UX
- **Affected:** frontend/src/routes/tenant/BroadcastsPage.tsx:157-171 — Broadcasts
- **Current:** `submit` calls `create.mutateAsync(...)` and, on resolve, toasts `{{count}} ta mijozga yuborildi` using the returned `sent_count`. The compose button shows a single spinner until the whole send resolves. For a large customer base this is a long blocking wait with no incremental progress, and a `sending`/`scheduled` status exists in the model (queries.ts:555) but the UI treats send as instant.
- **Expected:** Submitting enqueues the broadcast and closes the modal immediately, with the row showing a live "sending" status and progress; the final reach updates asynchronously.
- **Root cause:** The compose flow awaits a synchronous send and only reflects terminal `sent`/`failed`, not the in-flight `sending` state the data model supports.
- **UX rationale:** Blocking the owner on a mass-send to thousands of Telegram users is poor feedback design and risks the user thinking it hung and resubmitting.
- **Business impact:** Broadcasts are a retention/marketing lever; a send flow that appears to freeze on large audiences discourages use of a sticky engagement feature.
- **Acceptance:** Sending to a large audience closes the modal promptly, the new row shows "sending" with progress, and reach counts update without a blocking spinner.
- **Technical notes:** Make create return immediately with a `sending` row; poll/subscribe for `sent_count`/`failed_count`; surface the `sending` status in `StatusPill`.
- **References:** Nielsen #1 (Visibility of system status); async job UX
