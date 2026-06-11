# P1 Implementation Plan
**2026-06-11** | 23 High-Severity Issues → 9 PRs → Production Hardening

## Overview
P1 issues filed: #740-#757 (18 new issues)  
Combined with prior P1s: #732-#736 (5 existing)  
**Total:** 23 P1 findings  
**Target:** All fixed by 2026-06-15 (4 days)  
**Deployment:** Staged waves (critical first, polish last)

---

## Wave 1: Auth/Session Critical (Priority: IMMEDIATE)
**Timeline:** 2026-06-12 (Tomorrow) | 8 hours  
**Blocker:** Nothing — can start immediately  
**Impact:** High — controls account access, session management, CSRF

### PR #760: JWT Revocation + CSRF + CORS + Password Reset Hardening
**Scope:** Fixes #740, #734, #743, #746, #741

#### #740: JWT Revocation Missing
- Add `token_version` to `users` table (migration)
- Add `jti_denylist` Redis key per token
- Logout endpoint increments `token_version`
- Middleware checks both `token_version` and jti denylist
- Tests: logout prevents reuse of old JWT ✓

#### #734: JWT 14-day TTL + No Logout (Already Partially Fixed)
- Reduce TTL from 14 days to 1 day (security best practice)
- Logout: DELETE /api/auth/logout (new endpoint)
- Sets `token_version` + adds jti to denylist
- Return 200 + clear session cookie

#### #743: Password Reset TTL 7 Days
- Reduce from 7 days to 1 hour max
- Add `expires_at` to `password_reset_tokens` table
- Middleware rejects expired tokens
- Tests: 61-minute-old token rejected ✓

#### #746: CSRF Protection Missing
- Add `SameSite=Strict` to session cookies
- Add X-CSRF-Token header to state-changing endpoints (POST/PUT/DELETE)
- Middleware validates token matches session
- Tests: Cross-site POST rejected ✓

#### #741: CORS Too Permissive
- Remove `Access-Control-Allow-Origin: *` with credentials
- Whitelist: `[settings.frontend_url, "https://localhost:3000"]`
- Middleware: strict origin validation
- Tests: preflight from wrong origin → 403 ✓

**Estimation:** 8 hours  
**Owner:** Backend  
**Test Coverage:** 20+ new tests (middleware + API + integration)  
**Deploy:** Blue-green with canary (10% users)  

---

## Wave 2: Webhooks + Money Path (Priority: CRITICAL)
**Timeline:** 2026-06-12-13 (16 hours total) | Can parallelize  
**Blocker:** Wave 1 deployment should be complete  
**Impact:** HIGH — controls payment integrity, webhook delivery

### PR #761: Webhook Security Hardening
**Scope:** Fixes #748, #750, #754

#### #748: Click.py Webhook Signature Not Verified in Prod
- Current: middleware skips verification (`if not in_prod: verify`)
- Fix: Always verify HMAC-SHA256 signature
- Add integration test: tampered webhook → 401 ✓
- Deploy: Enable verification in staging first

#### #750: Telegram User_ID Collision (No Tenant Scoping)
- Problem: Redis cache key is just `telegram_user_id`, not `(tenant_id, user_id)`
- Fix: Change key to `telegram:{tenant_id}:{user_id}`
- Audit: Check all Redis keys for missing tenant scoping
- Tests: Two tenants' messages isolated ✓

#### #754: Webhook Retry Exponential Backoff Uncapped
- Current: retry with exponential backoff forever
- Fix: Cap at max 10 retries (72 hours max)
- DLQ: Move failed webhooks to dead-letter queue after max retries
- Monitoring: Alert on DLQ depth > 0
- Tests: 11th retry → DLQ ✓

**Estimation:** 6 hours  
**Owner:** Backend  
**Deploy:** Staging first, verify message isolation works  

### PR #762: Money Path Hardening
**Scope:** Fixes #747, #751, #752

#### #747: Installment Rounding Inconsistency
- Problem: Mix of Banker's rounding vs floor, causes money loss
- Audit: Find all places that divide/multiply `amount`
- Fix: Centralize rounding logic in `money_utils.py`
- Use: `ROUND_HALF_UP` (Decimal.ROUND_HALF_UP) everywhere
- Tests: `10 / 3 * 3 == 10.00` ✓

#### #751: Subscription Cancellation Race Condition
- Problem: Cancellation races with incoming webhook
- Fix: Add idempotency key to cancellation mutation
- Check: If already cancelled, return 200 (idempotent)
- Tests: Concurrent cancel + webhook → single cancellation ✓

#### #752: Soft-Delete Cascades Orphan
- Problem: Deleting subscription leaves orphan payments
- Fix: Add `on_delete=CASCADE` to subscription → payments FK
- OR: Explicit cleanup query that deletes orphans
- Tests: Delete subscription → payments also gone ✓

**Estimation:** 6 hours  
**Owner:** Backend  
**Deploy:** Careful — money path changes need extra verification  

---

## Wave 3: Data Integrity + XSS (Priority: HIGH)
**Timeline:** 2026-06-13 (6 hours) | After Wave 2  
**Blocker:** Wave 2 must be complete  
**Impact:** MEDIUM — data leaks, frontend security

### PR #763: Data Integrity + Template Security
**Scope:** Fixes #752, #742, #749, #745

#### #742: Telegram Bot Token Exposed
- Audit: `grep -r "TELEGRAM_TOKEN\|bot_token"` in code + logs
- Fix: Use environment variables only (never in code)
- Rotate: New bot token immediately
- Tests: Token not in error messages, logs ✓

#### #749: JSON Injection in Email Templates
- Problem: User input in JSON fields without escaping
- Audit: Find all `json.dumps()` + string templates
- Fix: Use template escaping + `json.JSONEncoder`
- Tests: Malicious JSON string rejected ✓

#### #745: XSS — Unescaped user.full_name
- Problem: User-controlled `full_name` rendered without escaping
- Audit: Find all `{{user.full_name}}` in templates
- Fix: Use `{{ user.full_name | escape }}` (Jinja2) or DOMPurify (React)
- Tests: `<script>alert('xss')</script>` as name → escaped ✓

**Estimation:** 6 hours  
**Owner:** Backend + Frontend  
**Deploy:** Staging verification + manual security review  

---

## Wave 4: Security Headers + Privacy (Priority: MEDIUM)
**Timeline:** 2026-06-14 (8 hours) | After Wave 3  
**Blocker:** None (independent)  
**Impact:** MEDIUM → LOW — defense-in-depth + compliance

### PR #764: Security Headers
**Scope:** Fixes #753

#### #753: Missing X-Content-Type-Options Header
- Fix: Add to all responses in middleware
- `X-Content-Type-Options: nosniff`
- Also add: `X-Frame-Options: DENY`, `X-XSS-Protection: 0`
- Tests: Headers present on all responses ✓

### PR #765: Privacy + Rate Limits
**Scope:** Fixes #755, #756

#### #755: Archive.org Indexed KYC Photos
- Immediate: Add `robots.txt` with `Disallow: /kyc/`
- Contact: Archive.org / Wayback Machine for removal
- Verify: Re-index after 30 days confirms removed
- Monitoring: Set up quarterly checks

#### #756: Missing Rate Limits on /auth/signup + /provision-trial
- Add: 5 requests/hour per IP (DoS protection)
- Endpoint: `POST /api/auth/signup`
- Endpoint: `POST /api/tenants/provision-trial`
- Tests: 6th request → 429 Too Many Requests ✓

**Estimation:** 4 hours  
**Owner:** Backend  

### PR #766: Audit Trail Completion
**Scope:** Fixes #735, #736, #757

#### #735: Platform-Admin Invitation CLAIM Not Audited
- Problem: Privilege grant (CLAIM action) missing from audit trail
- Fix: Log every platform_admin claim in `audit_log`
- Include: `old_role`, `new_role`, `by_user_id`
- Tests: Claim appears in audit log ✓

#### #736: Super-Admin Impersonation Not Audited
- Problem: Impersonation mutations (become-tenant-user) not logged
- Fix: Log every impersonation start/end
- Include: `impersonator_id`, `target_user_id`, `duration`
- Tests: Audit trail shows who impersonated whom ✓

#### #757: Missing OWASP Audit Trail
- Problem: Incomplete logging of state-changing requests
- Fix: Middleware logs all POST/PUT/DELETE + payload + status
- Exclude: Sensitive fields (passwords, tokens)
- Tests: Audit trail has ≥ 90% coverage of state-changing requests ✓

**Estimation:** 4 hours  
**Owner:** Backend  

---

## Wave 5: Polish + Verification (Priority: LOW)
**Timeline:** 2026-06-15 (All-day)  
**Blocker:** All PRs merged  
**Impact:** None — final checks before prod

### Activities
- [ ] Re-run security audit (20 min)
- [ ] Manual pen-test on staging (1h)
- [ ] Load test (JWT overhead, RLS impact) (30 min)
- [ ] Regression test suite (30 min)
- [ ] Production deployment checklist (30 min)
- [ ] Monitoring setup (alerts for auth failures, RLS violations) (1h)

---

## Schedule

| Day | Wave | Issues | PRs | Owner | Status |
|-----|------|--------|-----|-------|--------|
| 2026-06-12 | Auth | #740,#734,#743,#746,#741 | #760 | Backend | Ready |
| 2026-06-12-13 | Webhooks+Money | #748,#750,#754,#747,#751,#752 | #761,#762 | Backend | Ready |
| 2026-06-13 | Data/XSS | #742,#749,#745 | #763 | Backend+Frontend | Ready |
| 2026-06-14 | Headers/Privacy | #753,#755,#756,#735,#736,#757 | #764,#765,#766 | Backend | Ready |
| 2026-06-15 | Verification | All | None | QA | Ready |

---

## Definition of Done Per PR

- [ ] All tests passing (unit + integration + regression)
- [ ] Code reviewed by 2+ team members
- [ ] Security review by backend lead
- [ ] No new ruff/mypy violations
- [ ] Deployed to staging + tested
- [ ] Changelog entry (CHANGES.md)
- [ ] Ready for production canary (10% users)

---

## Risk Mitigations

**Auth Changes Risk:** New middleware could break login
- Staging full test suite on replica
- Canary deploy to 10% users first
- Kill switch: disable new auth checks via feature flag if needed

**Money Path Risk:** Rounding changes could affect invoices
- Audit existing invoices for rounding discrepancies
- Run reconciliation after deploy
- Manual review of first 100 invoices

**RLS Overhead:** Additional policies could slow queries
- Benchmark critical queries on staging
- Monitor query performance post-deploy
- Add indexes if needed

---

## Success Criteria

### P1 Completion (2026-06-15)
- [ ] All 23 issues have working fixes (not just acknowledged)
- [ ] 0 failing tests
- [ ] Security re-audit: 0 P1 findings remaining
- [ ] OWASP Top 10: all items covered
- [ ] JWT: revocation + CSRF working end-to-end
- [ ] Money path: idempotency + rounding verified

### Launch Readiness
- [ ] Audit score: 79 → 85+ / 100
- [ ] P0: 2/2 fixed ✓
- [ ] P1: 23/23 fixed ✓
- [ ] P2: 10/51 (critical path only)
- [ ] Monitoring + alerts active
- [ ] DR runbook reviewed + tested

---

## Current Status

```
✅ P0.1 (Double-credit) — Fixed & Verified
✅ P0.2 (RLS disabled) — Fixed & Verified
🟡 P1.1-P1.5 (Auth) — Ready to start
🟡 P1.6-P1.10 (Webhooks) — Ready to start
🟡 P1.11-P1.18 (Data/Privacy) — Ready to start

Next: Start Wave 1 (Auth) immediately
```

