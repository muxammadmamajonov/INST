# UZ Data Residency — Assessment (#249)

> **Status: assessment + recommendation.** No code change; a strategic/infra decision for
> enterprise readiness. **[LEGAL_REVIEW]** for the precise legal obligation.

## Obligation
O'zbekiston "Shaxsga doir ma'lumotlar to'g'risida" qonuni (**No. 547-son**) requires personal
data of UZ citizens to be processed using databases **physically located in Uzbekistan**.
Today Muddato's primary DB (Supabase Postgres) is in **Tokyo (ap-northeast-1)** — a cross-border
arrangement that does **not** satisfy strict in-country residency.

## Current exposure
- Acceptable for: early-stage SMB tenants (the current segment), pre-enterprise.
- Risk for: government/enterprise tenants, or active enforcement — they may require in-UZ residency.

## Options
| Option | Effort | Notes |
|---|---|---|
| **A. Stay on Supabase Tokyo** | none | Fastest; non-compliant for strict-residency tenants. Current state. |
| **B. Self-host Postgres in a UZ data center** | High | Full residency; lose Supabase managed PITR/Studio; need own backup/HA (the RUNBOOK already documents pg_dump off-site, #178). |
| **C. UZ cloud provider** (UzCloud / Uztelecom / etc.) | High | Residency + managed-ish; evaluate Postgres support, SLA, PITR. |
| **D. Hybrid** | Med-High | UZ-resident DB for citizen PII, keep edge/cache global. Most complex. |

## Recommendation
**Defer to when the first residency-requiring (enterprise/gov) tenant is in the pipeline** — likely
Q4 2026+ per the roadmap. Track here. When triggered, prefer **Option C** (managed UZ Postgres) if
a provider offers Postgres 16 + PITR; else **Option B**. The app is already region-portable (DB URL
+ Alembic), so the migration is an ops/infra task, not an app rewrite.

## Pre-work already in place
Off-site logical backups (#178), region-agnostic config (`DATABASE_URL*`), single linear Alembic head — so a region move is `pg_dump` → restore → repoint, per `docs/RUNBOOK.md §3.2`.
