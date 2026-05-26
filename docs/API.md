# API Reference

Base path: `/api/v1`. Auth: `Authorization: Bearer <access_token>`.
Interactive docs at `/docs` (Swagger) when the API is running.

## Auth (`/auth`)

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/telegram` | `{init_data, bot_scope, tenant_id?}` | `bot_scope`=`constructor` validates against the constructor bot token; `tenant` validates against the tenant's bot token. Returns principal + memberships. |
| POST | `/auth/login` | `{email, password}` | Super-admin email/password → JWT. |
| POST | `/auth/refresh` | `{refresh_token}` | New access token. |
| POST | `/auth/switch-tenant` | `{tenant_id}` | Owner mints a token scoped to one of their tenants. |
| POST | `/auth/dev` | `{scope, tenant_id?, role?}` | **dev only** (disabled in production) — sign in without Telegram. |

Principal types: `platform`, `tenant_admin`, `client`. JWT claims: `ptype, role, tg, uid, tid`.

Tenant-scoped endpoints resolve the tenant from the principal. Platform users may
target any tenant by sending `X-Tenant-Id: <uuid>` (impersonation).

## Platform (super-admin) — requires `platform` principal

| Method | Path | Purpose |
|---|---|---|
| GET | `/platform/dashboard` | KPIs (tenants by status, MRR, pending payments, ad reach...) |
| GET/POST | `/platform/plans` | list / create plans |
| GET/PATCH/DELETE | `/platform/plans/{id}` | read / update / deactivate |
| GET | `/platform/tenants?q=&status=&page=&size=` | search + paginate |
| GET | `/platform/tenants/{id}` | detail |
| POST | `/platform/tenants/{id}/status` | activate/suspend/block/unlimited |
| POST | `/platform/tenants/{id}/plan` | change plan (syncs ad flag) |
| POST | `/platform/tenants/{id}/credit` · `/debit` | manual balance adjust |
| GET | `/platform/tenants/{id}/transactions` | billing ledger |
| POST | `/platform/tenants/{id}/message` | DM the owner via constructor bot |
| GET | `/platform/payments?status=` | platform payments |
| POST | `/platform/payments/{id}/approve` | `{amount}` → top-up balance |
| POST | `/platform/payments/{id}/reject` | `{reason}` |
| GET/POST | `/platform/catalog/categories` · `/brands` · `/models` · `/schemas` | global catalog CRUD |
| GET | `/platform/catalog/requests` | tenant catalog requests |
| POST | `/platform/catalog/requests/{id}/approve` · `/reject` | review |
| GET/POST | `/platform/ads/campaigns` | list / create campaign |
| GET | `/platform/ads/campaigns/{id}/preview` | audience count |
| POST | `/platform/ads/campaigns/{id}/start` | enqueue deliveries |
| GET/PUT | `/platform/settings` | editable platform settings (key/value) |
| GET/POST/DELETE | `/platform/settings/cards` | platform payment cards (encrypted) |

## Tenant (business owner) — `tenant_admin` principal (or platform + `X-Tenant-Id`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/tenant/dashboard` | expected/received/overdue, profit, outstanding |
| GET/POST | `/tenant/clients` | list/search / create |
| GET/PATCH | `/tenant/clients/{id}` | read / update |
| POST | `/tenant/clients/{id}/invite` | tokenized deep link |
| GET | `/tenant/catalog/categories` · `/brands` · `/models` | browse global catalog |
| GET | `/tenant/catalog/schema?category_id=&model_id=` | dynamic field schema |
| GET/POST | `/tenant/catalog/requests` | request missing catalog entries |
| GET/POST | `/tenant/products` | list / create (validates dynamic attrs + identity uniqueness) |
| GET | `/tenant/products/search-identity?value=` | find by IMEI/VIN/serial |
| GET/PATCH | `/tenant/products/{id}` | read / update |
| POST | `/tenant/installments/quote` | preview schedule (no save) |
| GET/POST | `/tenant/installments` | list / create (materializes schedule) |
| GET | `/tenant/installments/{id}` | detail + schedule rows |
| GET | `/tenant/payments?status=` | client payments |
| POST | `/tenant/payments/manual` | record cash/manual payment |
| POST | `/tenant/payments/{id}/approve` · `/reject` | review (applies to schedule, notifies client) |
| GET/PUT | `/tenant/settings` | tenant settings |
| GET/POST/DELETE | `/tenant/settings/cards` | tenant payment cards |
| GET/POST | `/tenant/broadcasts` | list / create (plan-gated) |
| POST | `/tenant/broadcasts/{id}/start` | enqueue |

## Client (end user) — `client` principal

| GET | `/client/overview` | own installments, next payment, recent payments |

## Files

| GET | `/files/{id}/download` | streams a stored Telegram receipt (auth + tenant-isolated) |

## Telegram webhooks (root, not under `/api/v1`)

| POST | `/tg/webhook/constructor` |
| POST | `/tg/webhook/tenant/{tenant_id}/{secret}` | secret verified + `X-Telegram-Bot-Api-Secret-Token` header |

## Errors

Domain errors return `{detail, code}` with appropriate status (404 not_found,
403 permission_denied, 409 conflict, 422 validation_error, 402 payment_required
for inactive tenant / insufficient balance).
