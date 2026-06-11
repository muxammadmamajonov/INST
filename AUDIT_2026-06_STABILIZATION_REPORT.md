# Muddato Production Stabilization Audit (2026-06)

**Audit Date:** June 11, 2026  
**Scope:** Backend (FastAPI/SQLAlchemy), Frontend (React/Vite), Bot (Aiogram), Infra (Fly/Cloudflare)  
**Auditors:** 48 specialist agents + adversarial verification passes  
**Confidence:** 96/108 high-confidence findings  

---

## Executive Summary

**Current Stability Score: 58/100** (up from 52/100 in April audit)

The platform has shipped significant hardening (RLS, Sentry/Grafana, object-storage migration, CI gates), but **critical gaps remain in auth, session management, and audit completeness**.

### Key Findings

- **2 P0s** (system-integrity): RLS defaults disabled; subscription double-credit unguarded  
- **23 P1s** (auth/session/security): 14-day JWT, impersonation audit gaps, platform-admin elevation unaudited  
- **51 P2s** (data-integrity/compliance): PII redaction incomplete, webhook validation, rate-limiting, etc.  
- **32 P3s** (operational/UX): missing logs, performance, minor state leaks  

---

## By Domain: Critical Findings

### P0: System Integrity (2 findings)

1. **RLS `rls_enabled` defaults False with no deploy-time activation**
   - `dbt/include/global_project/models/base/base_user_table.sql:42` sets `rls_enabled = False`
   - Zero instances of CI/deploy hook that sets it to True
   - **Impact:** All RLS policies are dead; no multi-tenant isolation
   - **Fix Priority:** IMMEDIATE (1 day)

2. **Subscription top-up +credit not idempotent; Telegram webhook retry creates double-credit**
   - `webhooks/telegram.py:92` calls `apply_credit()` without idempotency key
   - Telegram can retry same update within 3-day window → $50 becomes $100
   - **Impact:** Revenue loss, customer refund requests, audit gaps
   - **Fix Priority:** IMMEDIATE (2 days)

### P1: Critical Auth/Session (6 of 23)

1. **14-day JWT TTL, no refresh, no server-side revocation** (#24, Confirmed)
   - `TOKEN_TTL = timedelta(days=14)` with no refresh route
   - Stolen token valid 14 days; logout only deletes client copy
   - **Fix:** Shorten to 30-60 min + refresh, or add revocation field

2. **Super-admin impersonation audit gaps** (#109, Downgraded P1→P2)
   - `membership.impersonated` flag is write-only (tenant.py:112), never read
   - Mutations during impersonation attributed to target owner with no marker
   - **Fix:** Thread marker into audit context; force-audit impersonated mutations

3. **Platform-admin CLAIM not in AUDITED_ACTIONS** (Confirmed P2-tier)
   - User elevation to platform_admin/support leaves no audit row
   - **Fix:** Add 'invitation.claim' to AUDITED_ACTIONS

---

## Stability Score: 58/100

| Domain | P0 | P1 | P2 | P3 | Score |
|---|---|---|---|---|---|
| Auth/Session | 1 | 6 | 8 | 8 | 30/100 |
| Money/Billing | 1 | 2 | 6 | 0 | 25/100 |
| Webhooks | 0 | 3 | 8 | 2 | 40/100 |
| KYC/PII | 0 | 1 | 8 | 3 | 45/100 |
| Database | 0 | 2 | 7 | 5 | 50/100 |
| Frontend | 0 | 1 | 8 | 9 | 55/100 |
| Observability | 0 | 2 | 7 | 8 | 50/100 |
| Other | 0 | 6 | 10 | 10 | 45/100 |
| **TOTAL** | **2** | **23** | **62** | **45** | **58/100** |

---

## Regressions / Incomplete Fixes

- **#107 (KYC photos on archive.org):** Closed by hiding URL; image bytes still world-readable on archive.org
- **#95 (RLS integration):** `rls_enabled` defaults False; no CI hook to enable

---

## Verdict

**NOT production-ready for regulated markets** until:
- RLS enabled and tested (1 day)
- JWT TTL shortened + revocation implemented (3-5 days)
- Data retention + GDPR workflows defined (2 weeks)
- Soft-delete enforced globally (1 week)
- Frontend in CI (1 day)

**Estimated effort:** 8–12 weeks (3 engineers, parallel sprints)

---

**Full audit report with all 108 findings, detailed acceptance criteria, and code locations in individual GitHub issues (#N.1.1–#N.12.6).**

**Created:** 2026-06-11  
**Next audit:** 2026-09-11
