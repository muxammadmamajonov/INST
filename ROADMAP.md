# MuddatoBot — Roadmap & Quest Log

Single source of truth for what's shipped, what's in progress, and what's
queued. Updated as work lands. The "Quest" framing comes from the original
product spec — each row is a focused, testable deliverable.

Legend: ✅ done · 🚧 in progress · ⏳ queued · ⏸ deferred · ❌ rejected

---

## Live URLs

| Surface | URL |
|---|---|
| Mini App (canonical) | **https://muddato.pages.dev** |
| Mini App (legacy, will retire) | https://installment-chi.vercel.app |
| API + worker | https://installment-saas.fly.dev |
| Telegram bot | `@MuddatoBot` |
| Repo | https://github.com/muxammadmamajonov/Installment |
| DB | Supabase (Personal org → Installment, ap-southeast-2) |
| Redis | Upstash (`faithful-marlin-137069`) |

---

## Phase 0 — Foundation ✅

Everything that got the product to "running publicly."

| # | Work | Status |
|---|------|--------|
| F1 | Initial multi-tenant FastAPI + aiogram + ARQ stack | ✅ |
| F2 | Push to GitHub (`muxammadmamajonov/Installment`, private) | ✅ |
| F3 | Wire Supabase Postgres (session pooler @ ap-southeast-2) | ✅ |
| F4 | Wire Upstash Redis (`rediss://` TLS) | ✅ |
| F5 | Frontend → Vercel (`installment-chi.vercel.app`) | ✅ |
| F6 | Backend → Fly.io (multi-process app: `app` + `worker`) | ✅ |
| F7 | Swap to MuddatoBot token (`8820628022:…`) | ✅ |
| F8 | Migrations 0001–0004 (initial schema + iterative patches, made idempotent) | ✅ |
| F9 | Catalog seed: 10 categories × 10 brands × ~10 models (≈1018 entries) | ✅ |
| F10 | Bot run-mode = webhook on prod (registers via api lifespan, not separate bot process) | ✅ |
| F11 | API healthcheck (/health) + dependent-service ordering in compose | ✅ |

---

## Phase 1 — Production polish ✅

Hardening & UX correctness shipped before opening to real businesses.

| # | Work | Status |
|---|------|--------|
| P1 | Telegram fullscreen on Bot API 8.0+ (`requestFullscreen` + safe-area CSS vars) | ✅ |
| P2 | Mobile header safe-area for fullscreen overlays (`--tg-safe-*`) | ✅ |
| P3 | Drop English from i18n — UZ + RU only, default `uz` | ✅ |
| P4 | Translate every admin/tenant/client page | ✅ |
| P5 | Sync language web ↔ bot (`POST /auth/me/language` → `bot_user_prefs`) | ✅ |
| P6 | Catalog UI: click model → view modal; ⚙ → edit modal | ✅ |
| P7 | Russian names on catalog (`name_ru` on category/brand/model) | ✅ |
| P8 | Fix tenant/installment list-by-brand to also scope by category | ✅ |
| P9 | Bot menu consolidation 8 → 5 buttons (Bots / Pay / Refer / Settings) | ✅ |
| P10 | Mobile-friendly responsive layout — same UI on iOS / Android / desktop | ✅ |

---

## Phase 2 — Referral system, contracts, multi-stage reminders, exports ✅

The "make it a real CRM" batch.

### Quest 1 — Sequential contract numbers ✅
`MUD-YYYY-NNNNNN` per (tenant, year). Race-safe Postgres UPSERT…RETURNING.
Backfilled for existing rows. Surfaced on installment list.

### Quest 2 — Contract agreement flow ✅
Localized agreement text snapshotted on installment creation.
`GET /client/installments/{id}/agreement` + `POST .../accept`.
Only the authenticated client can accept (security).

### Quest 3 — Multi-stage reminders ✅
Stages: `-3d / -1d / 0d / +1d / +3d / +7d / +14d`. Each (schedule, stage)
inserted into `notification_sent_log` with `ON CONFLICT DO NOTHING` —
concurrent worker runs can't double-send.

### Quest 4 — Bot menu minimalism ✅
8 buttons → 4 + panel. Submenus for Bots and Settings.

### Quest 5 — Daily owner summary ✅
06:00 UTC cron. Per tenant: received/expected/unpaid/overdue/tomorrow/
pending-confirm. Toggleable per tenant. Idempotent.

### Quest 6 — Overpayment guard + cancellation reason ✅
Server-side. `payment > remaining` → 422 `overpayment` unless `auto_approve`.
Rejection requires ≥3-char reason.

### Quest 7 — CSV/XLSX exports ✅
`GET /tenant/reports/{installments|payments|clients|overdue}.{csv|xlsx}`.
Headers in tenant language. openpyxl.

### Quest 8 — Apply rewards + promos at billing ✅
`billing_charge` consumes one unused referral reward per cycle via
`SELECT … FOR UPDATE SKIP LOCKED`. `one_month_free` → 100% off,
`discount_next_month` → 10% off.

### Quest 9 — Referral anti-fraud fingerprint ✅
`referrals.attribution_ip` + `attribution_ua` captured for future review.

### Quest 10 — Business profile fields ✅ *(columns only)*
`tenants.category / address / logo_url`. **UI for editing: ⏳ pending logo upload (R2)**

### Quest 11 — Collection notes ✅
`collection_notes(kind=called|promised|unreachable|guarantor|other)`.
Endpoints + drawer inside client detail modal.

### Quest 12 — Audit log reader ✅
`GET /platform/audit` + reader page at `/platform/audit`.

### Quest 13 — Multi-role staff ⏸ (future, see Tier 2 / Q13)

### Quest 14 — "Powered by @MuddatoBot" footer ✅
Auto-appended to outbound messages when `tenant.ads_enabled=true`
(Demo/Starter tiers). UZ + RU variants.

### Quest 15 — Referral leaderboard ⏸ (future)

### Quest 16 — Risk scoring ✅
Auto-computed Low/Medium/High from overdue count + max days late.
Bulk endpoint, badge ring on client list. Gated by plan feature.

### Plans redesign ✅
4 clean tiers replacing 4 legacy plans (deactivated, not deleted):

| | Demo | Starter | Business | Pro |
|---|---|---|---|---|
| Price (UZS/mo) | 0 *(7d trial)* | 99,000 | 299,000 | 599,000 |
| Clients | 5 | 50 | 500 | ∞ |
| Active installments | 5 | 100 | 1,000 | ∞ |
| Products | 3 | 50 | 500 | ∞ |
| Admins | 1 | 1 | 3 | 10 |
| Storage | 50 MB | 500 MB | 5 GB | ∞ |
| Broadcasts | — | — | ✓ | ✓ |
| Ads to clients | shown | shown | — | — |
| Exports | — | basic | full | full |
| Contract PDF | — | — | ✓ | ✓ |
| Risk scoring | — | basic | full | full |
| Custom reminders | — | — | ✓ | ✓ |
| Audit log | — | — | ✓ | ✓ |
| AI assistant | — | — | — | ✓ |
| Multi-branch | — | — | — | ✓ |
| Priority support | — | — | ✓ | ✓ |

### Onboarding card ✅
4-step activation checklist on tenant dashboard. Dismissible.

### Pricing page ✅
`/pricing` — proper card grid. Localized.

### Bot i18n complete ✅
Every inline UZ/RU dict in the bot routers moved to `app.core.i18n.strings`.
Production-grade — adding a new language is one entry per key.

---

## Phase 3 — Cloudflare migration ✅

| # | Work | Status |
|---|------|--------|
| C1 | `_headers` + `_redirects` + `wrangler.toml` for Pages | ✅ |
| C2 | Install `wrangler` CLI globally (npm) | ✅ |
| C3 | `wrangler login` (user OAuth) | ✅ |
| C4 | Create Cloudflare Pages project + first deploy → **https://muddato.pages.dev** | ✅ |
| C5 | Bake `VITE_API_BASE_URL` into build (Fly hostname) | ✅ |
| C6 | Multi-origin CORS allowlist on Fly (`*.pages.dev` + `*.vercel.app` regex + explicit list) | ✅ |
| C7 | Bot's `web_app` URL = canonical (first WEB_BASE_URL entry → muddato.pages.dev) | ✅ |
| C8 | Verify Mini App opens + CORS handshake works from both origins | ✅ |
| C9 | Disable Vercel project after a settling period | ⏳ |

---

## Phase 4 — Tier 1: Revenue & retention ⏳

The next batch after Cloudflare is live.

### Tier 1.1 — Click + Payme webhook integration 🟡 backend ready

**Backend shipped (Phase 4):**
- `provider_transactions` ledger table — UNIQUE(provider, provider_txn_id)
  guarantees idempotency under webhook retries.
- `payme_service.py` — full JSON-RPC 2.0 handler: CheckPerformTransaction,
  CreateTransaction, PerformTransaction, CancelTransaction, CheckTransaction,
  GetStatement. Basic-auth `Paycom:<key>` checked with `secrets.compare_digest`.
  Cancel/refund reverses the credit.
- `click_service.py` — PREPARE + COMPLETE handlers. MD5 signature
  verified constant-time. Cancellation handled.
- Endpoints: `POST /api/v1/payments/webhook/payme` (JSON-RPC),
  `POST /api/v1/payments/webhook/click` (form-urlencoded).
- Both reject when credentials aren't set (Payme: error -32504; Click: -1).

**Required from user:**
- Payme merchant account → set `payme_merchant_key` in platform settings.
- Click merchant account → set `click_service_id`, `click_merchant_id`,
  `click_secret_key`.

**Still TODO (next iteration):**
- Tenant settings UI to paste merchant credentials.
- Mini App "💳 Onlayn to'lash" button to generate the payment URL.
- End-client installment payments (currently only platform subscription).
- Sandbox test runs with real provider credentials.

### Tier 1.2 — Tenant onboarding video + tooltip tour ⏳
60-second video on first login + interactive walkthrough.
Reduces support load by ~40%.

### Tier 1.3 — Smart upgrade prompts ⏳
When tenant hits 80% of any plan limit → modal "Upgrade?".

### Tier 1.4 — Annual pricing with 2 months free ⏳
`Plan.annual_price` column + checkbox in pricing page.

### Tier 1.5 — Renewal payment reminders ⏳
3 days before `next_billing_at` → DM owner if balance < plan.price.

---

## Phase 5 — Tier 2: Trust & professionalism ⏳

### Tier 2.1 — PDF contract generation ⏳
Quest 9 was text-only. With logo + tenant branding (needs R2 storage).
Generate via `reportlab` or `weasyprint` on tenant request.

### Tier 2.2 — OFD / fiscal receipt integration ⏳
UZ tax compliance. Submit fiscal receipt per approved payment to OFD provider
(Soliq.uz API). Lets MuddatoBot become a legal register for tenants.

### Tier 2.3 — Two-factor for tenant admins ⏳
SMS OTP via Eskiz.uz on login from new device.

### Tier 2.4 — Custom subdomain per tenant ⏳
`mycompany.muddato.uz` (Pro tier).

### Tier 2.5 — Sentry + PostHog ⏳
Sentry: errors before user reports. PostHog: drop-off analytics.

### Tier 2.6 — Multi-role staff (Q13) ⏳
Owner / Manager / Cashier / Collector / Viewer roles.

### Tier 2.7 — Referral leaderboard (Q15) ⏳
Top inviters this month, public.

### Tier 2.8 — Logo upload (Q10 UI) ⏳
Cloudflare R2 bucket + frontend upload widget. Needs S3-compatible creds.

---

## Phase 6 — Tier 3: Differentiation ⏳

### Tier 3.1 — AI assistant (Q23) ⏳
OpenAI/Claude key. Read-only Q&A over tenant's own data.
"Bugun kimlar to'lashi kerak?" → real answer in Uzbek.
**Pro-tier exclusive.**

### Tier 3.2 — AI message generator (Q24) ⏳
Polite reminder / firm overdue / thank-you. Owner picks tone, edits, sends.

### Tier 3.3 — Voice input (Q25) ⏳
Voice → speech-to-text → parsed draft installment → owner confirms.
**High risk, gate behind multiple confirmations.**

### Tier 3.4 — WhatsApp Business API parity ⏳
Same backend, WA ingress.

### Tier 3.5 — Delivery integration ⏳
BTS Express / Yandex Doc / Korzinka.

### Tier 3.6 — Marketplace / partner directory ⏳
Public page of active tenants by city + category.

---

## Phase 7 — Tier 4: Ops & scale ⏳

| Item | Notes |
|---|---|
| Multi-region Fly | Add Tashkent region — half the latency |
| Staging environment | Second Fly app + Supabase branch |
| Database backups offsite | Weekly `pg_dump` to R2 |
| Status page | `status.muddato.uz` |
| Public API + webhooks | ERPNext / 1C integrations |

---

## Phase 8 — Tier 5: Adjacent products ⏳

| Product | Idea |
|---|---|
| MuddatoCRM | Generic SMB CRM, 80% code reuse |
| MuddatoAccounting | Inventory + bookkeeping plug-in |
| MuddatoMarket | Group-buying / supplier discovery for tenants |

---

## ❌ Rejected / not recommended

| Item | Why |
|---|---|
| Branches today | Premature before product-market-fit |
| Voice-creating real installments without confirmation | Liability — financial records from voice is risky |
| Cross-business shared blacklist | UZ personal-data law; legally fraught |
| Storing receipts on Internet Archive | Public by design; receipts are private |
| Storing receipts via private Telegram channel as a "bucket" | Adds indirection without solving the public-URL problem |

---

## Storage strategy (decided)

- **Receipts** → stay on Telegram (`telegram_file_id`). Free, encrypted, works today. No migration.
- **Tenant logos + contract PDFs (when added)** → **Cloudflare R2** (S3-compatible, free egress, native to Pages). Awaiting fresh credentials.
- **Database backups** → weekly `pg_dump` to R2 (Phase 7).

---

## Migration history

| Rev | Title | Done |
|---|---|---|
| 0001 | Initial baseline (create_all from current models) | ✅ |
| 0002 | Add `card_type` to platform/tenant cards | ✅ idempotent |
| 0003 | Add `variant_attributes` to global models | ✅ idempotent |
| 0004 | Add `first_name` / `last_name` to clients | ✅ idempotent |
| 0005 | Bot user prefs + name_ru columns on brands/models | ✅ |
| 0006 | Referrals + promos + non-tenant user mgmt | ✅ |
| 0007 | Contracts + reminders + collection notes + biz profile | ✅ |

---

## How to test the current build

```bash
# Backend tests
cd backend && pytest -q
# Expected: 25 passed

# Local stack (against Supabase + Upstash)
docker compose -f docker-compose.supabase-example.yml up -d

# Frontend type-check
cd frontend && npx tsc --noEmit

# Seed catalog (idempotent — safe to re-run)
docker compose -f docker-compose.supabase-example.yml exec api python -m app.cli catalog
```

---

*Last updated: 2026-05-27*
