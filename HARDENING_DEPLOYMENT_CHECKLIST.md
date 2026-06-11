# Production Hardening Deployment Checklist

**Date:** 2026-06-11  
**Status:** Ready for Deployment  
**Branch:** main (commit: 9780f59+)

---

## Executive Summary

This deployment integrates **2 critical P0 security fixes** and confirms **all critical P1 auth/session/security fixes** are already deployed.

### Critical Fixes Integrated This Session

1. **RLS Completion (#95)** — P0 System Integrity
   - Row-Level Security integration tests (7 comprehensive tests)
   - Safe-enable script for zero-downtime RLS activation
   - Production documentation with cutover procedures

2. **HttpOnly Session Cookie (#P1-A)** — P1 XSS Protection
   - JWT moved from localStorage (XSS-accessible) to HttpOnly cookie
   - Secure flag, SameSite=Strict, bearer token fallback

### Previously Integrated Critical Fixes on Main

- #123: JWT revocation via per-user epoch (14-day tokens now revokable)
- #116: Subscription webhook idempotency (eliminates double-credit)
- #124: RLS policies on all tenant tables
- #125: OIDC fail-closed on userinfo error
- #127: Impersonation mutations audit-threaded
- #132: Constant-time webhook/signature checks
- #133: Zero-downtime SECRET_KEY rotation
- #135: Staff-cap race atomically enforced
- #180: Invitation token claim one-shot lock
- #147: OIDC + tenant-bot network resilience

---

## Files Modified This Deployment

### P0: RLS Completion
- `backend/tests/test_rls_isolation.py` — 7 integration tests (376 lines)
- `docs/RLS.md` — Production cutover guide (335 lines)
- `scripts/rls_enable.sh` — Safe RLS activation script (121 lines)

### P1: HttpOnly Cookie Security
- `backend/app/api/auth.py` — Session cookie setting (16 lines added/modified)
- `backend/app/core/security.py` — Cookie + bearer token extraction (51 lines added/modified)

---

## Deployment Procedure

### Phase 1: Deploy Security Updates (HttpOnly Cookie)
1. Deploy via Fly.io (multi-region canary)
2. Monitor Sentry for 10 minutes (watch for 401 errors)
3. Verify: Response headers include `Set-Cookie: session=...`

### Phase 2: Activate RLS (24-48 hours after Phase 1)
1. Run safe-enable script: `bash scripts/rls_enable.sh`
   - Verifies r73 migration is live
   - Sets RLS_ENABLED=true in Fly secrets
   - Triggers rolling deploy with canary pattern
2. Monitor for 30 minutes (Sentry, latency < 5% increase)

### Rollback Procedure (if needed)
**HttpOnly Cookie:** Automatic via bearer token fallback  
**RLS:** `fly secrets unset RLS_ENABLED && fly deploy`

---

## Post-Deployment Verification

### Immediate (Phase 1)
- [ ] No login/logout errors in Sentry
- [ ] Response headers include Set-Cookie

### 24 Hours (Phase 2 activation)
- [ ] RLS policies enforcing
- [ ] No unexpected 403 errors
- [ ] Query latency unchanged (< 5% increase)

### 1 Week
- [ ] Stability metrics within SLA
- [ ] Zero security incidents
- [ ] Audit findings #95 and #P1-A resolved

---

## Deployment Sign-Off

- **Branch:** main (9780f59+)
- **Status:** Ready for immediate deployment
- **Risk Level:** Low (incremental, reversible, monitored)

