# Data Processing & Sub-processor Disclosure (DRAFT) — #169

> **Status: DRAFT for legal review.** This documents the *factual* data flows + sub-processors
> (engineering-accurate) and provides a DPA skeleton. The binding legal wording, governing law,
> and any cross-border-transfer mechanism must be finalized by a UZ-qualified lawyer
> **[LEGAL_REVIEW]** before it's offered to tenants/customers.

## 1. Roles
- **Controller:** the tenant (the shop) — decides why/how their customers' data is processed.
- **Processor:** Muddato (the platform) — processes on the tenant's behalf.
- **Sub-processors:** the third parties below, engaged by Muddato to deliver the service.

## 2. Sub-processor register (factual)

| Sub-processor | Purpose | Data categories | Region | Notes |
|---|---|---|---|---|
| **Supabase** (Postgres) | Primary database | All tenant/customer PII, KYC, financial records | Tokyo (ap-northeast-1) | Cross-border (UZ → JP). PITR backups. See #249 residency. |
| **Upstash** (Redis) | Cache / rate-limit / OIDC-state / SMS-token | Ephemeral, reconstructable (no durable PII) | Global edge | No backup needed (RUNBOOK §2.3) |
| **Fly.io** | Backend compute | Transient (in-memory request data) | nrt (Tokyo) | No durable storage of PII |
| **Cloudflare** (Pages + CDN) | Frontend hosting + /api proxy | Request metadata; no app PII at rest | Global edge | |
| **Telegram** (Bot API) | Auth (initData) + notifications | Telegram id, name, message content | Global | The product's auth source |
| **Eskiz.uz** (SMS) | SMS reminders/fallback | Phone number + message text | UZ | Only when SMS configured; consent gate (#168) |
| **(archive.org / external fetch)** | [VERIFY] outbound asset fetch, if used | URL only | US | SSRF-guarded (R-audit). Confirm whether still in use. |

> **Action:** confirm each sub-processor's current DPA/terms are on file, and whether a
> cross-border transfer safeguard is required under O'zbekiston "Shaxsga doir ma'lumotlar"
> qonuni (No. 547-son) for the Supabase (JP) leg. **[LEGAL_REVIEW]**

## 3. Data categories processed
- **Identity/KYC:** name, phone, passport series/number, JSHSHIR, address, gov-ID + mehnat-daftarchasi photos, guarantor data.
- **Financial:** installments, payments, ledger, invoices.
- **Derived:** cross-tenant risk signals (salted SHA-256 of JSHSHIR — no plaintext crosses tenants).

## 4. Security measures (implemented — reference for the DPA)
PII encrypted at rest (Fernet + HMAC blind-index), per-tenant isolation, KYC media deletion on erase/tenant-delete (#172), audit logging, TLS in transit, gapless financial records, supply-chain scanning (#150) + digest-pinned images (#153). See `docs/RETENTION.md`.

## 5. Data-subject rights (implemented)
Export (`privacy.export_customer`) + erasure (`privacy.erase_customer`) — #167; customer self-service surface in progress (#248).

## 6. DPA clauses to finalize **[LEGAL_REVIEW]**
Subject-matter & duration · nature/purpose · controller instructions · confidentiality · sub-processor authorization & notice · international-transfer mechanism · breach notification window · audit rights · return/deletion on termination · liability · governing law (O'zbekiston).
