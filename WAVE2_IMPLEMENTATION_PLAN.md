# Wave 2: Webhooks + Money Path Hardening
**2026-06-12-13** | 16 hours total | PR #761 & #762

## Overview
Building on Wave 1 (Auth/Session), Wave 2 focuses on payment webhook security and money path consistency.

**Issues:** #748, #750, #754 (webhooks), #747, #751, #752 (money)  
**PRs:** #761 (webhooks), #762 (money)  
**Status:** Ready to start implementation

---

## PR #761: Webhook Security Hardening

### #748: Click.py Webhook Signature Verification
**Status:** ✅ Already Implemented (verified in code)

The signature verification using `hmac.compare_digest()` is already in place in both `/prepare` and `/complete` endpoints. No changes needed.

### #750: Telegram User_ID Collision (Tenant Scoping)
**Status:** ⚠️ Needs Implementation

**Problem:** Redis cache keys use only `telegram_user_id`, not scoped by tenant. Could cause cache collision between tenants.

**Current:** 
```
key = f"telegram_user_id:{user_id}"
```

**Fix:**
1. Change key format to include tenant_id:
   ```
   key = f"telegram:{tenant_id}:{user_id}"
   ```
2. Audit all Redis keys for tenant scoping
3. Update subscription webhook handler
4. Update user lookup logic

### #754: Webhook Retry Backoff (Cap at 10 retries)
**Status:** ⚠️ Needs Implementation

**Problem:** Webhook retry logic doesn't cap max retries; could retry forever.

**Fix:** Cap at 10 retries (= ~72 hours), move to DLQ after max retries

---

## PR #762: Money Path Hardening

### #747: Installment Rounding Inconsistency
**Status:** ⚠️ Needs Implementation

**Problem:** Mixed rounding strategies cause money loss in division.

**Fix:** Create `money_utils.py` with `Decimal.ROUND_HALF_UP` everywhere

### #751: Subscription Cancellation Race Condition
**Status:** ⚠️ Needs Implementation

**Problem:** Cancellation races with webhook. No idempotency check.

**Fix:** Add `cancellation_id` idempotency key to subscription

### #752: Soft-Delete Cascades Orphan
**Status:** ⚠️ Needs Implementation

**Problem:** Deleting subscription leaves orphan payments/installments

**Fix:** Add cascade delete on FK relationships

---

## Implementation Status
- [ ] #748 — Already implemented ✓
- [ ] #750 — Redis tenant scoping (2h)
- [ ] #754 — Webhook retry cap + DLQ (4h)
- [ ] #747 — Rounding centralization (3h)
- [ ] #751 — Cancellation idempotency (3h)
- [ ] #752 — Cascade deletes (2h)

**Total:** ~14h (with 2h buffer = 16h available)
