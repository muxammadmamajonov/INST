# Muddato — Production-Readiness Audit (10M-user launch scenario)

**Auditor:** multi-agent deep audit (specialist auditors over the real source, each with an adversarial verification pass) + manual source verification of pivotal claims.
**Latest re-audit:** 2026-06-08 · **Branch:** `main` @ `13a12da` (187 commits past the original baseline)
**Original audit:** 2026-06-04 · **Branch:** `main` @ `0b1b869`
**Scope:** backend (FastAPI/aiogram), frontend (React/Vite), 70 Alembic migrations, infra (Fly.io 2× web + 1× worker process group + Cloudflare Pages + Supabase + Upstash + archive.org), CI/CD (GitHub Actions), ops (Prometheus/Grafana).

> **Re-audit methodology note (2026-06-08):** five specialist auditors re-verified all 25 categories against the *current* source (not the prior findings), opening the actual files and citing `file:line` evidence. Every claim of "resolved" below was confirmed by reading the implementing code and its test. The original 2026-06-04 scores are retained in the scorecard's **Old** column for delta context.

---

## 1. Executive summary

Muddato has moved from **promising prototype** to **credible, production-grade regional fintech SaaS**. The domain core was always strong — money is `Decimal` end-to-end, payment webhooks (Click two-phase, Payme JSON-RPC) use constant-time HMAC and `with_for_update()` row locks, provider secrets and PII (passport/JSHSHIR) are encrypted at rest, Telegram OAuth and WebApp `initData` are HMAC-verified, and multi-tenant isolation is enforced both in the application layer (`resolve_tenant()`) **and** now at the database layer (Postgres RLS). The 187 commits since the first audit added the operational nervous system the prototype was missing.

**What changed since 2026-06-04 (all seven P0 blockers resolved):**
- **Privacy P0 eliminated** — passport/ID/employment photos no longer touch public archive.org; identity media now goes to a private store (`store_kyc_image`) served via an authenticated, tenant-bound, encrypted-ref proxy, magic-byte-sniffed and re-encoded to WebP (EXIF stripped). Self-service export + erasure, consent/lawful-basis capture, retention jobs, and DPA/residency/consent docs all landed.
- **Operability built out** — Sentry actually `init()`ed (front + back), structlog JSON logging, request-id correlation middleware, Prometheus RED + domain metrics, Grafana dashboard + alert rules, and real `/ready` probes (DB + Redis) wired into Fly's drain check.
- **Horizontal scale unblocked** — web and scheduler split into separate Fly process groups (`app` ×2 + `worker` ×1); cron protected by a Postgres TTL lease lock; env-driven DB pooling; Payme webhook auth replaced O(T) Fernet scan with an O(1) blind-index lookup.
- **CI/CD stood up** — 6-job GitHub Actions pipeline (ruff + mypy hard gate + pytest + real-Postgres migration & HTTP-integration tiers + frontend lint/type/test/build + CVE scan), coverage floor, CD gated on green CI, SBOM + signed provenance, digest-pinned base images, daily off-site DB backup.
- **Money-correctness edges closed** — early-payoff discount now actually applied (and stale-discount cleared on non-settling payments), plan-limit enforcement made atomic via row lock, payment idempotency hardened with row locks + status guards on every webhook path, invoice settlement from prepaid balance.

**Verdict: clearable for a controlled/staged production launch. ~79/100 for enterprise launch readiness.** The remaining gaps are second-order (validated load capacity, table partitioning, rehearsed DR, read-through cache, circuit breakers) rather than blockers, plus a small set of deliberate, documented tradeoffs (JWT in localStorage for the Telegram WebView, fail-open rate limiting for availability, Tokyo DB residency pending the first strict-residency tenant).

---

## 2. 10M-active-users launch verdict

**Can this launch today for a controlled production rollout? → YES, with the operational activation steps below.**
**Can this launch today for 10M sustained active users? → NOT YET — but the architecture no longer *blocks* it; it needs proof + provisioning, not redesign.**

The single-machine ceiling is gone: the web tier runs ≥2 stateless machines behind autoscale with env-driven pooling, and the scheduler is a separate, lease-locked worker process. The Payme webhook is O(1). What stands between here and validated 10M-scale is **operational, not architectural**:

1. **Load capacity is unproven.** A Locust harness exists (`tests/load/`) but has not been executed against staging; there is no validated req/s ceiling or SLO. Conservative defaults (pool 10/machine, 2 machines) are a config change away from more headroom, but nobody has measured the wall yet.
2. **No table partitioning** on the hot financial tables (installments/payments/customers). Fine for early scale; needed before tens of millions of rows.
3. **DR is documented but unrehearsed.** Off-site backup workflow + RPO/RTO runbook exist, but the backup repo-secrets are unset and no restore drill has been run — RPO/RTO are aspirational until proven.
4. **No read-through cache** and **no circuit breakers** on outbound providers — the system relies on horizontal scale + retry/backoff + fail-open RL rather than load-shedding.

**Activation checklist before opening the doors wide:** set the CD/backup repo secrets and run a restore drill; execute the load harness against staging and set SLOs/alerts off the measured numbers; raise pool/machine counts to the measured target; design partitioning for the hot tables; decide the data-residency question for any strict-residency (gov/enterprise) tenant.

---

## 3. Scorecard

| # | Category | Old | New | Status | Main reason (current) |
|---|----------|:--:|:--:|--------|-------------|
| 1 | Security | 6 | **8** | strong | Security-headers middleware + CSP, constant-time webhook/sig checks, CVE gate, WebP re-encode kills inline-XSS. *Residual: JWT in localStorage (by design), fail-open RL (by design).* |
| 2 | Architecture | 6 | **8** | strong | Web/worker split done; clean layering. *Residual: `calc.ts`/`calc.py` still duplicated; no OpenAPI→TS typegen.* |
| 3 | Database | 7 | **8** | strong | DB-layer RLS backstop, retention jobs, money `Numeric`. *Residual: no partitioning; soft-delete still not globally filtered.* |
| 4 | Backend / API | 6 | **8** | strong | Shared httpx retry/backoff, global error envelope + IntegrityError mapping, bare-except eliminated. *Residual: most routes hand-roll dicts (low `response_model` coverage).* |
| 5 | Frontend | 6 | **8** | strong | Vitest suite (40 tests), Sentry + ErrorBoundary, route code-splitting. *Residual: JWT in localStorage.* |
| 6 | UX / UI | 6 | **8** | strong | Many UX rounds; discard-confirm on the 4-step modal, empty/loading states. *Residual: confirm-on-discard, not true draft autosave.* |
| 7 | Telegram bot | 6 | **9** | excellent | Bounded TTL Bot/Dispatcher cache, update dedup, 30 msg/s throttle, webhook secret charset-safe. |
| 8 | Auth & Authz | 7 | **9** | excellent | Impersonation fully audited + impersonator-stamped; invitation claim row-locked; per-user token-revocation epoch; atomic staff cap. |
| 9 | Reliability | 4 | **8** | strong | 2× web + lease-locked worker, real `/ready` DB+Redis probe, retry/backoff. *Residual: no circuit breakers; worker is single-machine.* |
| 10 | Scalability | 4 | **7** | good | O(1) Payme lookup, env-driven pooling, autoscale. *Residual: no read cache; defaults conservative; capacity unmeasured.* |
| 11 | Performance | 5 | **8** | strong | Covering cron index, N+1 killed, keyset batching, CPU-bound render offloaded to threads. *Residual: archive.org upload still inline.* |
| 12 | Observability | 3 | **8** | strong | Sentry init (front+back), structlog JSON, request-id, Prometheus RED + domain metrics, Grafana + alerts. *Residual: no OTel tracing (Sentry sampling only).* |
| 13 | Maintainability | 6 | **7** | good | Seed-on-boot removed (migrations run once via release_command). *Residual: mixed `rNN`/semantic migration names; calc duplicated.* |
| 14 | Testing / QA | 4 | **8** | strong | 6-job CI, integration + migration + RLS + isolation tests, frontend vitest, load harness. *Residual: 50% coverage floor; load unexecuted; no E2E.* |
| 15 | DevOps / Deploy | 3 | **8** | strong | CI gates (lint/type/test/build/CVE), CD gated on green CI deploying the exact SHA, SBOM + provenance, digest-pinned base, daily backup, rollback runbook. *Residual: secrets must be set to go live.* |
| 16 | API design | 6 | **8** | strong | Validated pagination bounds (`ge/le`) on every list route, consistent error shapes. *Residual: no shared `PageParams`; hand-rolled serializers.* |
| 17 | Data validation | 6 | **8** | strong | BE `UzPhone` validator, money/qty/price `Field` bounds. *Residual: tenant-dashboard `CustomerIn`/`GuarantorIn.phone` length-checked only, not `UzPhone`.* |
| 18 | Error handling | 5 | **8** | strong | Zero bare `except:`; global handlers; correlation id on every response; remaining broad excepts are logged best-effort guards. |
| 19 | Accessibility | 4 | **7** | good | a11y rounds shipped (aria-labels, focus mgmt). *Residual: `Modal` lacks `aria-labelledby`.* |
| 20 | i18n / l10n | 6 | **7** | good | App-wide uz+ru parity, platform modals translated. *Residual: `SmartContact.tsx` still leaks hardcoded uz; no ICU plural rules.* |
| 21 | Admin panel | 6 | **7** | good | Impersonation audited + banner. *Residual: some destructive actions lack confirm/soft-delete.* |
| 22 | Business logic | 6 | **8** | strong | Payoff discount applied + stale-discount cleared, atomic plan limits, idempotent payment apply, prepaid-balance settlement. |
| 23 | Payments / 3rd-party | 5 | **8** | strong | Broadcasts off-request + throttled, Click/Payme row-locks + idempotency everywhere, Eskiz no-retry by design (double-charge safety). |
| 24 | Data privacy / compliance | 3 | **8** | strong | Private signed KYC media (P0 gone), consent/lawful-basis, self-service export+erasure, retention, DPA docs. *Residual: Tokyo data residency deferred to first strict-residency tenant.* |
| 25 | DR / backup | 3 | **8** | strong | Daily off-site pg_dump→S3, RPO/RTO runbook, migration-rollback safety, quarterly DR-drill checklist. *Residual: secrets unset; no drill rehearsed yet.* |

**Overall: ~79/100** (was 52/100). Sum 197/250.

---

## 4. Blocker status

### Original P0 launch blockers — ALL RESOLVED

- **P0-1 [Scalability] Externalize background jobs / remove single-machine ceiling — ✅ RESOLVED.** `app/worker.py` + `fly.toml` `[processes]` split `app` (uvicorn, `RUN_SCHEDULER=false`, `min_machines_running=2`) from `worker` (`python -m app.worker`). Cross-machine cron overlap guarded by a Postgres TTL lease lock (`scheduler.py` `single_instance`).
- **P0-2 [Scalability] DB pool ceiling 10 — ✅ RESOLVED (env-driven).** `db.py` reads `pool_size`/`max_overflow` from settings (`pool_pre_ping`, `pool_recycle=1800`, pooler-aware). Defaults conservative (10/machine × ≥2 machines) and raisable by config.
- **P0-3 [Privacy] Passport/ID photos on public archive.org — ✅ RESOLVED.** `store_kyc_image` routes identity media to a private store/`KycBlob`; served via authenticated tenant-bound encrypted-ref proxy `/api/tenant/kyc-media`; magic-byte sniff + WebP re-encode + EXIF strip. archive.org now used only for non-identity catalog/product images.
- **P0-4 [Observability] Sentry/structlog inert — ✅ RESOLVED.** `observability.py` calls `sentry_sdk.init()` (DSN-gated, PII off) from `main.py` + `worker.py`; structlog JSON renderer; `RequestContextMiddleware` binds request-id; `/metrics` Prometheus instrumentator + domain metrics; frontend Sentry DSN-gated.
- **P0-5 [Scalability/Security] O(T) Payme webhook scan — ✅ RESOLVED.** `webhooks/payme.py` uses a `payme_secret_bidx` blind index (migration `r70`) → single decrypt + constant-time compare. O(1) regardless of tenant count.
- **P0-6 [Security] No security headers — ✅ RESOLVED.** `SecurityHeadersMiddleware` (X-Content-Type-Options, X-Frame-Options DENY, Referrer-Policy, prod HSTS); SPA CSP enforced via Cloudflare `_headers`.
- **P0-7 [DevOps/Testing] No CI / zero integration tests — ✅ RESOLVED.** `ci.yml` 6 blocking jobs incl. real-Postgres Alembic full-chain apply, HTTP integration + tenant-isolation tier, mypy hard gate, coverage floor (#176). Payment-webhook, RLS, dedup, idempotency integration tests present; Locust load harness in `tests/load/`.

### Original elevated P1s

- **P1-A [Security] JWT in localStorage — UNCHANGED (deliberate).** Still `localStorage` with 14-day TTL; documented Telegram-iOS-WebView/ITP rationale. **Mitigated** by the new per-user token-revocation epoch ("log out everywhere" before expiry). Revisit if moving off the Telegram WebView.
- **P1-B [Business] Early-payoff discount quoted but not applied — ✅ RESOLVED.** `execute_payoff` persists `payoff_discount_amount`; settlement target lowered accordingly; stale discount cleared on non-settling payments (#120).
- **P1-C [Business] Plan-limit read-then-write race — ✅ RESOLVED.** `plan_limits.locked_staff_decision` does `SELECT … FOR UPDATE` on the tenant row then re-counts (#135).
- **P1-D [Auth] Impersonation no audit trail — ✅ RESOLVED.** Every super-admin tenant-enter writes `tenant.super_admin_enter`; `audit.set_impersonator` stamps subsequent mutations (#127/#128).
- **P1-E [Reliability] Unthrottled synchronous broadcast — ✅ RESOLVED.** Dispatched via `BackgroundTasks` into a delivery coroutine with `asyncio.sleep(0.03)` between sends (≤~30 msg/s).
- **P1-bot [Bot] Unbounded cache / no 429 / no dedup — ✅ RESOLVED.** Bounded TTL Bot/Dispatcher cache (#154), update dedup (#180-adjacent), send throttle.

---

## 5. Remaining open items (current backlog)

These are the post-re-audit residuals. None is a launch blocker; the first cluster gates *10M-scale GA*, the rest are quality/hardening.

### Scale-GA gating (do before high-traffic GA)
- **Execute the load harness** against staging; publish a measured req/s ceiling + set SLOs/alerts off it. (Harness exists, never run.)
- **Table partitioning** design for installments/payments/customers (and per-tenant query plans).
- **Rehearse DR**: set backup/CD repo secrets, run a real restore, validate RPO/RTO against the runbook targets.
- **Raise pool/machine defaults** to the measured target once capacity is known.

### Security / privacy
- Decide **data residency** for strict-residency (gov/enterprise) tenants — prod DB is Tokyo (`docs/DATA-RESIDENCY.md`), a documented deferred decision.
- Optional: tighten CSP `img-src`/`connect-src https:` (currently broad).
- Optional: move JWT to `HttpOnly` cookie if/when off the Telegram WebView.
- Bump aiogram to clear the two suppressed aiohttp CVEs (`ci.yml` allowlist).

### Reliability / performance
- **Circuit breakers** on outbound providers (Click/Payme/Telegram/Eskiz) to shed load on sustained outage.
- **Read-through cache** for hot customer/installment list paths.
- Offload archive.org catalog uploads to the worker (currently inline → upload-latency tail).
- Consider a second worker machine (lease lock already makes >1 safe; cron is unavailable during a single-worker outage).

### Correctness / quality
- Apply `UzPhone` to tenant-dashboard `CustomerIn.phone` / `GuarantorIn.phone` (currently length-checked only).
- Add `response_model` to the bulk of routes (kill hand-rolled `_customer_dict`/`_guarantor_dict` drift risk); extract a shared `PageParams`.
- Unify `calc.ts`/`calc.py` (generate one source) + add a FE/BE parity test.
- a11y: `aria-labelledby` on `Modal`; finish ICU plural rules.
- i18n: extract remaining hardcoded uz in `SmartContact.tsx`.
- Raise the coverage floor above 50%; add E2E (Playwright) for the core installment→payment flow.
- Global soft-delete filter (`with_loader_criteria`); consolidate `rNN`/semantic migration naming.
- OpenTelemetry spans if cross-service tracing is wanted beyond Sentry sampling.

---

## 6. Field / input-validation audit (current state)

Legend: **FE** = frontend, **BE** = backend enforcement, **AC** = acceptance.

| Field / Endpoint | Status | Note |
|---|---|---|
| **Email** | ✅ | `EmailStr` on BE schemas; FE inline validation. |
| **Phone** (auth/signup/invite) | ✅ | BE `UzPhone`/`UzPhoneOpt` AfterValidator (`core/validators.py`), normalize to E.164. |
| **Phone** (tenant-dashboard `CustomerIn`/`GuarantorIn`) | ⚠️ | Only `Field(min_length=4, max_length=32)` — **not** `UzPhone`. Mitigated by SMS-send-time normalization. *Open item.* |
| **Money: payment amount** | ✅ | `PaymentIn.amount Field(gt=0, le=1e12)`; `InitiatePaymentIn.amount gt=0, max_digits=14, decimal_places=2`. |
| **Money: principal/markup/plan inputs** | ✅ | BE recomputes schedule; plan price/limit/overage `ge=0` (#134); installment/product prices `ge=0`. |
| **Installment item qty / unit_price** | ✅ | Bounded at the schema. |
| **Dates / reminders** | ✅ | tz-aware UTC; holiday shift. |
| **File upload (identity/product/receipt)** | ✅ | Magic-byte sniff + WebP re-encode + EXIF strip (`services/media.py`); identity → private store. |
| **Pagination** | ✅ | `Query(ge=1, le=200)` + offset cap on every list route (`test_pagination.py`). |
| **JSHSHIR** (national ID) | ✅ | `^\d{14}$`; Fernet-encrypted at rest; hashed for the risk graph. |
| **Hidden/internal** (`tenant_id`, `amount`, `plan_code`) | ✅ | `tenant_id` from session/header via gated `resolve_tenant` + DB-layer RLS; amounts server-derived. |

---

## 7. Roadmap (forward)

**To activate full production (operational, ~days):**
- Set CD + backup + Sentry-DSN repo/Fly secrets; confirm CD deploys on green CI.
- Run a DR restore drill; validate RPO/RTO; mark the runbook proven.
- Execute the Locust harness against staging; set SLOs + wire alert thresholds.

**To reach 10M-scale GA (~weeks):**
- Partition hot financial tables; raise pool/machine counts to measured target; add read-through cache.
- Circuit breakers on outbound providers; second worker machine.
- Resolve data-residency for strict-residency tenants.
- Raise coverage floor; add E2E; OTel tracing if desired.

**Continuous hardening:**
- Unify calc + parity test; `response_model` rollout; finish a11y/i18n residuals; aiogram bump to clear CVEs; pen test + dependency CVE gate (already gating in CI).

---

## 8. Final verdict

**Score: ~79/100** (up from 52/100 on 2026-06-04). The 187 commits did exactly what the first audit said was needed: they kept the strong domain core and built production operations around it. **All seven P0 blockers and the headline P1s are resolved and verified in-source.** The privacy P0 (public ID photos) is gone, the app is observable and horizontally scalable, CI/CD gates every merge, and the money-correctness edges are closed with tests.

It is **safe for a controlled/staged production launch now**, pending the operational activation steps (secrets, DR drill, load run). It is **not yet proven for a 10M-user public GA** — but the remaining work is *measurement and provisioning* (load test, partitioning, rehearsed DR, capacity raise), not architecture. The deliberate tradeoffs (localStorage JWT under the Telegram WebView, fail-open rate limiting, Tokyo residency) are documented and defensible for the current stage.

**To reach 90+/100:** prove the load ceiling and set SLOs; partition the hot tables and rehearse DR (Scalability/DR 7–8 → 9); add circuit breakers + read cache (Reliability/Perf 8 → 9); finish the quality residuals — `response_model` rollout, calc unification, a11y/i18n cleanup, higher coverage + E2E. None of these is a redesign; they are the difference between "credible regional fintech SaaS" and "proven at national scale."
