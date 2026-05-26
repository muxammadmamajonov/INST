# Project Architect: Telegram Installment Bot Constructor SaaS

## 0. Project Purpose

Build a production-grade, extensible, multi-tenant SaaS platform that allows business owners to create and operate their own Telegram-based installment/rassrochka bots.

The platform owner operates a central constructor/billing bot and super-admin web panel. Business owners subscribe to the platform, create their own Telegram installment bots by providing bot tokens, manage clients/products/installments/payments through a web admin panel, and serve their end-clients through Telegram.

This is not a small MVP script. Build the architecture as a scalable SaaS system from the beginning, with clean boundaries, tenant isolation, auditability, background jobs, webhook-based multi-bot handling, and extensible catalog/product-attribute logic.

Recommended stack:

- Bot framework: Python + aiogram 3.x
- Backend: FastAPI
- Frontend: React, preferably Vite or Next.js depending on implementation preference
- Database: PostgreSQL
- ORM: SQLAlchemy 2.x or SQLModel
- Migrations: Alembic
- Background jobs: Celery/RQ/ARQ with Redis
- Cache/state: Redis
- Containerization: Docker + Docker Compose
- File storage: local storage for development, S3-compatible storage as pluggable production option
- Deployment mode: Docker-first
- Database modes: local PostgreSQL in Docker or external PostgreSQL/Supabase via config

Primary language of UI content should support Uzbek Latin and Russian initially. Architecture must allow additional languages later.

---

## 1. Core Actors

The platform has five conceptual actors.

### 1.1 Platform Owner

This is the owner of the SaaS platform. In this project, this is “me”. The platform owner controls plans, billing, tenants, advertising rights, global product catalog, global categories, global brands, global models, feature flags, broadcasts, and subscription status.

### 1.2 Constructor Bot

This is my main Telegram bot. It is used by business owners to:

- See pricing plans
- Start a 1-day demo
- Register their own bot token
- Create their own installment bot
- Pay subscription fees
- Submit payment receipts/screenshots/files
- Receive balance/subscription notifications
- Contact platform support

### 1.3 Generated Bot / Tenant Bot

This is the business owner’s own Telegram bot. It is created by connecting the business owner’s BotFather token to the SaaS platform. It serves the business owner’s clients and allows Telegram-based actions such as client onboarding, payment notifications, sending receipts, and receiving reminders.

### 1.4 Business Owner / Tenant Owner

This is my customer. The tenant owner uses the platform to manage their installment business. They get:

- Their own Telegram bot
- A tenant web admin panel
- Product catalog management using global categories/brands/models
- Dynamic product-specific fields
- Client management
- Installment/rassrochka management
- Payment verification
- Analytics
- Broadcast tools if their plan allows it

### 1.5 End Client

This is the final user who purchased something via installment. They interact with the tenant’s Telegram bot to:

- Link their Telegram account through a tokenized invite link
- See their active installments
- See next payment amount/date
- Submit payment confirmation
- Upload receipt as image/PDF/document
- Receive reminders before due dates
- Receive approval/rejection status from admin

---

## 2. Business Model

The system must support flexible subscription plans for business owners.

### 2.1 Balance-Based Subscription

Business owners do not simply pay one fixed invoice. Instead, each tenant has a balance. When a platform payment is approved by the platform owner, that amount is added to the tenant’s balance. On every billing cycle, the current plan price is deducted from that balance.

Example:

- Tenant plan: 200,000 UZS/month
- Tenant pays: 500,000 UZS
- Platform owner approves payment
- Tenant balance becomes 500,000 UZS
- Each month 200,000 UZS is deducted
- After 2 months, 100,000 UZS remains
- If the balance is insufficient for the next billing cycle, tenant receives warnings
- If still insufficient on billing date, tenant bot is suspended

### 2.2 Demo

A business owner can create a demo bot for 1 day.

Demo behavior:

- Demo duration is configurable in super-admin settings
- Tenant status: `demo_active`
- Bot should work during demo
- After demo expiration, if balance is insufficient or payment is not approved, tenant status becomes `suspended`
- Tenant receives a payment-required notification

### 2.3 Subscription Plans

Plans are configurable through the super-admin web panel, not hard-coded.

A plan should support:

- Name
- Description
- Monthly price
- Currency
- Billing period in days
- Demo availability
- Client limit
- Active installment limit
- Product limit
- Admin/operator limit
- Storage limit, optional
- Broadcast permission
- Analytics level
- Advertising permission mode
- Feature flags
- Status: active/inactive

### 2.4 Low-Cost Ad-Supported Plan

Add a low-cost plan, for example 50,000 UZS/month, where the business owner can use a tenant bot at a lower price, but the platform owner has the right to send advertisements to that tenant’s end-clients.

This plan must be implemented carefully and explicitly.

Requirements:

- Plan has `platform_ads_enabled = true`
- Tenant owner must clearly see that this plan includes platform ads
- End-client onboarding message should include an optional legal/notice text such as: “This bot may occasionally send service or partner messages from the platform provider.”
- Platform owner can send ads only to end-clients of tenants whose plan allows ads
- Platform owner can filter ad broadcast targets by tenant plan, tenant, product category, region if later added, activity status, or client status
- Tenant owner cannot disable platform ads while on the ad-supported plan
- Upgrading to a non-ad plan disables platform ads for that tenant

Ad broadcast must be throttled and auditable.

Ad system must include:

- Ad campaign creation
- Message content
- Optional image/file
- Targeting mode
- Target tenant list or plan list
- Target client filters
- Scheduled send time, optional
- Send status
- Delivery counters
- Audit log
- Opt-out field if required later

Important: separate platform-owner advertisements from tenant-owner broadcasts. They are not the same feature.

---

## 3. High-Level Architecture

Use a modular monorepo or clean multi-service repository structure.

Recommended structure:

```text
project-root/
  apps/
    api/                    # FastAPI backend
    bot/                    # aiogram bot workers/webhook handlers
    web/                    # React admin panels
    worker/                 # background jobs, billing, reminders
  packages/
    common/                 # shared domain constants, schemas, utilities
  infra/
    docker/
    nginx/
    postgres/
  docs/
    Project-Architect.md
    API.md
    DATABASE.md
  docker-compose.yml
  docker-compose.supabase-example.yml
  .env.example
  README.md
```

A single FastAPI backend should expose APIs for:

- Super-admin panel
- Tenant web admin panel
- Bot webhook handling
- File upload/download metadata
- Internal worker operations

Bot handling should use webhook-based multi-bot architecture, not one long-polling process per tenant.

---

## 4. Multi-Tenant Model

Every business owner’s bot is a tenant. All tenant-owned data must be isolated by `tenant_id`.

Core rule:

No tenant-scoped query may run without tenant filtering.

Tenant-scoped tables include:

- tenant admins
- settings
- payment cards
- clients
- products
- installments
- schedules
- payments
- notifications
- files
- tenant broadcasts

Global tables include:

- platform users
- tenants
- plans
- platform payments
- platform billing transactions
- global categories
- global brands
- global models
- product type schemas
- platform ad campaigns
- audit logs

Support tenant statuses:

- `demo_active`
- `active`
- `suspended`
- `blocked`
- `unlimited`
- `deleted`

Tenant bot behavior by status:

- `demo_active`: bot works until demo expiration
- `active`: bot works normally
- `suspended`: bot replies with payment-required message; admin actions blocked; optionally client read-only mode
- `blocked`: bot must not serve tenant operations
- `unlimited`: bot works without balance deductions
- `deleted`: bot disabled and hidden from normal lists

---

## 5. Constructor Bot Flow

The constructor bot is my main bot.

### 5.1 Start Menu

Buttons:

- Pricing Plans
- Create Demo Bot
- My Bots
- Make Payment
- Support

### 5.2 Pricing Plans

Show all active plans from database.

Each plan display should include:

- Plan name
- Monthly price
- Limits
- Feature list
- Whether platform ads are enabled
- Button: Choose plan

### 5.3 Demo Bot Creation

Flow:

1. User clicks Create Demo Bot
2. Bot asks for business name
3. Bot asks for BotFather token
4. Backend validates token by calling Telegram `getMe`
5. Backend stores encrypted bot token
6. Backend creates tenant record
7. Backend registers Telegram webhook for that tenant bot
8. Backend creates tenant owner/admin record
9. Backend initializes default tenant settings
10. Bot returns success message and tenant bot link

If token invalid:

- Tell user token is invalid
- Give short instructions for BotFather token creation

### 5.4 Tenant Payment Flow

Business owner clicks Make Payment.

Constructor bot shows platform owner card details configured in super-admin settings.

Then user uploads receipt. Accept all of these:

- Telegram `photo`
- Document with `.jpg`
- Document with `.jpeg`
- Document with `.png`
- Document with `.pdf`
- MIME image/jpeg
- MIME image/png
- MIME application/pdf

Create platform payment record with status `pending`.

Forward payment to platform owner/admin group with buttons:

- Approve
- Reject
- Enter amount

Approval flow:

1. Platform owner clicks Approve
2. Bot asks platform owner to enter accepted amount
3. Platform owner enters amount
4. Backend creates billing transaction `topup`
5. Tenant balance increases
6. Payment status becomes `approved`
7. If tenant was suspended and now has enough balance, reactivate tenant
8. Notify business owner

Rejection flow:

1. Platform owner clicks Reject
2. Bot asks rejection reason
3. Payment status becomes `rejected`
4. Notify business owner with reason

### 5.5 Balance Warnings

Worker checks tenant balances daily.

Warn tenant owner if:

- Balance is below next billing charge
- Billing date is near
- Demo is near expiration
- Tenant has been suspended

Warning days should be configurable in super-admin settings.

---

## 6. Super-Admin Web Panel

Create a platform owner web panel.

### 6.1 Dashboard

Show:

- Total tenants
- Active tenants
- Demo tenants
- Suspended tenants
- Blocked tenants
- Monthly recurring revenue estimate
- This month approved payments
- Pending payments
- Tenants with low balance
- Ad-supported tenants count
- End-client count across ad-supported tenants
- Total active installments across platform

### 6.2 Tenant Management

Features:

- List tenants
- Search by business name, bot username, owner Telegram ID, phone
- View tenant details
- View tenant balance
- View tenant plan
- Change plan
- Activate/suspend/block tenant
- Set tenant as unlimited
- Add manual balance
- Deduct manual balance
- Extend demo or subscription manually
- Send direct message to tenant owner
- View tenant payment history
- View tenant audit log
- View tenant bot status and webhook status

### 6.3 Plan Management

CRUD for plans.

Fields:

- Name
- Description
- Price
- Currency
- Billing period days
- Limits
- Feature flags
- Platform ads enabled flag
- Active/inactive

### 6.4 Platform Payment Management

Features:

- Pending platform payments
- Receipt preview/download
- Approve with amount
- Reject with reason
- Filter by tenant/status/date
- Export report

### 6.5 Global Catalog Management

The platform owner controls global categories, brands, models, and product type schemas.

Business owners should not freely create categories/brands/models in the beginning. They should use platform-provided global data. If they need missing entries, they should request them from the platform owner.

Features:

- Create/edit global category
- Create/edit global brand
- Create/edit global model
- Link brand to categories
- Link model to brand/category
- Manage active/inactive status
- Manage product type schema for dynamic attributes
- Review tenant requests for missing category/brand/model
- Approve request and create global entity
- Reject request with comment

### 6.6 Platform Ad Campaigns

Features:

- Create campaign
- Message text
- Optional image/file
- Target plans, especially ad-supported plans
- Target tenants
- Target clients by filters
- Preview audience count
- Schedule now or later
- Start/pause/cancel campaign
- Delivery stats
- Audit log

Ad sending must only target tenants whose plan allows platform ads unless platform owner explicitly sends a service/system notice.

### 6.7 System Settings

Keep environment variables minimal. Most operational settings should be editable via web panel and stored in DB.

Settings include:

- Platform card numbers
- Platform support username
- Demo duration
- Billing period defaults
- Low balance warning days
- Default language
- Legal texts
- Platform ad notice text
- File size limits
- Allowed receipt MIME types
- Notification templates
- Webhook base URL

Critical secrets still belong in `.env`:

- Database URL
- Redis URL
- Secret keys
- Encryption key
- Telegram constructor bot token
- S3 credentials if used
- JWT secret
- Environment mode

---

## 7. Tenant Web Admin Panel

Each business owner uses a web admin panel.

### 7.1 Tenant Dashboard

Show:

- Today expected payments
- Today received payments
- Month expected payments
- Month received payments
- Overdue amount
- Active installments
- Closed installments
- Total outstanding principal
- Expected profit
- Received profit
- UZS/USD split
- Pending payment confirmations
- Overdue clients

### 7.2 Clients

Features:

- Create client
- Edit client
- Search/filter clients
- View client profile
- View client Telegram link status
- Generate tokenized invite link
- View client installments
- View client payments
- Send direct message to client

Required fields:

- Full name
- Phone
- Telegram ID, nullable until linked
- Status
- Notes, optional

### 7.3 Global Catalog Usage

Tenant owners select from global categories, global brands, and global models.

They should not create arbitrary new categories/brands/models unless later enabled by plan.

If missing:

- Show button: Request new category/brand/model
- Request goes to platform owner
- Tenant sees status: pending/approved/rejected
- Approved entities become globally available

### 7.4 Products

Product cards must follow a standard structure but support dynamic product-specific attributes.

Base product fields:

- Name
- Global category
- Global brand
- Global model
- SKU/internal code
- Description
- Base price
- Currency
- Product image
- Status

Dynamic attributes depend on product type/category/model schema.

Examples:

For phones:

- IMEI 1
- IMEI 2, optional
- Serial number
- Color
- Storage

For cars:

- VIN
- License plate
- Technical passport number
- Engine number, optional
- Chassis number, optional

For laptops:

- Serial number
- CPU
- RAM
- Storage
- Color

For home appliances:

- Serial number
- Warranty number
- Color/model code

These fields must be schema-driven, not hard-coded in forms.

### 7.5 Dynamic Product Type Schema

Create product type schemas managed by the platform owner.

Each schema defines fields:

- field_key
- field_label
- field_type: text, number, date, select, boolean, file
- required true/false
- validation rules
- placeholder
- help text
- display order
- uniqueness scope

Uniqueness examples:

- phone IMEI should be unique inside tenant
- car VIN should be unique inside tenant
- serial number may be unique inside tenant/category

When tenant creates a product, frontend loads schema for selected category/brand/model and renders dynamic fields.

Store dynamic values in a separate table or JSONB field. Prefer JSONB for flexible data plus optional indexed unique constraints for critical fields.

Recommended:

- `products.dynamic_attrs` JSONB for flexible fields
- `product_identity_values` table for important unique identifiers such as IMEI, VIN, serial number

This allows searching products by IMEI/VIN/serial number.

### 7.6 Installments

Tenant admin creates installment by choosing:

- Client
- Product
- Product identity/unique unit if applicable
- Product price
- Currency
- Down payment
- Annual percent or markup mode
- Term length
- Payment frequency
- First payment date
- Reminder settings
- Notes

System calculates:

- Principal
- Markup
- Total payable
- Paid amount
- Remaining amount
- Installment schedule
- Expected profit

Support calculation modes:

1. Simple total markup
2. Annual simple percentage prorated by months

Default should be annual simple percentage:

`markup = principal * annual_percent / 100 * term_months / 12`

`total_payable = principal + markup - down_payment`

`periodic_payment = total_payable / number_of_periods`

Do not implement compound interest unless explicitly added later.

### 7.7 Payments

Tenant admin can:

- View pending client payments
- Approve payment
- Reject payment with reason
- Manually add cash payment
- Upload receipt manually
- See payment history
- Filter by date, status, client, installment, method, currency

Client payment statuses:

- `pending`
- `approved`
- `rejected`
- `cancelled`

Payment methods:

- `cash`
- `card`

### 7.8 Tenant Broadcasts

If plan allows broadcast:

Tenant owner can send messages to:

- All clients
- Clients with active installments
- Overdue clients
- Clients by category/product
- One selected client

Tenant broadcasts must not affect other tenants.

### 7.9 Tenant Settings

Tenant owner can configure:

- Business name
- Bot welcome text
- Allowed currencies
- Default currency
- Default annual percentage
- Payment cards
- Reminder days
- Reminder templates
- Admin/operator users
- Support contact
- Language

Most settings must be stored in database and editable through web panel, not `.env`.

---

## 8. Tenant Bot Client Flow

### 8.1 Tokenized Invite Link

When tenant admin creates a client or installment, system can generate invite link:

`https://t.me/{tenant_bot_username}?start={token}`

Token links client/installment to Telegram user.

Token fields:

- tenant_id
- client_id
- installment_id, nullable
- token hash
- expires_at
- used_at
- status

When end-client starts bot with token:

- Validate token
- Bind Telegram ID to client
- Mark token used
- Show linked profile

If user starts without valid token:

- Show: “Your profile was not found. Please use the invite link sent by the seller or contact admin.”

### 8.2 Client Menu

Buttons:

- My Installments
- Next Payment
- Make Payment
- Payment History
- Contact Admin

### 8.3 Make Payment Flow

1. Client chooses installment if more than one exists
2. If tenant has multiple currencies enabled, choose currency
3. Enter amount
4. Choose payment method: cash or card

Cash:

- Create pending payment
- Notify tenant admins
- Admin approves/rejects

Card:

- Show available tenant cards
- Client selects or system shows default card
- Bot asks for receipt
- Accept photo, jpg, jpeg, png, pdf, document image/pdf
- Create pending payment with receipt
- Notify admins
- Admin approves/rejects

Approval notification:

- Tell client payment was approved
- Show amount, currency, remaining balance, next due date

Rejection notification:

- Tell client payment was rejected
- Show admin-provided reason

---

## 9. Notifications and Background Jobs

Implement background jobs for:

- Demo expiration check
- Monthly tenant billing charge
- Low balance warnings
- Tenant suspension/reactivation
- Installment due reminders
- Overdue status updates
- Admin daily summaries
- Broadcast/ad campaign sending
- Receipt cleanup if needed

Reminder configuration:

- Tenant-level default reminder days
- Optional installment-level override

Reminder examples:

- 5 days before due date
- 1 day before due date
- Due date morning
- After overdue every N days, configurable

Admin summaries:

- Today expected payments
- Today overdue payments
- Pending confirmations

---

## 10. Database Schema: Minimum Required Tables

Use Alembic migrations.

### 10.1 Platform Tables

- `platform_users`
- `tenants`
- `plans`
- `tenant_billing_transactions`
- `platform_payments`
- `platform_settings`
- `platform_cards`
- `platform_ad_campaigns`
- `platform_ad_deliveries`
- `global_categories`
- `global_brands`
- `global_models`
- `global_brand_categories`
- `product_type_schemas`
- `product_type_schema_fields`
- `catalog_requests`
- `audit_logs`

### 10.2 Tenant Tables

- `tenant_admins`
- `tenant_settings`
- `tenant_payment_cards`
- `clients`
- `client_invites`
- `products`
- `product_identity_values`
- `installments`
- `installment_schedule`
- `client_payments`
- `tenant_broadcasts`
- `tenant_broadcast_deliveries`
- `files`
- `notifications`

### 10.3 Important Constraints

- Every tenant table must include `tenant_id`
- Use indexes on `tenant_id`
- Use indexes on payment due dates
- Use indexes on payment status
- Use indexes on installment status
- Use indexes on Telegram IDs
- Encrypt bot tokens and card data
- Store receipt file metadata in `files`
- Use audit logs for sensitive operations

---

## 11. API Design

Use FastAPI with separate routers:

```text
/api/v1/auth
/api/v1/platform/dashboard
/api/v1/platform/tenants
/api/v1/platform/plans
/api/v1/platform/payments
/api/v1/platform/catalog
/api/v1/platform/ads
/api/v1/tenant/dashboard
/api/v1/tenant/clients
/api/v1/tenant/products
/api/v1/tenant/installments
/api/v1/tenant/payments
/api/v1/tenant/settings
/api/v1/tenant/broadcasts
/tg/webhook/constructor
/tg/webhook/tenant/{tenant_id}/{secret}
```

Authentication:

- Platform panel: platform admin auth
- Tenant panel: tenant owner/admin auth
- Telegram bot: Telegram ID based role checks

Authorization:

- Platform owner can access everything
- Tenant owner can only access own tenant
- Tenant admin/operator permissions depend on role
- Client can only access own data through bot

---

## 12. Webhook Multi-Bot Architecture

Use webhook architecture.

Constructor bot webhook:

`POST /tg/webhook/constructor`

Tenant bot webhook:

`POST /tg/webhook/tenant/{tenant_id}/{secret}`

When tenant bot token is added:

1. Validate token with Telegram API
2. Generate webhook secret
3. Store encrypted token
4. Register webhook URL
5. Store bot username
6. Set tenant bot status active/demo depending on plan

Do not run long polling for each tenant in production.

---

## 13. Security Requirements

Security is mandatory because the system handles money-related records, receipts, client data, bot tokens, and card data.

Requirements:

- Encrypt tenant bot tokens at rest
- Encrypt card numbers at rest
- Never log raw bot tokens
- Never expose full card number unnecessarily
- Use webhook secrets
- Use tenant isolation in every query
- Use role-based access control
- Validate uploaded file MIME and extension
- Limit upload size
- Use audit logs for approvals/rejections/balance changes/status changes
- Use CSRF/session protection or secure JWT practices for web panel
- Use HTTPS in production
- Rate-limit sensitive endpoints

---

## 14. Configuration Strategy

Keep `.env` minimal. Do not put every business setting in `.env`.

`.env` should contain only infrastructure/secrets:

```env
APP_ENV=development
API_BASE_URL=http://localhost:8000
WEB_BASE_URL=http://localhost:5173
WEBHOOK_BASE_URL=https://example.com
DATABASE_URL=postgresql+asyncpg://postgres:postgres@postgres:5432/installment_saas
REDIS_URL=redis://redis:6379/0
CONSTRUCTOR_BOT_TOKEN=replace_me
JWT_SECRET=replace_me
ENCRYPTION_KEY=replace_me
FILE_STORAGE_DRIVER=local
LOCAL_STORAGE_PATH=./storage
S3_ENDPOINT=
S3_BUCKET=
S3_ACCESS_KEY=
S3_SECRET_KEY=
```

Everything else should be editable in web panels:

- Plans
- Prices
- Demo duration
- Billing warning days
- Platform card numbers
- Reminder templates
- Tenant settings
- Payment cards
- Product schemas
- Catalog
- Broadcast/ad settings

---

## 15. PostgreSQL Docker and Supabase Support

Support both local PostgreSQL Docker and external PostgreSQL/Supabase.

### 15.1 Local Docker PostgreSQL

Default development mode should use Docker Compose with PostgreSQL.

Services:

- api
- bot
- worker
- web
- postgres
- redis

### 15.2 Supabase / External Postgres

If `DATABASE_URL` points to Supabase PostgreSQL, app should work without code changes.

Do not rely on Supabase-specific features for core logic. Treat Supabase as standard PostgreSQL unless explicitly needed later.

Migrations must run against either local PostgreSQL or Supabase PostgreSQL.

---

## 16. Frontend Requirements

Use React with a clean architecture.

Suggested:

- TypeScript
- React Router or Next.js routing
- TanStack Query
- Zustand or Redux Toolkit if needed
- Form library: React Hook Form
- Validation: Zod
- UI: shadcn/ui or another clean component system
- Charts: Recharts or ECharts

Create two panel modes:

1. Platform Super Admin Panel
2. Tenant Admin Panel

They can be in one React app with route-based role separation.

The UI must be scalable:

- Tables with filters
- Pagination
- Search
- Status badges
- Date range filters
- Export-ready architecture
- Dynamic forms for product schemas
- Receipt preview modal
- Approval/rejection modals

---

## 17. Bot Requirements

Use aiogram 3.x.

Use routers by domain:

```text
bot/
  constructor/
    handlers_start.py
    handlers_plans.py
    handlers_demo.py
    handlers_payments.py
    handlers_admin_actions.py
  tenant/
    handlers_client_start.py
    handlers_client_installments.py
    handlers_client_payments.py
    handlers_admin_payments.py
    handlers_admin_quick_actions.py
  middlewares/
    tenant_context.py
    role_check.py
    rate_limit.py
  keyboards/
  states/
  services/
```

Bot must not contain heavy business logic directly in handlers. Handlers should call domain services.

Use FSM for multi-step flows:

- Demo creation
- Payment receipt submission
- Tenant payment approval
- Client payment submission
- Rejection reason entry

---

## 18. File Handling

Receipt upload must accept:

- Telegram photo
- Telegram document jpg/jpeg/png/pdf

Store:

- Telegram file_id
- file_unique_id if available
- MIME type
- original filename
- file size
- tenant_id if tenant-scoped
- payment_id if linked
- storage path if downloaded

For MVP, storing Telegram file_id may be enough. But architecture should allow downloading to local/S3 storage for persistence.

File validation:

- Allowed MIME types: image/jpeg, image/png, application/pdf
- Allowed extensions: jpg, jpeg, png, pdf
- Configurable max file size

---

## 19. Audit Logging

Log sensitive operations:

- Platform payment approved/rejected
- Tenant balance changed
- Tenant plan changed
- Tenant status changed
- Tenant bot token updated
- Platform ad campaign sent
- Client payment approved/rejected
- Installment created/updated/cancelled
- Product identity changed
- Admin added/removed

Audit fields:

- actor_type
- actor_id
- tenant_id nullable
- action
- entity_type
- entity_id
- old_values JSONB
- new_values JSONB
- ip_address nullable
- created_at

---

## 20. Calculation Rules

Installment calculation must be deterministic and test-covered.

Initial supported modes:

### 20.1 Annual Simple Percentage

```text
principal_after_down_payment = product_price - down_payment
markup = principal_after_down_payment * annual_percent / 100 * term_months / 12
total_payable = principal_after_down_payment + markup
periodic_payment = total_payable / number_of_periods
```

### 20.2 Fixed Total Markup

```text
markup = principal_after_down_payment * total_markup_percent / 100
total_payable = principal_after_down_payment + markup
```

Payment schedule must be materialized in `installment_schedule` rows.

Do not calculate schedules only dynamically. Store each due date and amount.

---

## 21. Testing Requirements

Add tests for:

- Tenant creation
- Bot token validation mock
- Plan billing
- Balance top-up
- Demo expiration
- Tenant suspension/reactivation
- Product dynamic schema validation
- Product identity uniqueness
- Installment calculation
- Payment schedule generation
- Client payment approval/rejection
- Tenant isolation
- Ad campaign targeting only ad-supported tenants

Use pytest for backend and bot service logic.

---

## 22. Implementation Priorities

Do not implement as a fragile prototype. Implement in phases, but architecture must be ready for scale.

### Phase 1: Foundation

- Docker Compose
- FastAPI app
- PostgreSQL models/migrations
- Redis
- Constructor bot base
- Tenant webhook base
- Auth base
- Super-admin plan/settings base

### Phase 2: Constructor/Billing

- Plans
- Demo creation
- Tenant creation
- Token validation
- Webhook registration
- Platform payment receipt flow
- Balance top-up
- Billing worker
- Suspension/reactivation

### Phase 3: Tenant Core

- Tenant panel
- Tenant settings
- Cards
- Clients
- Tokenized invite links
- Tenant bot client linking
- Basic payments

### Phase 4: Products and Installments

- Global categories/brands/models
- Product schemas
- Dynamic product forms
- Product identity fields
- Installment creation
- Schedule generation
- Analytics basics

### Phase 5: Notifications and Broadcasts

- Payment reminders
- Overdue jobs
- Tenant broadcasts
- Platform ad campaigns
- Delivery logs

### Phase 6: Hardening

- Audit logs
- Better RBAC
- File storage improvements
- Tests
- Exporting
- Monitoring/logging

---

## 23. Definition of Done

The project is acceptable when:

- Platform owner can create/edit plans through web panel
- Business owner can create 1-day demo bot through constructor bot
- Tenant bot is connected by BotFather token and webhook
- Tenant status and billing balance work
- Business owner can pay by receipt and platform owner can approve amount
- Tenant balance increases after approval
- Monthly billing deducts balance
- Tenant is suspended if balance is insufficient
- Tenant owner can manage clients/products/installments/payments
- Client can link via tokenized Telegram link
- Client can submit cash/card payment
- Receipt upload supports photo, jpg, png, pdf documents
- Tenant admin can approve/reject payment with reason
- Client receives approval/rejection notification
- Tenant can use global categories/brands/models
- Missing catalog request flow exists
- Product dynamic attributes work for IMEI/VIN/serial/passport-like fields
- Platform owner can send ads to clients of ad-supported tenants only
- Tenant isolation is enforced
- Audit logs exist for financial/admin actions
- App can run with local Docker PostgreSQL or external Supabase PostgreSQL

---

## 24. Important Design Principles

- Keep Telegram handlers thin. Put business logic in services.
- Keep tenant isolation explicit.
- Store financial events as transactions, not only as updated balances.
- Store installment schedules as rows.
- Keep global catalog controlled by platform owner.
- Make product identity schema-driven and searchable.
- Keep `.env` minimal; business settings belong in database and web panels.
- Use webhooks for multi-bot scalability.
- Build ad-supported plan as explicit feature with audit and targeting.
- Prefer clean, testable, extendable modules over fast hard-coded flows.

