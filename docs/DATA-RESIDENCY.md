# UZ Data Residency — Assessment (#249)

> **Status: DECISION (engineering, 2026-06-09) — pending legal ratification + maintainer budget sign-off.**
> See "Decision" below. No code change yet; a strategic/infra commitment. **[LEGAL_REVIEW]** for the precise legal obligation.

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

## Decision (2026-06-09) — engineering, pending legal ratification

> Supersedes the earlier "defer until an enterprise/gov tenant" stance. **[LEGAL_REVIEW]** must
> ratify the legal trigger; the *engineering* decision and plan below stand regardless.

**Posture: treat in-country residency as a near-term requirement, not an enterprise-only one.**

Rationale (the expert call): 547-son protects the personal data of **UZ citizens**, and Muddato
already stores the strongest-category PII of ordinary credit customers — **passport + JSHSHIR +
employment records** — who are UZ citizens *today*, not just in some future gov deal. Gating
residency on "the first enterprise/gov tenant" under-weights that the regulated data subjects are
already in the database. The defensible posture for a regulated consumer-credit product is to plan
for in-country storage **before** a public GA / first paying production tenant at scale — and to run
a documented interim mitigation until then.

**Decision:**
1. **Target architecture: Option C** (managed UZ Postgres) for the primary DB, with **Option B**
   (self-host in a UZ data centre) as the fallback if no UZ provider offers Postgres 16 + PITR.
   KYC media + receipt blobs move to **in-country object storage** alongside the DB.
2. **Trigger (whichever comes first):** (a) onboarding the first paying *production* tenant at
   scale / public GA; (b) any government or enterprise tenant; (c) **2026-09-30** as a backstop date.
   Migration must be *ready* by the trigger, so provider selection + a rehearsed migration start now.
3. **Interim mitigation (in force until migration):** explicit, recorded **cross-border-processing
   consent** as the interim lawful basis (the consent capture from #168 must include a cross-border
   clause — [LEGAL_REVIEW]); PII already encrypted at rest (Fernet, #72/#83) and minimised; this gap
   is logged on the risk register and disclosed in the DPA (`docs/DPA.md`).

## Action items (start now, independent of the trigger)
- [ ] **[LEGAL_REVIEW]** confirm whether 547-son applies to the current SMB segment now, and ratify the trigger.
- [ ] Evaluate UZ providers (UzCloud / Uztelecom / local DCs) for Postgres 16 + PITR + SLA; pick C-or-B.
- [ ] Add the cross-border clause to the #168 consent flow + the DPA.
- [ ] Rehearse the region move (`pg_dump` → restore → repoint) into the chosen target as a dry run (ties to the DR drill, #254).
- [ ] Cost + latency-to-Tashkent comparison for the chosen target; decide whether app compute also moves in-country.

## Pre-work already in place
Off-site logical backups (#178), region-agnostic config (`DATABASE_URL*`), single linear Alembic head, PII encrypted at rest — so a region move is `pg_dump` → restore → repoint, per `docs/RUNBOOK.md §3.2`. The app is region-portable; this is an ops/infra + legal task, not an app rewrite.

## Sign-off
- [ ] Engineering decision (above) — proposed 2026-06-09.
- [ ] Legal ratification of the obligation + trigger — **pending**.
- [ ] Maintainer approval of the target (C vs B) + budget — **pending**.
