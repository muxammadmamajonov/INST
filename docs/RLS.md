# Row-Level Security (RLS) — #95 Production Cutover Guide

## Overview

Row-Level Security (RLS) is a **database-layer tenant-isolation backstop** that protects against application bugs. Even if a handler forgets a `WHERE tenant_id = …` clause, the database enforces tenant boundaries via SQL policies.

### Two-Layer Defense

**Layer 1: Application** (existing)
- Every tenant query carries `WHERE tenant_id = :tenant_id` (e.g., in `/api/tenant/customers`).
- Covered by the #79 isolation test suite.
- Fast, auditable, but depends on developers not forgetting the WHERE.

**Layer 2: Database** (RLS — this document)
- A restricted `muddato_app` role enforces policies on every tenant-scoped table.
- Enforced by the database, not the application.
- Slow to enable manually, but immune to code bugs.

---

## Architecture

### The `muddato_app` Role

```sql
CREATE ROLE muddato_app NOLOGIN;           -- Cannot log in directly
GRANT muddato_app TO postgres;             -- Assumed via SET LOCAL ROLE
```

- **NOLOGIN**: It cannot be used as a login role (we never change `DATABASE_URL`).
- **No BYPASSRLS**: Policies are enforced when this role is active.
- **Grants**: SELECT, INSERT, UPDATE, DELETE on all tables + USAGE on sequences.

The app connection stays `postgres` (the pooler login). Per-request, after `resolve_tenant` determines the tenant, the app runs:

```python
SET LOCAL ROLE muddato_app
SELECT set_config('app.tenant_id', '<tenant-uuid>', true)
```

This scopes the transaction to that tenant.

### RLS Policies

Migration `r73_rls_tenant_isolation` creates a `tenant_isolation` policy on 23 tables:

```sql
CREATE POLICY tenant_isolation ON <table>
USING (
    NULLIF(current_setting('app.tenant_id', true), '') IS NULL
    OR tenant_id IS NULL
    OR tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
)
```

#### Policy Behavior (Fail-Open, Global-Aware)

| Condition | USING | WITH CHECK | Notes |
|-----------|-------|------------|-------|
| No `app.tenant_id` GUC set | ✓ all rows | ✓ all rows | Platform/scheduler path (no SET ROLE) |
| `tenant_id IS NULL` | ✓ visible | ✗ cannot write | Shared/global rows (e.g., catalog, platform audit) |
| `tenant_id = context` | ✓ visible | ✓ visible | Normal tenant request |
| `tenant_id ≠ context` | ✗ hidden | ✗ blocked | Cross-tenant data is invisible and unmodifiable |

**Fail-open**: Unset/empty GUC acts as "no tenant context", so platform paths (which never call `resolve_tenant` and don't SET ROLE) see all rows.

**Global-aware**: Rows with `tenant_id IS NULL` are shared and visible to all tenants (e.g., the global product catalog).

---

## App-Side Plumbing

### 1. Settings Gate (`app/config.py`)

```python
rls_enabled: bool = Field(default=False)  # (#95)
```

- **Local/test**: Default False; no SET ROLE, app runs as `postgres` (unchanged).
- **Production**: Enabled via `RLS_ENABLED=true` in Fly secrets (see below).

### 2. GUC Builder (`app/db.py`)

```python
def _rls_set_local_sql(tenant_id: str) -> list[tuple[str, dict]]:
    return [
        (f"SET LOCAL ROLE {_RLS_ROLE}", {}),
        ("SELECT set_config('app.tenant_id', :tid, true)", {"tid": str(tenant_id)}),
    ]
```

Emits the two SQL statements needed to scope a transaction (tenant id is bound, never interpolated—injection-safe).

### 3. Tenant Resolution Hook (`app/api/tenant.py`)

```python
async def resolve_tenant(
    session: AsyncSession, x_tenant_id: str | None
) -> str:
    # ... determine tenant (auth check, membership check, etc.)
    await _apply_rls_scope(session, tenant_id)  # Set the GUC
    # ... rest of request runs in that scope
```

Calls `_apply_rls_scope` once the tenant is known. This is called by every tenant-scoped endpoint.

### 4. After-Begin Re-Apply (`app/db.py`)

```python
@event.listens_for(Session, "after_begin")
def _rls_reapply_on_begin(session, transaction, connection):
    if not settings.rls_enabled:
        return
    tid = _request_tenant_id.get()
    if tid:
        connection.exec_driver_sql(f"SET LOCAL ROLE {_RLS_ROLE}")
        connection.exec_driver_sql(f"SELECT set_config('app.tenant_id', '{tid}', true)")
```

If a request commits mid-way (e.g., triggers a new transaction), the GUC is re-applied so late queries don't lose their tenant scope.

---

## Testing

### Unit Tests (`backend/tests/test_p2_rls.py`)

DB-free tests that verify:
- Migration content (RLS enabled on every table, fail-open predicate, asymmetric WITH CHECK).
- App-side plumbing (settings gate, GUC SQL builder, resolve_tenant wiring).
- No actual DB connection needed.

Run locally:
```bash
pytest backend/tests/test_p2_rls.py -v
```

### Integration Tests (`backend/tests/test_rls_isolation.py`)

Tests the **actual enforcement** against a live Postgres with RLS policies applied.

Two tenants (A, B) are created with data (customers, installments, payments, notifications). Then:

1. **Read isolation**: Query as `muddato_app` with tenant_a context → cannot see B's rows.
2. **Write isolation**: Attempt INSERT/UPDATE with mismatched tenant_id → blocked by WITH CHECK.
3. **Bypass verification**: Query as `postgres` (no SET ROLE) → sees all rows (BYPASSRLS).

Requires a test Postgres (set `TEST_DATABASE_URL`):

```bash
export TEST_DATABASE_URL="postgresql+asyncpg://user:pass@localhost:5432/test_db"
pytest -m integration backend/tests/test_rls_isolation.py -v
```

Skips cleanly if `TEST_DATABASE_URL` is unset (suitable for local development).

---

## Production Cutover

### Prerequisites

1. **Migration is live**: The r73 migration has run on production.
   ```bash
   fly ssh console -s  # SSH to a Fly machine
   psql $DATABASE_URL -c "SELECT COUNT(*) FROM pg_roles WHERE rolname = 'muddato_app'"
   # Output: 1
   ```

2. **Integration tests pass locally**:
   ```bash
   pytest -m integration backend/tests/test_rls_isolation.py -v
   ```

3. **All old app code is drained**:
   - Old machines (before this commit) must have been terminated.
   - Running `fly scale count app=0` then `fly scale count app=2` after deploy ensures this.

### Safe-Enable Script

The `scripts/rls_enable.sh` script guides the cutover:

```bash
cd backend
../scripts/rls_enable.sh
```

**Steps**:
1. Confirms prerequisites with an interactive checklist.
2. Sets `RLS_ENABLED=true` in Fly secrets.
3. Triggers a rolling deploy (1 machine canary, scale up, old machines drain).
4. Verifies machines stabilized.

**Output**:
```
[RLS Enable] ✓ RLS_ENABLED=true is now live in production.
[RLS Enable] ROLLBACK COMMAND (if needed):
[RLS Enable]   fly secrets unset RLS_ENABLED -a muddato-api && fly deploy -a muddato-api --strategy rolling
```

### Observability During Cutover

**Metrics** (`/metrics`):
- `_pg_errors_total` — spike if policies start rejecting valid queries.
- `_db_query_duration_seconds` — may increase slightly (GUC + policy evaluation).

**Structured Logs** (Fly Dashboard):
- Search for "policy" — RLS violations appear here.
- Look for "app.tenant_id" — confirms the GUC is set.

**Canary Pattern** (rolling deploy):
- First machine with RLS on; if it stabilizes, scale up.
- If it crashes, old machines keep traffic alive → safe to rollback.

### Rollback

If RLS enforcement breaks the app:

```bash
fly secrets unset RLS_ENABLED -a muddato-api
fly deploy -a muddato-api --strategy rolling
```

App machines reboot, read `RLS_ENABLED` unset (defaults to False), and resume running as `postgres` (RLS is bypassed).

---

## Implementation Details

### Why `NULLIF(…, '')`?

```sql
NULLIF(current_setting('app.tenant_id', true), '') IS NULL
```

- `current_setting('app.tenant_id', true)` returns an empty string if unset.
- `NULLIF(…, '')` converts that to NULL.
- Now `IS NULL` works correctly for fail-open logic.

### Why `SET LOCAL`?

```sql
SET LOCAL ROLE muddato_app
```

- `LOCAL` scopes the SET to the current transaction (defaults to commit).
- After commit, the role reverts to `postgres` automatically.
- No cleanup needed; a new transaction starts fresh.

### Why Not `FORCE ROW LEVEL SECURITY`?

```sql
ALTER TABLE <table> FORCE ROW LEVEL SECURITY;  -- We don't do this
```

- Would disable BYPASSRLS for table owners (including `postgres`).
- Would break migrations and platform-admin paths.
- We use `ENABLE` (not `FORCE`) so `postgres` bypasses RLS (migrations unaffected).

### Why Not Update in Place?

Policies are asymmetric by design:

```sql
USING (...)         -- Filter SELECTs (what can be read)
WITH CHECK (...)    -- Filter UPDATEs (what can be written)
```

The `WITH CHECK` is stricter: you can't INSERT/UPDATE a row with mismatched tenant_id. But migrations (which run as `postgres` with BYPASSRLS) can still modify the schema.

---

## FAQ

**Q: Will RLS slow down queries?**

A: Slightly. The policy evaluation happens once per table per query. On the order of microseconds. Not measurable in practice for OLTP queries; billed time might increase ~1-2% in rare cases.

**Q: Can I test RLS locally without a Postgres?**

A: Unit tests (test_p2_rls.py) are DB-free. Integration tests (test_rls_isolation.py) require a real DB and will skip if TEST_DATABASE_URL is unset.

**Q: What if I forget RLS_ENABLED in production?**

A: The config validator logs at CRITICAL level but doesn't block boot. Check logs, then either set RLS_ENABLED=true or live with the second layer disabled (Layer 1, the app WHERE clauses, still protect tenants).

**Q: Can I disable RLS on a single table?**

A: Yes, but don't. Every tenant table has the policy. Disabling it on one table re-introduces a leak vector.

**Q: What about the global catalog (products, categories)?**

A: Those rows have `tenant_id IS NULL`. The policy's USING clause has `OR tenant_id IS NULL`, so they're visible to all tenants. No special handling needed.

**Q: Does RLS apply to the scheduler or webhooks?**

A: No. Scheduler (app/worker.py) and webhooks (app/api/webhooks.py) don't call `resolve_tenant`, so they never SET ROLE. They run as `postgres` (BYPASSRLS) and see all data. This is safe because they're trusted, internal paths.

---

## Files

- **Migration**: `backend/alembic/versions/r73_rls_tenant_isolation.py`
- **Config**: `backend/app/config.py` (RLS_ENABLED setting)
- **DB plumbing**: `backend/app/db.py` (_apply_rls_scope, after_begin handler)
- **Tenant resolution**: `backend/app/api/tenant.py` (resolve_tenant hook)
- **Unit tests**: `backend/tests/test_p2_rls.py`
- **Integration tests**: `backend/tests/test_rls_isolation.py`
- **Enable script**: `scripts/rls_enable.sh`
- **Fly config**: `backend/fly.toml` (RLS_ENABLED = "true" in [env])

---

## Checklist for Reviewers

- [ ] Migration (r73) creates muddato_app role and policies on all 23 tables.
- [ ] USING and WITH CHECK predicates are asymmetric and fail-open.
- [ ] App plumbing (settings, GUC builder, resolve_tenant hook, after_begin) is in place.
- [ ] Unit tests (test_p2_rls.py) verify migration content and app-side code.
- [ ] Integration tests (test_rls_isolation.py) prove actual enforcement works.
- [ ] Safe-enable script (rls_enable.sh) guides production cutover with rollback.
- [ ] fly.toml already has RLS_ENABLED = "true".
- [ ] Docs clearly explain the two-layer defense, architecture, and cutover process.

---

## References

- PostgreSQL RLS: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- Issue #95: Row-level-security defense-in-depth.
- Issue #79: Tenant data isolation over real HTTP (Layer 1).
