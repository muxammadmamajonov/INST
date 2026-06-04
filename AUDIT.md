# Muddato — Production-Readiness Audit (10M-user launch scenario)

**Auditor:** multi-agent deep audit (12 specialist auditors over the real source, each with an adversarial verification pass on P0/P1 findings) + manual source verification of the pivotal claims.
**Date:** 2026-06-04 · **Branch:** `main` @ `0b1b869`
**Scope:** backend (FastAPI/aiogram, 15.7k LOC), frontend (React/Vite, 23.5k LOC), 65 Alembic migrations, infra assumptions (Fly.io + Cloudflare Pages + Supabase + Upstash + archive.org).

> Methodology note: the workflow's adversarial verifier **refuted or downgraded 14 findings** (e.g. "platform-admin privilege escalation via invitations" and "support==super_admin role hierarchy" were both **refuted to P3** — the guards and audit logs the original auditors claimed were missing actually exist). Those are **not** presented as blockers below. Conversely, manual verification **upgraded** the archive.org PII finding back to **P0** (the verifier only checked the receipt path). Severities here reflect the post-verification truth.

---

## 1. Executive summary

Muddato is a **well-structured, feature-complete product prototype** with genuinely strong fundamentals in the places that usually rot first: money is handled with `Decimal` end-to-end, payment webhooks (Click two-phase, Payme JSON-RPC) use constant-time HMAC and `with_for_update()` row locks, provider secrets are encrypted at rest, Telegram OAuth and WebApp `initData` are HMAC-verified server-side, and multi-tenant isolation is **consistently enforced** through a single `resolve_tenant()` gate. The codebase is clean, layered (api / services / models / schemas), and the migration history shows deliberate hardening rounds (`r59` idempotency, `r60` cron locks, `r61` secret encryption, `r62/63` tz-aware, `r64` db hardening).

It is **not production-ready for a 10,000,000-user launch**, and not because of sloppy code — because of **infrastructure and operability**: it runs on a single 512 MB Fly machine with a 10-connection DB pool and an **in-process scheduler that cannot be horizontally scaled**, it is **operationally blind** (Sentry configured but never initialized, structlog imported but never configured, no metrics/tracing/alerting, no CI), and it has a **P0 privacy breach** — customer passport / national-ID photos are uploaded to **public, searchable archive.org**.

**Verdict: usable internal/early-beta product; ~52/100 for enterprise launch readiness. Do not open the doors to 10M users without the P0 fixes below.**

---

## 2. 10M-active-users launch verdict

**Can this launch today for 10M active users? → NO. Only with major fixes.**

A single `shared-cpu-1x` (1 vCPU / 512 MB) machine with `pool_size=5, max_overflow=5` tops out around **100–200 req/s** before the DB pool starves; the in-process APScheduler means you **cannot add a second machine** without duplicating every cron (overdue marking, late fees, reminders, billing, dunning) or losing the schedule. 10M DAU implies thousands of req/s sustained — that is **1–2 orders of magnitude** beyond current capacity.

**Main blockers (P0):**
1. **Horizontal scaling is architecturally blocked** — single machine + in-process APScheduler (`scheduler.py`), DB pool ceiling 10 (`db.py:48-49`).
2. **PII exposure** — passport / JSHSHIR / employment photos on **public** archive.org (`media.py`, `customer.py:43-48`).
3. **Operational blindness** — Sentry not initialized, structlog not configured, no metrics, no alerts, no CI (`config.py:75`, `main.py`).
4. **O(T) Payme webhook auth** — linear scan of all tenant secrets per webhook (`payme.py:103-117`); a retry storm is a self-inflicted DoS.
5. **No security headers** (`main.py`) and **JWT in `localStorage`** with 14-day TTL + no CSP (`api.ts:24`) → XSS = account takeover.

**Biggest technical risks:** money-correctness edge cases that have **no integration/E2E/load tests** to catch them (early-payoff discount, plan-limit race, payment idempotency-on-retry), and a payment/webhook layer that has never been exercised under concurrency or load.

**Minimum fixes before *any* high-traffic launch:** move media off public archive.org (or make it private + signed), externalize the scheduler (or gate it to one leader machine — partially done via `cron_locks`), raise DB pooling + run ≥2–3 machines behind autoscale, wire Sentry + structlog + a request-ID + health checks that actually probe DB/Redis, replace the Payme linear scan with an indexed hash lookup, add security headers, and stand up a CI pipeline that runs `ruff`/`mypy`/`pytest` plus new payment-webhook integration tests.

---

## 3. Scorecard

| # | Category | Score | Status | Main reason | Top 3 fixes |
|---|----------|:----:|--------|-------------|-------------|
| 1 | Security | 6/10 | usable but risky | Strong crypto & webhook sigs, but no security headers, JWT in localStorage, WeasyPrint XSS surface | Security-headers middleware · HttpOnly cookie JWT · escape audit of contract templates |
| 2 | Architecture | 6/10 | usable but risky | Clean layering, but scheduler couples web+jobs; FE/BE calc duplicated; no shared types | Externalize jobs · generate shared types from OpenAPI · single source of truth for calc |
| 3 | Database | 7/10 | good | Decimal money, FKs, indexes, hardening migrations; no partitioning, soft-delete unenforced | Partition hot tables by tenant · global soft-delete filter · retention policy |
| 4 | Backend / API | 6/10 | usable but risky | Solid handlers; bare excepts, inconsistent error envelope, manual serialization | Typed exceptions · response models · httpx retry/timeout policy |
| 5 | Frontend | 6/10 | usable but risky | React18 + TanStack Query, but localStorage auth, zero tests, single heavy bundle | Code-split routes/recharts · component tests · route-guard hardening |
| 6 | UX / UI | 6/10 | usable but risky | Good shells, but tall mobile forms, no draft-save on 4-step installment modal | Autoscroll-on-focus · draft autosave · consistent empty/loading states |
| 7 | Telegram bot | 6/10 | usable but risky | initData verified; but unbounded bot cache, no 429 handling, single-machine webhook | Bounded LRU bot cache · 429/RetryAfter backoff · update dedup |
| 8 | Auth & Authz | 7/10 | good | Tenant isolation holds; impersonation lacks audit trail (confirmed) | Audit super_admin impersonation · scope `/me/*` claims · invitation intended-recipient |
| 9 | Reliability | 4/10 | very weak | Single machine, fail-open RL, no circuit breakers, in-process jobs | Multi-machine + leader-elected jobs · circuit breakers on outbound · health probes |
| 10 | Scalability | 4/10 | very weak | Hard ceiling ~100-200 req/s; jobs can't scale; O(T) webhook scan | Pool + autoscale · indexed Payme lookup · Redis read cache |
| 11 | Performance | 5/10 | usable but risky | No read caching; cron full-table scans; archive.org blocks request | Read-through cache · cron indexes · async media queue |
| 12 | Observability | 3/10 | very weak | Sentry/structlog present but inert; no metrics/tracing/alerts | Init Sentry · configure structlog JSON + request-id · metrics + alerts |
| 13 | Maintainability | 6/10 | usable but risky | Clean structure but Round-NN sprawl, calc duplicated FE/BE | Consolidate migration naming · shared calc · dead-code sweep |
| 14 | Testing / QA | 4/10 | very weak | Unit tests only; zero integration/E2E/load; no CI gate | Webhook/auth integration tests · CI · load tests |
| 15 | DevOps / Deploy | 3/10 | very weak | Manual fly/wrangler, migrations on release, no rollback plan | CI/CD · migration rollback runbook · blue-green/rollback |
| 16 | API design | 6/10 | usable but risky | Mostly consistent; manual dicts, error envelope varies | Standard error envelope · response schemas · pagination caps |
| 17 | Data validation | 6/10 | usable but risky | Pydantic present, but missing bounds on amount/qty/price; phone not BE-validated | Field bounds · BE phone regex · file deep-type check |
| 18 | Error handling | 5/10 | usable but risky | Generic 500 envelope, bare excepts swallow context | Typed exceptions · structured error logging · no broad except |
| 19 | Accessibility | 4/10 | very weak | Icon buttons no aria-labels, low-contrast hints, modal focus return | aria-labels · contrast pass · focus management |
| 20 | i18n / l10n | 6/10 | usable but risky | uz/ru via i18next, but hardcoded strings & no plural rules | Extract hardcoded strings · ICU plurals · locale number/currency |
| 21 | Admin panel | 6/10 | usable but risky | Capable console; impersonation audit gap, weak destructive guards | Impersonation audit · confirm-dialogs · soft-delete |
| 22 | Business logic | 6/10 | usable but risky | Decimal-correct; payoff-discount & plan-limit & idempotency edge bugs | Apply payoff discount · atomic plan limits · idempotency key |
| 23 | Payments / 3rd-party | 5/10 | usable but risky | Sig/locks good; unthrottled broadcast, Eskiz no backoff, no tests | Throttle broadcast queue · Eskiz backoff · webhook tests |
| 24 | Data privacy / compliance | 3/10 | very weak | **Passport/ID photos on public archive.org**; no retention/consent | Private signed media · retention policy · consent + DPA |
| 25 | DR / backup | 3/10 | very weak | Backups assumed not documented; archive.org no SLA; RPO/RTO undefined | Verify Supabase PITR · restore runbook · media backup/SLA |

**Overall: ~52/100.**

---

## 4. Critical blockers (P0)

> These stop a 10M launch. Each is expanded as a GitHub issue in §7.

- **P0-1 [Scalability]** Single Fly machine + in-process APScheduler = hard scaling ceiling and cron duplication on scale-out. `scheduler.py`, `fly.toml`, `main.py` startup.
- **P0-2 [Scalability]** DB pool ceiling 10 (`pool_size=5 + max_overflow=5`) → ~100–200 req/s wall. `db.py:48-49`.
- **P0-3 [Privacy/Security]** Customer **passport / JSHSHIR / employment photos uploaded to public archive.org** (publicly searchable `opensource_media` collection). `media.py`, `tenant.py:849`, `customer.py:43-48`, `guarantor.py:41`.
- **P0-4 [Observability]** Sentry DSN configured but **never initialized**; structlog imported but **never configured** → production errors are invisible, logs are unstructured plaintext. `config.py:75`, `main.py`.
- **P0-5 [Scalability/Security]** Payme webhook auth does an **O(T) linear scan** of all tenant secrets per request. `payme.py:103-117`.
- **P0-6 [Security]** No HTTP security headers (CSP / HSTS / X-Frame-Options / X-Content-Type-Options). `main.py`.
- **P0-7 [DevOps/Testing]** No CI pipeline and **zero integration/E2E/load tests** over payment webhooks, auth, and tenant isolation. (no `.github/workflows`).

**Elevated P1s that behave like blockers for a financial product:**
- **P1-A [Security]** JWT in `localStorage`, 14-day TTL, no CSP → XSS ⇒ account takeover. `api.ts:24`, `security.py`.
- **P1-B [Business logic]** Early-payoff discount is **quoted to the customer but not applied** on payment approval. `me.py:695-748` vs approval path.
- **P1-C [Business logic]** Plan-limit check is **not atomic** (read-then-write) → concurrent installment creation bypasses hard limits. `billing.py`, `plan_limits.py`.
- **P1-D [Auth]** Super-admin tenant impersonation **leaves no audit trail** despite the comment claiming it does. `tenant.py:50-68` (confirmed by verifier).
- **P1-E [Reliability]** Tenant broadcast sends synchronously in-request, **unthrottled** — violates Telegram ~30 msg/s and blocks the worker. `tenant.py:92-113`.

---

## 5. Detailed audit by category

### 1. Security — 6/10
**Findings.** Strong: Telegram OAuth + WebApp `initData` HMAC-verified (`telegram_auth.py:123-159`), Click MD5 sign + Payme constant-time secret compare, provider secrets encrypted (`crypto.py`, `r61`), `hmac.compare_digest` used for receipts/Telegram. Weak: **no security headers** (`main.py`), **JWT in localStorage** (`api.ts:24`) with 14-day TTL, no CSRF mechanism (currently moot under bearer, becomes required if you move to cookies), **WeasyPrint** renders Jinja2 contract templates — must confirm no `| safe` on customer-controlled fields (notes/names) and that CSS `@import`/`file://` is disabled, rate-limiting is **fail-open** on Redis outage (`ratelimit.py:54-71`), and high-value mutations (`/tenant/payments/{id}/approve`) are not rate-limited. The bot webhook secret is truncated to 32 hex chars (`bot.py:69`) — reduce-entropy nit, not a break.
**Risk.** XSS anywhere (third-party script, template injection) exfiltrates a 14-day token; clickjacking/MIME sniffing without headers; Redis outage removes brute-force protection.
**Required fixes.** Add a `BaseHTTPMiddleware` setting CSP/HSTS/X-Frame-Options/nosniff; migrate JWT to `HttpOnly; Secure; SameSite=Strict` cookie (keep bearer for non-browser clients); audit templates for unescaped user data; fail-closed (or DB-fallback) rate limiting for auth/signup; rate-limit approvals; use full HMAC output for bot secret.
**Acceptance.** Headers present on all responses; token not reachable via `document.cookie`/`localStorage`; no `| safe` on user input; 21st approval in 60 s → 429.

### 2. Architecture — 6/10
Clean separation (`api`/`services`/`models`/`schemas`), Pydantic v2, async SQLAlchemy. **Coupling problem:** background jobs run **in-process** with the web app, so the web tier and the job tier scale together and can't scale out independently. **Contract drift:** `calc.ts` (frontend) and `calc.py` (backend) implement the same installment math twice — divergence shows the customer one number and charges another. No generated shared types (OpenAPI → TS). **Fix:** extract jobs to a leader-elected worker (or a real queue), generate the TS client + types from the FastAPI OpenAPI schema, make `calc` a single source of truth (compute server-side, FE only previews).

### 3. Database — 7/10
Money is `Numeric`/`Decimal` (not float) — the single most important thing done right. FKs, indexes (`jshshir`, tenant scoping), CHECK constraints, idempotency unique (`r57`, `r59`), tz-aware timestamps (`r62/63`), `r64` hardening. **Gaps:** no partitioning on hot multi-tenant tables (installments/payments/customers) — at 10M this needs `tenant_id` (or range) partitioning + per-tenant query plans; `SoftDeleteMixin` exists (`base.py:49-54`) but **no global filter enforces it**, so a stray `DELETE` or a query forgetting `deleted_at IS NULL` leaks/loses rows; no data-retention policy (audit log grows unbounded). N+1 in `list_installments` was **investigated and is actually a batched 2-query fetch** (verifier: not a real N+1 → P3). **Fix:** declarative partitioning, a SQLAlchemy `with_loader_criteria` global soft-delete filter, retention jobs.

### 4. Backend / API — 6/10
Handlers are correct and locks are present on payment paths. **Issues:** a few bare `except Exception` swallow context (guarantor create at `tenant.py:538-542` assumes IntegrityError for *any* failure — verifier downgraded to **P2** but it's still a latent mis-classification); outbound `httpx` calls have inconsistent timeouts and **no retry/backoff** (Telegram, Eskiz, archive.org, webhook setup); responses are serialized via hand-written `_customer_dict()` helpers (no response models → drift/leak risk); generic `{"detail":"internal_error"}` 500 with no correlation id. The claim that "webhook handlers accept raw dicts without schema validation" was **refuted** (they do validate). **Fix:** typed exceptions, a shared httpx client with timeout+retry policy, Pydantic `response_model` on endpoints, error envelope + request id.

### 5. Frontend — 6/10
React 18 + Vite + TanStack Query + Zustand; recent commits fixed real auth races (logout-on-every-page, stale active tenant). **Issues:** JWT in `localStorage` (security, above); **zero tests** (no vitest); no route-level code-splitting and `recharts` is heavy → large initial bundle; route protection is client-side only (correct as UX, but must never be the security boundary — it isn't, backend gates). **Fix:** lazy-load routes + charts, add component/route tests, keep server as the only authz boundary.

### 6. UX / UI — 6/10
Good app shells, mobile bottom nav, iOS zoom fix. **Friction:** the 4-step `InstallmentModal` (20+ fields) has **no draft autosave** — a closed/lost modal discards everything; tall forms on mobile let the soft keyboard **cover the focused input** (no autoscroll-on-focus); inconsistent empty/loading/error states; modal focus isn't returned to the trigger on close. **Fix:** autosave step state to `sessionStorage`, scroll focused input into view on `focus`, standard `<EmptyState>`/`<Skeleton>`, return focus on close.

### 7. Telegram bot — 6/10
WebApp `initData` is verified server-side (good). **Issues:** `_tenant_bots` is an **unbounded in-memory dict** (`bot.py:76`) → memory leak as tenants/rotations accumulate; no Telegram **429/RetryAfter** handling on sends; no explicit update **dedup** (Telegram re-delivers on handler error); webhook dispatch is single-machine. **Fix:** bounded LRU bot cache keyed by token version, RetryAfter backoff + per-bot send queue (≤30/s), idempotent update handling by `update_id`.

### 8. Authentication & Authorization — 7/10
Tenant isolation is the crown jewel and it **holds** — every tenant-scoped query gates on `tenant_id` via `resolve_tenant()`. Webhook auth uses per-tenant secrets. **Confirmed gap (P1):** when a `super_admin` enters a tenant via `X-Tenant-Id`, `resolve_tenant()` (`tenant.py:50-68`) synthesizes an owner `TenantUser` and performs **no `audit.record()`** — the comment claims it's logged, it isn't. Two scarier claims were **refuted**: invitation-claim *does* audit-log (`invitations.py:444-450`), and a stricter `_require_super()` *does* guard role mutation (so "support can self-promote" is false). **Fix:** log `tenant.super_admin_enter` + mark impersonated mutations; add `intended_telegram_id` to invitations; double-check `/me/*` scopes by Telegram identity only.

### 9. Reliability — 4/10
Single machine = single point of failure; APScheduler in-process (cron_locks `r60` mitigate *duplication* if you scale, but the web request path and jobs still share one box); rate-limiter fails open; no circuit breakers on outbound providers; health check is a static `{"status":"ok"}` that doesn't probe DB/Redis (`main.py:64-66`). **Fix:** ≥2 stateless app machines + autoscale, leader-elected/queued jobs, readiness probe that checks DB+Redis, circuit breakers + timeouts on Click/Payme/Telegram/Eskiz.

### 10. Scalability — 4/10
Quantified ceiling: 1 machine × 10 DB conns ≈ **100–200 req/s**; Payme webhook auth is **O(T)** per request; no read caching (Redis used only for rate-limit/locks) so customer/installment lists hit Postgres every time; archive.org upload blocks the request thread. **Fix:** raise pooling + run multiple machines (watch Supabase pooler client cap), indexed Payme secret lookup (store salted-hash column), Redis read-through cache for hot lists, async media upload.

### 11. Performance — 5/10
Cron jobs (`mark_overdue`, `apply_late_fees`, `send_reminders`) scan installments with predicates that don't fully use composite indexes; no caching layer; bot sends block 8 s each serially. **Fix:** composite indexes on `(status, next_due_date)` etc., batch/parallelize sends with throttle, cache aggregate dashboards.

### 12. Observability — 3/10
`SENTRY_DSN` exists but Sentry is **never initialized**; `structlog` is a dependency but **never configured** (all logs are stdlib plaintext); no metrics, no tracing, no request id, no alerting; `AUDITED_ACTIONS` covers only ~9 events. **Fix:** `sentry_sdk.init()` with FastAPI integration; configure structlog JSON renderer + a request-id/tenant-id contextvar middleware; expose `/metrics`; define alert thresholds (error rate, p95 latency, webhook failures); expand audited actions.

### 13. Maintainability — 6/10
Readable, typed, consistently organized. Drags: 65 migrations mixing semantic and `rNN` "Round" names (12 are data seeds r43-r54 that run on every fresh boot), duplicated calc logic FE/BE, some dead code. **Fix:** move seed data out of schema migrations into an idempotent seeder, unify calc, periodic dead-code sweep.

### 14. Testing / QA — 4/10
Backend has real unit tests (calc, crypto, webhooks signature, cron batching, scheduler, receipts, pdf, rounds) — better than most prototypes. But **100% unit**: no HTTP integration tests, no tenant-isolation tests, no concurrency tests on payment apply, no migration tests, no E2E, no load tests, and **no CI to run any of it**. Frontend has **zero** tests. **Fix:** §7 issues P0-7, P1 testing.

### 15. DevOps / Deployment — 3/10
Manual `fly deploy` / `wrangler pages deploy`; `release_command = alembic upgrade head` with **no rollback plan**; no CI; secrets via Fly (good) but no staged promotion. **Fix:** GitHub Actions (lint→type→test→build→deploy), reversible migrations + tested `downgrade`, blue-green or `fly` rolling with health gating, staging environment.

### 16. API design — 6/10
RESTful, Pydantic inputs, but inconsistent error shapes and hand-rolled serializers; pagination cap exists (200) but not declared as a validated `Field(le=200)`. **Fix:** error envelope, response models, validated pagination params.

### 17. Data validation — 6/10
See §6 (field-by-field). Backend Pydantic exists but several money/quantity fields lack bounds and phone is normalized only client-side.

### 18. Error handling — 5/10
Bare excepts, generic 500 with no context id, swallowed provider errors. **Fix:** typed exception handlers, structured logging of the original exception, correlation id in the response.

### 19. Accessibility — 4/10
Icon-only buttons (close/delete/upload/more) lack `aria-label`; hint text fails WCAG AA contrast; modal focus isn't restored. **Fix:** label all icon buttons, contrast pass, focus management + `aria-modal`.

### 20. i18n / l10n — 6/10
i18next uz/ru with ~1050 keys each, but hardcoded Uzbek strings leak through (`SmartContact.tsx:112-114`, several modals), and there are **no plural rules** configured (uz/ru pluralize differently). Number/currency formatting is custom (`format.ts`). **Fix:** extract hardcoded strings, configure ICU plurals, locale-aware number/currency.

### 21. Admin panel & internal tools — 6/10
Platform console is capable (tenants, plans, ads, promos, audit, referrals). Gaps: impersonation audit trail (P1-D), limited confirm-dialogs on destructive actions, no soft-delete on some entities. **Fix:** impersonation logging + visible banner (FE flag exists), confirm dialogs, soft-delete + restore.

### 22. Business logic correctness — 6/10
Money math is `Decimal` and tested for the core schedule. Real edge bugs: **early-payoff discount quoted but not applied** on approval (P1-B), **plan-limit read-then-write race** lets concurrent creates exceed hard limits (P1-C), **payment-apply idempotency gap** if a webhook retries after a partial flush (`click.py:267-268`, `payme.py:301-302`), and minor FE/BE precision divergence (`Math.pow` vs `Decimal **`). **Fix:** apply discount in the approval path + test; `SELECT … FOR UPDATE` or a DB constraint/counter for plan limits; idempotency key on payment application; converge calc.

### 23. Payments / third-party — 5/10
Webhook signatures + row locks are correct; Decimal billing is correct. Risks: broadcast loop synchronous + unthrottled (P1-E), Eskiz token refresh on 401 has no backoff (`sms_eskiz.py:161-171`), no webhook integration tests, Click amount validated but some metadata not. **Fix:** queue + throttle broadcasts, Eskiz backoff/circuit breaker, webhook test suite.

### 24. Data privacy & compliance — 3/10
**P0:** national-ID/passport/employment photos on **public** archive.org. Also: no data-retention policy, no consent capture, no documented DPA / Uzbek "Personal Data" (O'zbekiston personal-data law) or CBU financial-data handling, PII (phone, passport, JSHSHIR) stored indefinitely; risk table already hashes JSHSHIR (`risk.py:48`) — good pattern to extend. **Fix:** private object storage with signed, expiring URLs (mirror the existing `receipt_blobs` signed pattern); retention + deletion jobs; consent + privacy policy; PII-minimization and at-rest encryption for ID fields.

### 25. Disaster recovery & backup — 3/10
Supabase likely provides backups but **nothing is documented or tested**; archive.org has **no SLA** and can remove items; Upstash persistence unverified; **RPO/RTO undefined**; migration rollback untested. **Fix:** confirm + document Supabase PITR, write and rehearse a restore runbook, back up media to owned storage, define RPO/RTO, test `alembic downgrade`.

---

## 6. Field / input-validation audit

Legend: **FE** = frontend behavior, **BE** = backend enforcement (mandatory), **AC** = acceptance.

| Field / Endpoint | Current | Required (FE + BE) | AC |
|---|---|---|---|
| **Email** (signup, contact, tenant) | `email-validator` on BE schemas; FE basic | FE: `type=email`, lowercase-on-blur, maxlen 254, inline error. BE: `EmailStr`, `.lower()` normalize, unique where applicable | mixed-case input stored lowercased; invalid → 422 with field error |
| **Phone** (`CustomerIn`, `GuarantorIn`, contact) | FE `formatUzPhone()`/`phoneOrEmpty()` (`phone.ts:16-32`); **BE has no format regex** | FE: default `+998`, mask `+998 (NN) NNN-NN-NN`, digit-only normalize, block deleting prefix. BE: regex `^\+998\d{9}$`, normalize to E.164, store digits | BE rejects `+1...`/`998abc`; FE shows masked input; deleting into prefix is prevented |
| **Password** | None (Telegram OAuth only); platform admins via OAuth too | If any password path is added: min 12, breach-check (HIBP k-anon), rate-limited, visibility toggle | n/a today — keep OAuth-only; document |
| **Name** (customer, product, tenant) | String columns, trimmed in places | FE: trim, maxlen, allow Unicode (uz/ru/Cyrillic + apostrophe). BE: `Field(min_length=1, max_length=120)`, `.strip()` | `  Алишер  ` stored `Алишер`; 200-char name → 422 |
| **Money: payment amount** (`PaymentIn.amount`) | `Decimal`, DB CHECK `>0`, **no min/max in schema** | BE: `Field(gt=0, le=<sane max e.g. 10_000_000_000>)`, 2-dp quantize; FE: numeric, thousand-grouping | amount ≤0 or absurdly large → 422 |
| **Money: principal / monthly / markup %** | computed FE in `InstallmentModal`, sent to BE | BE must **recompute** from principal/term/rate, never trust client totals; bound rate `Field(ge=0, le=2)` | tampered monthly_amount ignored; BE-computed schedule authoritative |
| **Installment item qty / unit_price** (`InstallmentItemIn` `tenant.py:878-885`) | `qty:int=1`, `unit_price:Decimal`, **no bounds** | BE: `qty: Field(ge=1, le=1000)`, `unit_price: Field(ge=0)` | qty=-1000 or huge → 422 |
| **Date/time: due dates, reminders** | tz-aware (`r62/63`), holiday shift (`e5f6`) | Keep tz-aware UTC storage; FE picker prevents impossible dates; reminder time validated `00:00–23:59` | due date can't be in the past for new schedule unless allowed; tz consistent |
| **Search** (customer/guarantor typeahead) | debounced, **no min length** (`InstallmentModal:221`) | min length 2, server `ILIKE`/`trgm` with limit; empty → idle state | 1-char query doesn't hit the API |
| **File upload** (product/passport/receipt) | `MAX 8MB`, content-type from **client** (`media.py`); type whitelist by header only | BE: sniff magic bytes (`python-magic`/Pillow verify), re-encode, strip EXIF/GPS, **store private** (see P0-3) | spoofed `image/png` that's an EXE → 400; GPS stripped; not public |
| **Textarea: notes** (1500/1000 chars) | BE maxlen; FE **no counter/limit** | FE: `maxLength` + counter; BE: keep limit; ensure escaped on PDF render | 1501 chars blocked client+server; `<script>` rendered as text in PDF |
| **Select/dropdown** (catalog brands, big lists) | searchable in some places | searchable + virtualized for >50 options; reject value not in allowed set server-side | invalid brand id → 422 |
| **IDs / slugs** (`ref_code`, `external_ref`, tenant) | `external_ref` unique (`r57`), `ref_code` (`r56`) | enforce uniqueness + normalized casing; collision → retry/regenerate | duplicate external_ref → idempotent no-op, not a second payment |
| **JSHSHIR** (national ID) | `^\d{14}$` (`tenant.py:149,166`) | add checksum/structure validation if spec available; store hashed for risk graph (already done in `risk.py`) | `00000000000000` flagged or rejected per business rule |
| **Hidden/internal** (`tenant_id`, `plan_code`, amount) | `tenant_id` from header via `resolve_tenant` (gated); **plan_code/amount must be server-derived** | never trust client `tenant_id`/`amount`/`plan_code`; derive from session + DB | forged `X-Tenant-Id` for another tenant → 403; client `amount` recomputed |

---

## 7. GitHub issues

### P0 — launch blockers

---
**Title:** [P0][Scalability] Externalize background jobs and remove single-machine ceiling
**Problem:** APScheduler runs in-process (`app/services/scheduler.py`, started in `app/main.py` lifespan) on a single `shared-cpu-1x` Fly machine (`backend/fly.toml`). Adding machines duplicates every cron; staying at one machine caps throughput.
**Evidence:** `fly.toml` (1 machine, 512 MB); `scheduler.py` AsyncIOScheduler started at app startup; `db.py:48-49` `pool_size=5, max_overflow=5`. `cron_locks` (`r60`) only de-dupes, doesn't externalize.
**Risk:** Cannot serve >~100–200 req/s; cron storms or gaps on any scale-out; one OOM kills both web and jobs.
**Expected:** Stateless web tier scales horizontally behind autoscale; jobs run exactly once via a leader-elected worker or a dedicated worker process/queue.
**Implementation:** (1) Split a `worker` process group in `fly.toml` running only the scheduler; web group runs only Uvicorn. (2) Keep `@single_instance`/`cron_locks` as belt-and-suspenders. (3) Raise `pool_size`/`max_overflow` and verify against Supabase pooler client cap; run ≥2–3 web machines with `min_machines_running` + autoscale. (4) Confirm app is otherwise stateless (it is, except in-memory bot cache — see Telegram issue).
**Acceptance:**
- [ ] Web and scheduler run in separate Fly process groups
- [ ] Scaling web to 3 machines does not duplicate any cron run (verified via audit/log)
- [ ] Sustained 1k req/s load test passes without pool exhaustion
**Testing:** k6/Locust load test to 1k+ req/s; a test that asserts a cron body executes once across N simulated leaders.

---
**Title:** [P0][Privacy] Stop uploading customer passport/ID photos to public archive.org
**Problem:** `app/services/media.py:upload_image()` stores files on archive.org and returns a **public** `archive.org/download/...` URL in the public `opensource_media` collection. The generic tenant upload endpoint feeds `customer.passport_photo_urls`, `customer.mehnat_daftarchasi_photo_urls`, and `guarantor.photo_urls`.
**Evidence:** `media.py:79-95` (public PUT + public download URL, `x-archive-meta-collection: opensource_media`); `app/api/tenant.py:849` upload endpoint; `app/models/customer.py:43-48`, `app/models/guarantor.py:41` (URL lists). Identifier is `token_hex(6)` but items are in a publicly searchable collection.
**Risk:** Mass exposure of national-ID/passport scans of credit customers — severe privacy breach, regulatory violation (Uzbek personal-data law; financial-data handling), reputational catastrophe. Items on archive.org are hard to fully delete.
**Expected:** All customer/guarantor identity media stored in private object storage and served only via short-lived signed URLs scoped to authorized tenant members — mirroring the existing private `receipt_blobs` pattern.
**Implementation:** (1) Route identity media to a private store (Supabase Storage private bucket, Cloudflare R2, or extend the `receipt_blobs` DB-blob+signed-URL pattern). (2) Strip EXIF/GPS and re-encode on upload. (3) Serve via `GET /media/{id}?s=<sig>` with expiry + tenant authz (reuse `sign_receipt`/`verify_receipt_sig`). (4) Migrate/scrub existing archive.org identity items; request takedown. (5) Keep brand logos/product photos public if desired, but separate the code paths.
**Acceptance:**
- [ ] Passport/JSHSHIR/employment photos are not retrievable without a valid, expiring, tenant-scoped signed URL
- [ ] Existing public identity media migrated and removed from archive.org
- [ ] EXIF/GPS stripped on upload
**Testing:** Integration test: upload identity photo → URL requires signature → expired/forged sig → 403; cross-tenant member → 403.

---
**Title:** [P0][Observability] Initialize Sentry and configure structlog; add request-id + real health checks
**Problem:** `SENTRY_DSN` is read into config but `sentry_sdk.init()` is never called; `structlog` is a dependency but never configured, so all logs are stdlib plaintext. No metrics, tracing, alerting, or correlation ids. Health check returns a static body and doesn't probe DB/Redis.
**Evidence:** `app/config.py:75` (`SENTRY_DSN`), `pyproject.toml:32` (structlog), grep shows no `sentry_sdk.init` / `structlog.configure`; `app/main.py:64-66` static `/health`.
**Risk:** Production errors are invisible; no way to trace "my payment failed"; can't alert on error/latency spikes; Fly can't detect a dead DB/Redis.
**Expected:** Errors flow to Sentry with release + tenant tags; logs are JSON with request-id + tenant-id; `/health` (liveness) and `/ready` (DB+Redis check) exist; basic metrics + alert thresholds.
**Implementation:** (1) `sentry_sdk.init(dsn, integrations=[FastApiIntegration, SqlAlchemyIntegration], traces_sample_rate, release)` in lifespan when DSN set. (2) `structlog.configure(...)` JSON renderer; a middleware that binds a `request_id` (uuid4) + `tenant_id` contextvar. (3) `/ready` runs `SELECT 1` + Redis `PING`; point `fly.toml` health check at `/ready`. (4) Add a `/metrics` (prometheus-fastapi-instrumentator) + alerts.
**Acceptance:**
- [ ] A raised exception appears in Sentry with request-id and release
- [ ] Logs are JSON and every line carries request-id
- [ ] `/ready` returns 503 when DB or Redis is down
**Testing:** Unit: `/ready` 503 on mocked DB failure; assert log lines are JSON with request_id; assert Sentry captures on a forced error.

---
**Title:** [P0][Scalability/Security] Replace O(T) Payme tenant-secret scan with indexed hash lookup
**Problem:** Payme webhook auth iterates every `TenantSettings` row and `hmac.compare_digest`s the Basic-auth secret. Cost grows linearly with tenant count; a retry storm becomes a DoS.
**Evidence:** `app/api/webhooks/payme.py:103-117`.
**Risk:** Latency and CPU scale with tenant count; Payme aggressive retries during an incident amplify load; metadata leak on tenant count via timing.
**Expected:** O(1) lookup of the tenant by a deterministic, indexed derivation of the incoming secret; constant-time compare only the matched row.
**Implementation:** Add an indexed `payme_secret_lookup` column = `HMAC(SECRET_KEY, payme_secret)` (or merchant-id-keyed routing if Payme provides one). On webhook, compute the same HMAC, `SELECT … WHERE payme_secret_lookup = :h`, then constant-time verify the matched secret. Backfill via migration.
**Acceptance:**
- [ ] Webhook auth issues a single indexed query regardless of tenant count
- [ ] Response time is flat from 10 to 10,000 tenants
- [ ] Invalid secret still rejected in constant time
**Testing:** Benchmark 10 vs 10k tenants (similar latency); negative test for wrong secret.

---
**Title:** [P0][Security] Add HTTP security headers middleware
**Problem:** No CSP, HSTS, X-Frame-Options, or X-Content-Type-Options are set; only CORS is configured.
**Evidence:** `app/main.py:39-52`.
**Risk:** Clickjacking, MIME sniffing, missing transport hardening; weakens defense against XSS token theft.
**Expected:** All responses carry restrictive security headers (HSTS only over HTTPS/production).
**Implementation:** Add a `BaseHTTPMiddleware` (or `secure`/`starlette` helper) setting `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Strict-Transport-Security` in production. Tune CSP to the SPA + Telegram WebApp origins.
**Acceptance:**
- [ ] Headers present on every response
- [ ] HSTS only in production
- [ ] No CSP violations in normal app use
**Testing:** Unit test asserting header presence/values; manual DevTools CSP check.

---
**Title:** [P0][DevOps/Testing] Stand up CI with lint/type/test gates and payment-webhook integration tests
**Problem:** No CI; `ruff`/`mypy`/`pytest` run only by hand; payment webhooks, auth, and tenant isolation have **no integration tests**.
**Evidence:** no `.github/workflows`; `backend/tests/*` are unit-only; frontend has no tests.
**Risk:** Money-handling regressions reach production undetected; manual deploy with no gate.
**Expected:** Every PR runs lint+types+tests+build; payment/auth flows covered by integration tests against a test DB.
**Implementation:** GitHub Actions: backend job (`uv sync`, `ruff`, `mypy`, `pytest`), frontend job (`pnpm i`, `tsc -b`, `eslint`, `vitest`, `vite build`). Add `test_click_webhook_integration.py`, `test_payme_webhook_integration.py` (prepare→complete, JSON-RPC state machine, idempotent replay, cross-tenant rejection, concurrent `asyncio.gather` double-apply), and tenant-isolation tests.
**Acceptance:**
- [ ] CI fails on lint/type/test errors and blocks merge
- [ ] Replaying a webhook twice credits once
- [ ] Tenant A cannot affect tenant B's payment
**Testing:** the integration tests above + a 100-concurrent-complete load assertion (no double-credit).

### P1 — serious production risk

- **[P1][Security] Move JWT to HttpOnly/Secure/SameSite cookie** — `api.ts:24` localStorage + `security.py`. Keep bearer for non-browser clients; set 14-day cookie; update CF Pages proxy to forward cookies. AC: token unreachable via JS; auth still works.
- **[P1][Business logic] Apply early-payoff discount on approval** — `me.py:695-748` quotes a discount; verify and fix the approval/`apply_payment` path so the discounted payoff actually reduces balance; add a test. AC: paying a discounted quote zeroes the installment with the discounted total.
- **[P1][Business logic] Make plan-limit enforcement atomic** — `billing.py`/`plan_limits.py` read-then-write. Use `SELECT … FOR UPDATE` on a per-tenant counter or a DB constraint. AC: 50 concurrent creates at limN never exceed N.
- **[P1][Auth] Audit-log super-admin tenant impersonation** — `tenant.py:50-68` synthesizes owner with no `audit.record`. Log enter/exit + mark impersonated mutations. AC: every impersonation visible in audit log.
- **[P1][Reliability] Throttle + queue tenant broadcasts** — `tenant.py:92-113` synchronous unthrottled loop. Move to a worker queue with ≤30 msg/s + RetryAfter backoff. AC: 10k-recipient broadcast doesn't block requests or trip Telegram 429.
- **[P1][Backend] Add timeout+retry policy to outbound httpx** — Telegram/Eskiz/archive.org/webhook-setup. Shared client, bounded retries w/ jitter, circuit breaker. AC: provider 5xx/timeout degrades gracefully, logged.
- **[P1][Data validation] Add Field bounds (amount, qty, unit_price) + backend phone regex** — see §6. AC: out-of-range → 422; `+998\d{9}` enforced server-side.
- **[P1][Bot] Bounded LRU bot cache + 429 handling + update dedup** — `bot.py:76`. AC: memory bounded; dup `update_id` ignored; RetryAfter respected.
- **[P1][Privacy] Data-retention + consent + DPA documentation** — retention jobs for audit/PII, consent capture at signup, privacy policy alignment.
- **[P1][DR] Verify & document Supabase PITR + restore runbook; back up media off archive.org; define RPO/RTO.**

### P2 — important improvements
- Rate-limit high-value mutations (`/tenant/payments/{id}/approve`, product create). 
- Fail-closed (or DB-fallback) rate limiting for auth/signup on Redis outage (`ratelimit.py`).
- Pydantic `response_model` on endpoints; standard error envelope + request id.
- Typed exceptions (replace bare `except Exception`; fix guarantor-create IntegrityError assumption `tenant.py:538-542`).
- Redis read-through cache for hot customer/installment lists; composite cron indexes.
- WeasyPrint template escape audit + disable CSS `@import`/`file://`.
- Soft-delete global filter (`with_loader_criteria`); move seed data out of schema migrations.
- a11y: aria-labels on icon buttons, contrast pass, modal focus return.
- i18n: extract hardcoded strings (`SmartContact.tsx:112-114`), ICU plural rules.
- UX: installment-modal draft autosave; autoscroll-on-focus for mobile forms.
- Eskiz token-refresh backoff/circuit breaker (`sms_eskiz.py:161-171`).
- Frontend: route/recharts code-splitting; add vitest + component tests.

### P3 — nice to have
- Full HMAC output for bot webhook secret (`bot.py:69`).
- Migrate `python-jose` → `PyJWT`/Authlib (or document version safety).
- Table partitioning design doc for hot tenant tables.
- Consolidate `calc.ts`/`calc.py` into one generated source.
- Search min-length enforcement; JSHSHIR checksum validation.

---

## 8. Roadmap

**First 24 hours (stop the bleeding):**
- P0-3 private media for passport/ID photos + request archive.org takedown of existing identity items.
- P0-4 init Sentry + structlog + request-id; point health check at a real `/ready`.
- P0-6 security headers middleware.
- Freeze any plan to onboard real customers until the above land.

**First 3 days:**
- P0-1 split web/worker process groups + raise DB pooling + run ≥2 web machines.
- P0-5 indexed Payme secret lookup.
- P0-7 CI pipeline (lint/type/test/build) + first payment-webhook & tenant-isolation integration tests.
- P1: HttpOnly cookie JWT; super-admin impersonation audit; httpx timeout/retry.

**First 7 days:**
- P1: apply early-payoff discount + test; atomic plan limits; broadcast queue/throttle; backend phone + field bounds; bot cache/429/dedup.
- P2: rate-limit mutations; fail-closed rate limiting; response models + error envelope; Redis read cache; WeasyPrint escape audit.
- DR: confirm/document Supabase PITR; restore-runbook dry run.

**First 30 days:**
- Load test to target (k6/Locust); set SLOs + alerts + dashboards.
- a11y + i18n cleanup; UX form improvements; frontend tests + code-splitting.
- Data-retention + consent + DPA; PII-at-rest encryption.
- Soft-delete global filter; seed-data extraction; calc unification.

**Before enterprise-scale launch:**
- Table partitioning + read-replica strategy; capacity test at 10× target.
- Multi-region/DR plan with tested failover; migration rollback rehearsals.
- Pen test + dependency CVE gate (Dependabot/`pip-audit`); SOC2-style audit-trail completeness.

---

## 9. Final verdict

**Score: 52/100.** This is a thoughtfully built product with a strong domain core (correct money math, real webhook security, real tenant isolation) wrapped in **prototype-grade operations**. It is safe for a controlled beta with a handful of tenants; it is **not** safe for a 10M-user public launch, and the reasons are concentrated and fixable: scale-out architecture, observability, one serious privacy breach, and the absence of integration/load testing + CI.

**To reach 90+/100:**
1. Make the app horizontally scalable (web/worker split, pooling, autoscale) and load-test it to target — moves Scalability/Reliability/Performance from 4–5 → 8–9.
2. Close the privacy P0 (private signed media) and add retention/consent — moves Privacy/DR from 3 → 8.
3. Make it observable (Sentry/structlog/metrics/alerts/health) — Observability 3 → 9.
4. Add CI + integration/E2E/load tests over payments, auth, isolation — Testing/DevOps 3–4 → 8–9.
5. Finish the money-correctness edges (payoff discount, atomic plan limits, idempotency) with tests — Business logic 6 → 9.
6. Security headers + HttpOnly cookie + rate-limit mutations + template escaping — Security 6 → 9.

Land the seven P0s and the headline P1s and this product moves from "promising prototype" to "credible regional fintech SaaS."
