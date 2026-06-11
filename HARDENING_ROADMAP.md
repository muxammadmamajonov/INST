# Production Hardening Roadmap
**2026-06-11** | Systematic P0 → P1 → P2 Stabilization Plan

---

## Phase 1: P0 Launch Blockers (CRITICAL)
**Target:** Fix both blockers by EOD 2026-06-12. Blocks production launch.

### P0.1: Subscription Double-Credit Bug (#733)
**Impact:** Financial loss, user confusion, audit trail corruption

#### Root Cause
- `app/services/webhooks/telegram.py:85-92` calls `subscription.add_credit()` per webhook
- Telegram retries webhook for 72 hours on timeout
- No idempotency check = each retry creates duplicate credit

#### Fix Strategy
1. **Add idempotency key tracking** (2h)
   - Add `webhook_id` column to `subscription_credit` table (migration)
   - Unique constraint on `(subscription_id, webhook_id)` 
   
2. **Deduplication middleware** (1h)
   - Check if webhook_id already processed before calling service
   - Return 200 immediately on replay
   
3. **Test coverage** (1h)
   - Unit test: same webhook_id, expect single credit
   - Integration test: Telegram retry simulation
   - Audit trail verification

**PR Target:** #758  
**Owner:** Backend  
**ETA:** 3 hours

---

### P0.2: RLS Disabled by Default (#732)
**Impact:** CRITICAL - total tenant isolation failure if app layer auth bypassed

#### Root Cause
- `app/models/base.py:15` hardcodes `rls_enabled: bool = False`
- No RLS policies enforce tenant isolation at database level
- Relies 100% on app-layer checks (one bug = data breach)

#### Fix Strategy
1. **Enable RLS on critical tables** (3h)
   - `customers` (filter by tenant_id)
   - `installments` (filter via customers.tenant_id)
   - `payments` (filter via installments.customer_id)
   - `audit_log` (filter by tenant_id)
   - `messages` (filter by tenant_id)

2. **Set RLS policies** (10h total)
   - For each table, add policies filtering by tenant

3. **Database role setup** (1h)
   - Create `app_user` role (limited perms)
   - Set session variable on login
   - Test role switches

4. **Integration tests** (3h)
   - Tenant isolation verified
   - Admin override works
   - Audit trail logs all attempts

5. **Deployment strategy** (1h)
   - Staging first, canary deploy, safety switch

**PR Target:** #759  
**Owner:** Backend + Database  
**ETA:** 18 hours

---

## Phase 2: P1 High-Severity Fixes (BLOCKING HARDENING)
**Target:** Fix all 23 P1 items by 2026-06-15

### P1 Priority Tiers

#### Tier 1A: Auth/Session Critical (5 issues)
- #740: JWT revocation
- #734: JWT 14-day TTL + no logout
- #743: Password reset TTL 7 days
- #746: CSRF protection
- #741: CORS too permissive

**PR #760:** Auth hardening  
**ETA:** 8 hours

#### Tier 1B: Webhook/Money Critical (6 issues)
- #733: Double-credit (SAME AS P0.1)
- #748: Click.py webhook signature verification
- #750: Telegram user_id collision
- #751: Subscription cancellation race
- #754: Webhook retry backoff uncapped
- #747: Installment rounding

**PR #761-#762:** Webhook + money hardening  
**ETA:** 12 hours

#### Tier 2: Data Integrity (4 issues)
- #752: Soft-delete cascades
- #742: Telegram bot token exposed
- #749: JSON injection in templates
- #745: XSS: unescaped user names

**PR #763:** Data integrity hardening  
**ETA:** 6 hours

#### Tier 3: Security Headers (2 issues)
- #753: Missing X-Content-Type-Options
- #744: E2E encryption disabled

**PR #764:** Security headers  
**ETA:** 4 hours

#### Tier 4: Privacy/Compliance (4 issues)
- #755: Archive.org indexed KYC
- #757: OWASP audit trail
- #756: Rate limits on signup
- #735, #736: Audit gaps

**PR #765-#766:** Privacy + compliance  
**ETA:** 8 hours

---

## Phase 3: P2 Medium-Severity Fixes
**Target:** 51 items by 2026-06-20 (staged releases)

Wave 1: Critical data/auth P2s  
Wave 2: Observability P2s  
Wave 3: Frontend/API P2s  
Wave 4: Infrastructure P2s  
Wave 5: Polish/docs P2s  

---

## Phase 4: P3 Low-Severity Fixes
**Target:** 32 items by 2026-06-25 (weekly batches)

Code quality, documentation, testing, DevX improvements

---

## Success Criteria

### P0 (by 2026-06-12)
- [ ] RLS enabled + integration tests passing
- [ ] Double-credit fixed + idempotency tests
- [ ] 0 critical audit findings

### P1 (by 2026-06-15)
- [ ] All 23 issues have PRs or acknowledged workarounds
- [ ] Security audit re-run: 0 high-severity
- [ ] OWASP checklist: all covered

### Launch Gate
```
P0: 2/2 fixed ✓
P1: 23/23 filed + 15/23 fixed
P2: 10/51 fixed (critical path)
Audit score: 79 → 85+ / 100
```

---

## Next Steps (Immediate)

1. Review roadmap with team (15 min)
2. Assign owners to P0.1 + P0.2
3. Start PR #758 (double-credit fix)
4. Parallel start PR #759 (RLS)
5. By EOD: Both in review

**Current Status:** 🟠 All 23 P1 issues filed (#740-#757). Ready to fix.
