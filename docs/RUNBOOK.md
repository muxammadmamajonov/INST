# Muddato — Operations Runbook

Operational procedures for the Muddato installment/BNPL platform: disaster
recovery, backups, deploys/rollbacks, and incident response. **This is a
financial system — the database is the source of truth for money owed and
collected. Treat backups and restore drills as P0.**

- **Backend:** FastAPI on Fly.io (`muddato-api`, region `nrt`). Config: `backend/fly.toml`.
- **Database:** Supabase Postgres (async runtime via the transaction pooler `:6543`; Alembic/admin via the session pooler `:5432`).
- **Cache/queue:** Upstash Redis.
- **Frontend:** Cloudflare Pages.

---

## 1. Disaster Recovery objectives (RPO / RTO)

| Tier | Mechanism | RPO (max data loss) | RTO (time to restore) |
|------|-----------|---------------------|------------------------|
| **Primary** | Supabase **Point-in-Time Recovery (PITR)** | **≤ 5 min** | **≤ 1 hour** (restore to a recovery project + repoint `DATABASE_URL*`) |
| **Off-site** | Daily logical `pg_dump` to external S3 (`scripts/backup_db.sh`) | **≤ 24 h** | ≤ 2 h (`pg_restore` into a fresh Postgres) |

**Action required to meet these:** PITR must be enabled on the Supabase plan
(verify in Supabase → Database → Backups). The off-site dump is a defense against
losing the Supabase account/project itself, which PITR cannot cover.

> RPO/RTO are only real once a restore has been **rehearsed** — see §5.

---

## 2. Backups

### 2.1 Supabase PITR (primary)
Managed by Supabase. Verify the retention window (plan-dependent, typically
7 days) in the dashboard. PITR continuously ships WAL, giving ~minutes RPO.

### 2.2 Off-site logical dump (secondary)
`backend/scripts/backup_db.sh` runs `pg_dump` (custom/compressed) and uploads to
S3-compatible storage **outside Supabase**. Run it daily.

```bash
DATABASE_URL_SYNC='postgresql+psycopg://postgres.<ref>:<pw>@<host>.pooler.supabase.com:5432/postgres' \
BACKUP_S3_BUCKET='s3://muddato-backups/db' \
AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... \
bash backend/scripts/backup_db.sh
```

Scheduled job (#178): **`.github/workflows/backup.yml`** runs this daily (02:17 UTC)
and on `workflow_dispatch`. **To activate:** set the repo secrets `DATABASE_URL_SYNC`,
`BACKUP_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (+ optional
`BACKUP_S3_ENDPOINT`) and enable Actions. (Alternatively a Fly cron machine or any
host with `pg_dump` + `awscli`.)
**Retention:** keep ≥ 14 daily + ≥ 8 weekly copies (configure as S3 lifecycle
rules on the bucket).

### 2.3 Redis
Upstash holds only rate-limit counters + the OIDC state cache + the Eskiz SMS
token — all reconstructable. **No backup required**; on loss, rate limits reset
and in-flight logins must restart.

---

## 3. Restore procedures

### 3.1 Restore from Supabase PITR (most common)
1. Supabase dashboard → Database → Backups → **Restore** → pick the timestamp
   (just before the incident).
2. Supabase provisions a recovery database. Note the new connection strings.
3. Update the Fly secrets and redeploy:
   ```bash
   fly secrets set \
     DATABASE_URL='postgresql+asyncpg://…:6543/postgres' \
     DATABASE_URL_SYNC='postgresql+psycopg://…:5432/postgres' \
     -a muddato-api
   ```
4. Confirm health: `curl https://muddato-api.fly.dev/health` and check that
   `alembic current` matches the expected head (see §4).
5. **Reconcile payments**: spot-check the latest `payments` + `tenant_balance_txns`
   rows against provider (Payme/Click) statements for the incident window.

### 3.2 Restore from an off-site dump (Supabase unavailable)
1. Provision a new Postgres (new Supabase project, or any Postgres ≥ 15).
2. Pull the latest dump and restore:
   ```bash
   aws s3 cp s3://muddato-backups/db/muddato-<ts>.dump ./restore.dump
   pg_restore --no-owner --no-privileges --dbname="$NEW_DATABASE_URL" ./restore.dump
   ```
3. Point `DATABASE_URL*` at the new instance (step 3.1.3) and redeploy.
4. Run `alembic upgrade head` if the dump predates the latest migration.

---

## 4. Deploys, migrations & rollback

- **Deploy:** `fly deploy -a muddato-api` (runs `alembic upgrade head` as the
  release command before swapping traffic — `backend/fly.toml [deploy]`).
- **Migration safety:** large-table index builds use `CREATE INDEX CONCURRENTLY`
  (see migration policy in the CI). A migration that fails the release command
  **aborts the deploy** without swapping traffic — the old machines keep serving.
- **⚠️ Schema/code coupling (#179):** the release command runs `alembic upgrade
  head` **before** new code swaps in, so a *successful* migration followed by a
  failed/aborted machine update — or any later **code rollback** — leaves the
  **new schema running under the old code**. (During the deploy window the
  still-serving old machines also briefly run against the already-migrated schema.)
  Both are only safe if migrations are **backward-compatible** — old code must keep
  working on the new schema — so that is a hard rule:
  - Additive only per release: new **nullable** columns / new tables / new indexes.
  - Destructive changes (drop/rename a column, narrow a type, add `NOT NULL`
    without a default) MUST be split across releases — *expand* (add the new),
    ship code that writes both, *backfill*, then *contract* (drop the old) in a
    **later** release. Never expand+contract in one migration.
- **Rollback (app):** `fly releases -a muddato-api` to list, then
  `fly deploy --image <previous-image-ref> -a muddato-api` (or `fly releases revert`).
  ⚠️ This rolls back **code only** — the DB stays on the migrated schema. Safe when
  the migration was backward-compatible (rule above); if it was **not**, also run
  the DB rollback below so the schema matches the restored code.
- **Rollback (DB):** if a migration shipped a bad schema, run
  `cd backend && alembic downgrade -1` against `DATABASE_URL_SYNC`. Every
  migration in this repo implements `downgrade()`; verify the target with
  `alembic history`.
- **Current schema head:** `cd backend && alembic current` /
  `alembic heads` (expected single linear head).

---

## 5. DR drill checklist (run quarterly)

- [ ] Trigger an off-site dump (`scripts/backup_db.sh`) and confirm the object lands in S3.
- [ ] Restore the dump into a scratch Postgres (`pg_restore`).
- [ ] Run `alembic upgrade head` against the scratch DB → no errors.
- [ ] Spot-check row counts for `tenants`, `customers`, `installments`, `payments`,
      `tenant_balance_txns` against production.
- [ ] Reconcile a sample of `payments` against Payme/Click statements.
- [ ] Record the measured RTO and update §1 if it drifts.

---

## 6. Connection budget (capacity)

Each Fly machine opens up to `DB_POOL_SIZE + DB_MAX_OVERFLOW` (= 10 by default)
Postgres connections. **Keep `machine_count × 10` under the Supabase pooler
connection ceiling** (~200 on the transaction pooler; check your plan). At the
defaults that's ~20 machines of headroom. Tune via the `DB_POOL_SIZE` /
`DB_MAX_OVERFLOW` env vars and scale machines with `fly scale count N`.

`statement_timeout`/`lock_timeout` are enforced (asyncpg `command_timeout`
always; server-side on direct connections). On the transaction pooler, also set a
role-level default for defense in depth:
```sql
ALTER ROLE postgres SET statement_timeout = '30s';
ALTER ROLE postgres SET lock_timeout = '10s';
```

---

## 7. Incident response (quick reference)

1. **Triage:** check `GET /health`, Fly machine status (`fly status -a muddato-api`),
   `/metrics`, and Sentry for the error spike.
2. **Payments down:** verify Payme/Click webhook reachability + the
   `subscription`/installment webhook logs (look for `bad_auth` / `bad_sign`).
3. **DB overloaded:** check connection count vs. the budget (§6); scale machines
   down if connections are exhausted, or up if CPU-bound.
4. **Bad deploy:** roll back per §4.
5. **Data corruption / loss:** restore per §3; freeze writes first if feasible.
6. Capture a timeline; file a follow-up issue under the `audit` label.

## 8. Row-Level Security (tenant isolation backstop) — #95 / #124

RLS is the **database-enforced** second layer of tenant isolation behind the
app-level `WHERE tenant_id = …` filters. Migration `r73` creates a restricted
`NOLOGIN` role `muddato_app` and a `tenant_isolation` policy on every tenant
table. At runtime the app connects as the table owner (`postgres`) and, for each
tenant request, runs `SET LOCAL ROLE muddato_app` + `set_config('app.tenant_id',
…)` (see `app/db.py:_apply_rls_scope`). Tables use `ENABLE` (not `FORCE`) RLS, so
the owner-connected platform/scheduler/migration paths still see all tenants;
only the role-switched tenant transactions are filtered.

**Gate:** the whole mechanism is inert unless `RLS_ENABLED=true`. It is set in
`fly.toml [env]` (shared by the `app` and `worker` processes). The production
config validator logs **CRITICAL** at boot if `RLS_ENABLED` is false in
production, so a missing var is visible in logs.

### 8.1 Verify the role + policies are live (before/after cutover)

```sql
-- the restricted role exists and cannot log in
SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname = 'muddato_app';   -- → muddato_app | f
-- RLS is enabled on the tenant tables (sample)
SELECT relname, relrowsecurity FROM pg_class
 WHERE relname IN ('customers','installments','payments') AND relrowsecurity;  -- all true
-- the isolation policy is present
SELECT tablename, policyname FROM pg_policies WHERE policyname = 'tenant_isolation' LIMIT 5;
```

### 8.2 Prove isolation on the live DB (the cutover check)

Run as the app would, against a DB that has ≥2 tenants' rows:

```sql
BEGIN;
SET LOCAL ROLE muddato_app;
SELECT set_config('app.tenant_id', '<TENANT_A_UUID>', true);
SELECT count(*) FROM customers;                                   -- only A's customers
SELECT count(*) FROM customers WHERE tenant_id <> '<TENANT_A_UUID>';  -- MUST be 0
ROLLBACK;
```

A non-zero second count means RLS is **not** filtering — do not rely on it; keep
investigating before trusting it as a backstop. The permanent regression guard
for this is `backend/tests/test_rls_enforcement.py`
(`test_apply_rls_scope_filters_via_the_real_app_path` exercises the exact
`_apply_rls_scope` path with `RLS_ENABLED=true`).

### 8.3 Enable / disable

- **Enable:** already on via `fly.toml`. To toggle without a redeploy:
  `fly secrets set RLS_ENABLED=true -a muddato-api` (and the worker app).
- **Break-glass disable** (only if a missing policy is actively breaking a
  legitimate query): `fly secrets set RLS_ENABLED=false`, then fix the policy and
  re-enable. The app-level `WHERE tenant_id` filters remain the primary defense
  while it's off.
