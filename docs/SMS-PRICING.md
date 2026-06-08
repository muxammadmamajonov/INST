# SMS Provider Pricing Benchmark — Eskiz.uz vs Playmobile.uz (#250)

> **Status: comparison framework.** Live per-SMS rates change and are quote-based, so fill the
> table with **current quotes** from each provider before deciding. Eskiz is already integrated
> (`app/services/sms_eskiz.py`); switching providers is a service-swap behind the same interface.

## What we send
Reminder + fallback SMS (R25): short UZ-language transactional messages. **Cyrillic/Uzbek-Latin
matters** — non-GSM-7 characters force UCS-2 (70 chars/part vs 160), doubling cost on long texts.
`sms_eskiz.py` already estimates GSM-7/UCS-2 parts.

## Comparison factors (fill from current quotes)

| Factor | Eskiz.uz | Playmobile.uz |
|---|---|---|
| Per-SMS price (transactional, UZS) | _quote_ | _quote_ |
| Price per UCS-2 part (Cyrillic) | _quote_ | _quote_ |
| Monthly minimum / commitment | _quote_ | _quote_ |
| Branded sender-ID (alpha) cost + approval time | _quote_ | _quote_ |
| Delivery rate (claimed / observed) | _?_ | _?_ |
| API quality (auth, status callbacks, bulk) | token + REST (integrated) | _evaluate_ |
| Support / SLA | _?_ | _?_ |

## Decision rule
Pick on **(price per UCS-2 part) × (expected monthly volume) + sender-ID cost**, weighted by
delivery rate. Below ~a few thousand SMS/month the difference is marginal — keep Eskiz (already
integrated). Re-evaluate at scale. Per-tenant SMS budget cap already exists
(`tenant_settings.sms_budget_uzs_per_month`).
