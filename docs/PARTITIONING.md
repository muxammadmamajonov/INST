# Table Partitioning — Design & Migration-Safety Analysis (#253)

> **Status: DESIGN (engineering). Implementation deferred — money-table partitioning
> must be a rehearsed, human-supervised migration, NOT an autonomous one.** This
> document is the concrete artifact for issue #253; it is `Refs`, not `Closes`.

## 1. Why (and why not yet)

The hot tables grow unbounded and are append-heavy: `payments`, `installments`,
`customers`, and especially `audit_log`. At tens of millions of rows, full-table
autovacuum, index bloat, and whole-table scans degrade the money path. Native
**declarative partitioning** lets Postgres prune to one partition and drop old
data cheaply.

**But it is not free, and not urgent yet.** At the current (early/SMB) scale the
tables are small; the audit hasn't shown a partitioning-shaped bottleneck, and
the load test (#252) hasn't run. **Recommendation: do not partition the money
tables until (a) #252 quantifies the need and (b) a maintenance window + restore
drill (#254) are in place.** The one table worth doing early is `audit_log`
(append-only, time-series, retention-friendly) — see §5.

## 2. The hard constraint that shapes everything

All these tables today use a **single-column UUID primary key** (`uuid_pk` =
`id`). Postgres native partitioning requires **the partition key to be part of
every UNIQUE/PRIMARY KEY constraint** on the table. So partitioning forces:

- `PRIMARY KEY (id)` → `PRIMARY KEY (id, <partition_key>)`.
- Every `UNIQUE` constraint must include `<partition_key>`.
- A foreign key **referencing** a partitioned table must reference its full
  (now composite) key — which breaks existing single-column FKs that point at it.

This is why partitioning is a schema redesign, not an `alembic autogenerate`.

### Inbound-FK audit (what references each candidate)
| Table | Referenced by (incoming FK) | Partitioning impact |
|---|---|---|
| `audit_log` | **nothing** (append-only sink) | ✅ safest — no inbound FK to rewrite |
| `customers` | `installments.customer_id`, `broadcast_recipients.customer_id`, guarantor links | ⚠️ inbound FKs → composite-key fan-out |
| `installments` | `payments.installment_id`, `installment_items` | ⚠️ inbound FKs |
| `payments` | `broadcast`/receipt links (minimal) | ⚠️ |

`customers` already has `UNIQUE (tenant_id, phone)` — so a **tenant-key**
partition (`tenant_id`) keeps that constraint valid without change, which is a
point in favour of LIST/HASH-by-tenant for the tenant-scoped tables.

## 3. Per-table strategy

### `audit_log` — RANGE by month on `created_at` (recommended first)
- Append-only, never updated, no inbound FKs, naturally time-ordered.
- Monthly range partitions; **retention = `DROP PARTITION`** (instant, no bloat) — pairs with `docs/RETENTION.md`.
- PK: `(id, created_at)`. `tenant_id`/`actor_user_id` FKs are **outbound** (to `tenants`/`users`) and unaffected.
- Auto-maintenance: pre-create next month's partition (pg_partman, or a worker cron).

### `customers` — LIST or HASH by `tenant_id`
- Multi-tenant locality: most queries are `WHERE tenant_id = …`, so the planner prunes to one partition; per-tenant plans improve.
- `UNIQUE (tenant_id, phone)` already includes the key ✅. PK → `(id, tenant_id)`.
- **HASH (e.g. 16 buckets)** avoids per-tenant skew (one giant tenant) and needs no per-tenant DDL; **LIST** gives a dedicated partition to whales but needs maintenance. → **Prefer HASH.**

### `installments` / `payments` — HASH by `tenant_id` (last, highest risk)
- Same tenant-locality argument; these carry the money, so they go **last**, only after a rehearsed migration.
- Inbound FKs (`payments.installment_id → installments`) must become composite `(installment_id, tenant_id)` or be replaced with an application-level invariant + index. This is the riskiest part and the main reason to defer.
- Alternative considered: **RANGE by `created_at`** (time pruning, cheap archival) — rejected as the primary key because the dominant access pattern is tenant-scoped, not time-windowed, and RLS is tenant-based.

## 4. Zero-downtime migration procedure (per table)

Native partitioning can't be done in place; the table must be recreated. The
safe, rehearsable sequence (the “new-table + backfill + swap” pattern):

1. **Create** `t_partitioned` (same columns, composite PK, partitions for current+next period; HASH buckets created up front).
2. **Re-apply** all indexes, the **RLS policy** (`ENABLE ROW LEVEL SECURITY` + the tenant policy from `r73`), CHECKs, and defaults on the parent (inherited by partitions).
3. **Backfill** in batches (keyset by `id`/`created_at`, throttled) while the app keeps writing to the old table; OR attach the old table as a partition where the key allows (`audit_log` time-range makes this clean).
4. **Cutover** in a short transaction during a low-traffic window: `LOCK`, copy the tail delta, `ALTER TABLE t RENAME TO t_old; ALTER TABLE t_partitioned RENAME TO t;` then re-point sequences/FKs.
5. **Verify** row counts + a money-path spot check (a known installment + its payments + ledger reconcile) before dropping `t_old`.

Backward-compat rule (#179, `docs/RUNBOOK.md §4`): each migration must leave the
schema readable by the *previous* app release, so the rename-swap is the final,
fast step — not a long-running in-place `ALTER`.

## 5. Phased rollout (recommended)

1. **Phase 0 — now:** this design doc; add partition auto-maintenance scaffolding (no table change). ✅ this PR.
2. **Phase 1 — audit_log (low risk):** RANGE-by-month, rehearsed on a staging clone, paired with the retention `DROP PARTITION`. Standalone PR with a real-PG migration test. *Gated on a maintenance window — not autonomous.*
3. **Phase 2 — customers (medium):** HASH-by-tenant, after #252 shows read pressure.
4. **Phase 3 — installments, then payments (high):** HASH-by-tenant, one at a time, each with a rehearsed cutover + restore drill (#254) ready, and the inbound-FK rework. **Never** ship these from an autonomous loop.

## 6. Migration-safety analysis

- **Not autogenerate-able:** the composite-PK + recreate-and-swap can't be produced by `alembic --autogenerate`; it's hand-written with `op.execute(...)` DDL.
- **RLS must be re-asserted** on the new parent or tenant isolation silently breaks — covered by `test_rls_enforcement.py` which must pass against the partitioned table before cutover.
- **Rollback:** keep `t_old` until verification passes; rollback = rename back. The migration `downgrade()` must be tested (it's a rename swap, reversible).
- **FK rewrite is the crux** for money tables — spike it in isolation first.

## 7. Decision
- ✅ Ship this design + (separately) `audit_log` partitioning first, rehearsed.
- ⛔ Defer `customers`/`installments`/`payments` partitioning until #252 quantifies the need and a maintenance window + tested restore (#254) exist. Do not auto-migrate money tables.

_Owner sign-off + a scheduled maintenance window required before Phase 1 executes._
